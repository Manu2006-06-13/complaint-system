import os
from collections.abc import Generator
from dataclasses import dataclass

os.environ.setdefault("JWT_SECRET_KEY", "test-secret-key-for-pytest-only-do-not-use-in-prod")
os.environ.setdefault("JWT_ALGORITHM", "HS256")
os.environ.setdefault("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "60")

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import engine, get_db
from app.dependencies import (
    get_current_user,
    require_admin,
    require_property_access,
    require_resident,
    require_staff,
    scope_query_to_property,
    verify_property_access,
)
from app.main import app as main_app
from app.models import Block, Floor, Property, PropertyType, Ticket, Unit, UnitType, User, UserRole
from app.security import hash_password

TEST_PASSWORD = "TestPassword123!"


@dataclass(frozen=True)
class PropertyFixture:
    property_id: int
    block_id: int
    unit_id: int
    admin: User
    staff: User
    resident: User


@dataclass(frozen=True)
class AuthWorld:
    prop_a: PropertyFixture
    prop_b: PropertyFixture
    ticket_a: Ticket
    ticket_b: Ticket


@pytest.fixture(autouse=True)
def _reset_settings_cache() -> Generator[None, None, None]:
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture
def db_session() -> Generator[Session, None, None]:
    connection = engine.connect()
    transaction = connection.begin()
    session = Session(
        bind=connection,
        autoflush=False,
        join_transaction_mode="create_savepoint",
    )
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


def _create_property_fixture(session: Session, suffix: str, property_type: PropertyType) -> PropertyFixture:
    prop = Property(
        name=f"Auth Test Property {suffix}",
        property_type=property_type,
        address=f"{suffix} Test Street",
    )
    session.add(prop)
    session.flush()

    block = Block(property_id=prop.id, name=f"Block {suffix}")
    session.add(block)
    session.flush()

    floor = Floor(block_id=block.id, floor_number=1, label="1st Floor")
    session.add(floor)
    session.flush()

    unit = Unit(floor_id=floor.id, unit_number=f"{suffix}-101", unit_type=UnitType.ROOM)
    session.add(unit)
    session.flush()

    password_hash = hash_password(TEST_PASSWORD)
    admin = User(
        name=f"Admin {suffix}",
        email=f"admin.{suffix.lower()}@auth-test.example",
        password_hash=password_hash,
        role=UserRole.ADMIN,
        property_id=prop.id,
        unit_id=None,
    )
    staff = User(
        name=f"Staff {suffix}",
        email=f"staff.{suffix.lower()}@auth-test.example",
        password_hash=password_hash,
        role=UserRole.STAFF,
        property_id=prop.id,
        unit_id=None,
        specialty="plumbing",
    )
    resident = User(
        name=f"Resident {suffix}",
        email=f"resident.{suffix.lower()}@auth-test.example",
        password_hash=password_hash,
        role=UserRole.RESIDENT,
        property_id=prop.id,
        unit_id=unit.id,
    )
    session.add_all([admin, staff, resident])
    session.flush()

    return PropertyFixture(
        property_id=prop.id,
        block_id=block.id,
        unit_id=unit.id,
        admin=admin,
        staff=staff,
        resident=resident,
    )


@pytest.fixture
def world(db_session: Session) -> AuthWorld:
    prop_a = _create_property_fixture(db_session, "Alpha", PropertyType.APARTMENT)
    prop_b = _create_property_fixture(db_session, "Beta", PropertyType.HOSTEL)

    ticket_a = Ticket(
        property_id=prop_a.property_id,
        unit_id=prop_a.unit_id,
        block_id=prop_a.block_id,
        resident_id=prop_a.resident.id,
        title="Leaking sink",
        description="Sink pipe leaks in Alpha.",
    )
    ticket_b = Ticket(
        property_id=prop_b.property_id,
        unit_id=prop_b.unit_id,
        block_id=prop_b.block_id,
        resident_id=prop_b.resident.id,
        title="Broken fan",
        description="Ceiling fan stopped in Beta.",
    )
    db_session.add_all([ticket_a, ticket_b])
    db_session.flush()

    return AuthWorld(prop_a=prop_a, prop_b=prop_b, ticket_a=ticket_a, ticket_b=ticket_b)


def _build_test_app() -> FastAPI:
    test_app = FastAPI()
    test_app.include_router(main_app.router)

    @test_app.get("/_test/admin")
    def admin_only(user: User = Depends(require_admin)) -> dict[str, object]:
        return {"user_id": user.id, "role": user.role.value, "property_id": user.property_id}

    @test_app.get("/_test/staff")
    def staff_only(user: User = Depends(require_staff)) -> dict[str, object]:
        return {"user_id": user.id, "role": user.role.value, "property_id": user.property_id}

    @test_app.get("/_test/resident")
    def resident_only(user: User = Depends(require_resident)) -> dict[str, object]:
        return {"user_id": user.id, "role": user.role.value, "property_id": user.property_id}

    @test_app.get("/_test/properties/{property_id}")
    def property_summary(
        property_id: int,
        user: User = Depends(require_property_access),
    ) -> dict[str, object]:
        return {"property_id": property_id, "user_id": user.id}

    @test_app.get("/_test/properties/{property_id}/admin")
    def property_admin_action(
        property_id: int,
        user: User = Depends(require_admin),
    ) -> dict[str, object]:
        verify_property_access(user, property_id)
        return {"property_id": property_id, "admin_id": user.id}

    @test_app.get("/_test/tickets")
    def list_tickets(
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> dict[str, list[int]]:
        stmt = scope_query_to_property(select(Ticket), Ticket, user)
        ticket_ids = [ticket.id for ticket in db.scalars(stmt).all()]
        return {"ticket_ids": ticket_ids}

    return test_app


@pytest.fixture
def client(db_session: Session) -> Generator[TestClient, None, None]:
    test_app = _build_test_app()

    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    test_app.dependency_overrides[get_db] = override_get_db
    with TestClient(test_app) as test_client:
        yield test_client
    test_app.dependency_overrides.clear()
