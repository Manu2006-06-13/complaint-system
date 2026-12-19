"""Seed local demo data with: python -m app.seed

Run after `alembic upgrade head`. Existing matching records are preserved.
This command is intended for development databases only.
"""

from dataclasses import dataclass
from typing import Any, TypeVar

from pwdlib import PasswordHash
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.database import SessionLocal, engine
from app.models import Block, Floor, Property, PropertyType, Unit, UnitType, User, UserRole

DEMO_PASSWORD = "DemoPass123!"
password_hash = PasswordHash.recommended()
Model = TypeVar("Model")


@dataclass(frozen=True)
class DemoProperty:
    name: str
    property_type: PropertyType
    address: str
    block: str
    unit_type: UnitType
    units: tuple[tuple[int, str], ...]
    email_prefix: str
    admin_name: str


DEMO_PROPERTIES = (
    DemoProperty(
        "Oakwood Residency", PropertyType.APARTMENT, "12 Oakwood Lane",
        "Block B", UnitType.FLAT, ((1, "B-104"), (2, "B-204"), (2, "B-205")),
        "oakwood", "Oakwood Facility Manager",
    ),
    DemoProperty(
        "Metro Stay PG", PropertyType.PG, "48 Station Road",
        "Main Wing", UnitType.ROOM, ((1, "Room 101"), (1, "Room 102"), (2, "Room 201")),
        "metro", "Metro Stay Owner",
    ),
    DemoProperty(
        "Campus North Hostel", PropertyType.HOSTEL, "7 University Road",
        "Block C", UnitType.ROOM, ((1, "Room 11"), (1, "Room 12"), (2, "Room 21")),
        "campus", "Campus North Warden",
    ),
)


def get_or_create(
    session: Session, model: type[Model], identity: dict[str, Any], values: dict[str, Any]
) -> Model:
    """Reuse a matching row and fail on conflicting demo data."""
    record = session.scalars(select(model).filter_by(**identity)).one_or_none()
    if record is None:
        record = model(**identity, **values)
        session.add(record)
        session.flush()
    else:
        for field, expected in values.items():
            if field == "password_hash":
                continue
            if getattr(record, field) != expected:
                raise ValueError(f"Conflicting {model.__name__} {identity}: {field}")
    return record


def seed() -> list[tuple[str, str, str]]:
    logins: list[tuple[str, str, str]] = []
    with SessionLocal.begin() as session:
        # Serialize simultaneous seed runs within this PostgreSQL database.
        session.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": 18472631})
        for demo in DEMO_PROPERTIES:
            property_row = get_or_create(
                session, Property, {"name": demo.name},
                {"property_type": demo.property_type, "address": demo.address},
            )
            block = get_or_create(
                session, Block, {"property_id": property_row.id, "name": demo.block}, {},
            )
            units: list[Unit] = []
            for number, unit_number in demo.units:
                floor = get_or_create(
                    session, Floor, {"block_id": block.id, "floor_number": number},
                    {"label": {1: "1st Floor", 2: "2nd Floor"}[number]},
                )
                units.append(get_or_create(
                    session, Unit, {"floor_id": floor.id, "unit_number": unit_number},
                    {"unit_type": demo.unit_type},
                ))

            people = [
                ("admin", demo.admin_name, UserRole.ADMIN, None, None),
                ("plumbing", f"{demo.email_prefix.title()} Plumbing Staff", UserRole.STAFF, None, "plumbing"),
                ("electrical", f"{demo.email_prefix.title()} Electrical Staff", UserRole.STAFF, None, "electrical"),
                ("general", f"{demo.email_prefix.title()} General Staff", UserRole.STAFF, None, "general/IT"),
            ]
            people.extend(
                (f"resident{i}", f"{demo.email_prefix.title()} Resident {i}", UserRole.RESIDENT, unit.id, None)
                for i, unit in enumerate(units, start=1)
            )
            for handle, name, role, unit_id, specialty in people:
                email = f"{handle}@{demo.email_prefix}.demo.example"
                existing = session.scalar(select(User).where(User.email == email))
                values = {
                    "name": name, "role": role, "property_id": property_row.id,
                    "unit_id": unit_id, "specialty": specialty,
                }
                if existing is None:
                    values["password_hash"] = password_hash.hash(DEMO_PASSWORD)
                elif not password_hash.verify(DEMO_PASSWORD, existing.password_hash):
                    raise ValueError(f"Demo password has changed for {email}; leaving it untouched")
                get_or_create(session, User, {"email": email}, values)
                logins.append((demo.name, role.value, email))
    return logins


def main() -> None:
    try:
        logins = seed()
    finally:
        engine.dispose()
    print("Demo seed complete.")
    for property_name in dict.fromkeys(row[0] for row in logins):
        print(f"\n{property_name}")
        for name, role, email in logins:
            if name == property_name:
                print(f"  {role:8} {email}")
    print(f"\nDemo password for all accounts: {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
