from datetime import timedelta

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import User, UserRole
from app.security import create_access_token
from tests.conftest import AuthWorld, TEST_PASSWORD


def _login(client: TestClient, email: str, password: str = TEST_PASSWORD) -> dict[str, object]:
    response = client.post("/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return response.json()


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_register_resident_success(client: TestClient, db_session: Session, world: AuthWorld) -> None:
    payload = {
        "name": "  New Resident  ",
        "email": "New.Resident@Auth-Test.Example",
        "password": "StrongPassword123!",
        "property_id": world.prop_a.property_id,
        "unit_id": world.prop_a.unit_id,
    }
    response = client.post("/auth/register", json=payload)
    assert response.status_code == 201, response.text

    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"]["name"] == "New Resident"
    assert body["user"]["email"] == "new.resident@auth-test.example"
    assert body["user"]["role"] == UserRole.RESIDENT.value
    assert body["user"]["property_id"] == world.prop_a.property_id
    assert body["user"]["unit_id"] == world.prop_a.unit_id
    assert "password_hash" not in body["user"]

    stored = db_session.scalar(select(User).where(User.email == "new.resident@auth-test.example"))
    assert stored is not None
    assert stored.password_hash != "StrongPassword123!"
    assert stored.password_hash.startswith("$argon2id$")

    me_response = client.get("/auth/me", headers=_auth_header(body["access_token"]))
    assert me_response.status_code == 200
    assert me_response.json()["id"] == stored.id


def test_register_rejects_duplicate_email_case_insensitive(client: TestClient, world: AuthWorld) -> None:
    response = client.post(
        "/auth/register",
        json={
            "name": "Duplicate Resident",
            "email": world.prop_a.resident.email.upper(),
            "password": "StrongPassword123!",
            "property_id": world.prop_a.property_id,
            "unit_id": world.prop_a.unit_id,
        },
    )
    assert response.status_code == 409


def test_register_rejects_role_field_privilege_escalation(client: TestClient, world: AuthWorld) -> None:
    response = client.post(
        "/auth/register",
        json={
            "name": "Sneaky Admin",
            "email": "sneaky@auth-test.example",
            "password": "StrongPassword123!",
            "property_id": world.prop_a.property_id,
            "unit_id": world.prop_a.unit_id,
            "role": "admin",
        },
    )
    assert response.status_code == 422


def test_register_rejects_unknown_property(client: TestClient, world: AuthWorld) -> None:
    response = client.post(
        "/auth/register",
        json={
            "name": "Ghost Resident",
            "email": "ghost@auth-test.example",
            "password": "StrongPassword123!",
            "property_id": 999999,
            "unit_id": world.prop_a.unit_id,
        },
    )
    assert response.status_code == 404


def test_register_rejects_unit_from_different_property(client: TestClient, world: AuthWorld) -> None:
    response = client.post(
        "/auth/register",
        json={
            "name": "Wrong Unit Resident",
            "email": "wrongunit@auth-test.example",
            "password": "StrongPassword123!",
            "property_id": world.prop_a.property_id,
            "unit_id": world.prop_b.unit_id,
        },
    )
    assert response.status_code == 400


@pytest.mark.parametrize("role_attr", ["admin", "staff", "resident"])
def test_login_and_me_success_for_all_roles(
    client: TestClient,
    world: AuthWorld,
    role_attr: str,
) -> None:
    user: User = getattr(world.prop_a, role_attr)
    data = _login(client, user.email.upper())
    assert data["token_type"] == "bearer"
    assert data["user"]["id"] == user.id
    assert data["user"]["role"] == user.role.value
    assert data["user"]["property_id"] == user.property_id
    assert "password_hash" not in data["user"]

    me_response = client.get("/auth/me", headers=_auth_header(str(data["access_token"])))
    assert me_response.status_code == 200
    assert me_response.json()["email"] == user.email


def test_login_invalid_password(client: TestClient, world: AuthWorld) -> None:
    response = client.post(
        "/auth/login",
        json={"email": world.prop_a.resident.email, "password": "WrongPassword!"},
    )
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_login_unknown_email(client: TestClient) -> None:
    response = client.post(
        "/auth/login",
        json={"email": "does-not-exist@auth-test.example", "password": TEST_PASSWORD},
    )
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_me_rejects_missing_and_invalid_tokens(client: TestClient, world: AuthWorld) -> None:
    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Basic abc123"}).status_code == 401
    assert client.get("/auth/me", headers=_auth_header("not-a-jwt")).status_code == 401

    wrong_secret_token = jwt.encode(
        {
            "sub": str(world.prop_a.admin.id),
            "role": UserRole.ADMIN.value,
            "property_id": world.prop_a.property_id,
            "exp": 9999999999,
        },
        "wrong-secret-key",
        algorithm=get_settings().jwt_algorithm,
    )
    assert client.get("/auth/me", headers=_auth_header(wrong_secret_token)).status_code == 401

    expired_token = create_access_token(
        user_id=world.prop_a.admin.id,
        role=UserRole.ADMIN,
        property_id=world.prop_a.property_id,
        expires_delta=timedelta(seconds=-10),
    )
    expired_response = client.get("/auth/me", headers=_auth_header(expired_token))
    assert expired_response.status_code == 401
    assert expired_response.json()["detail"] == "Token has expired"

    nonexistent_user_token = create_access_token(
        user_id=999999999,
        role=UserRole.ADMIN,
        property_id=world.prop_a.property_id,
    )
    assert client.get("/auth/me", headers=_auth_header(nonexistent_user_token)).status_code == 401


def test_me_rejects_stale_role_and_property_claims(
    client: TestClient,
    db_session: Session,
    world: AuthWorld,
) -> None:
    stale_role_token = create_access_token(
        user_id=world.prop_a.staff.id,
        role=UserRole.ADMIN,
        property_id=world.prop_a.property_id,
    )
    assert client.get("/auth/me", headers=_auth_header(stale_role_token)).status_code == 401

    stale_property_token = create_access_token(
        user_id=world.prop_a.admin.id,
        role=UserRole.ADMIN,
        property_id=world.prop_b.property_id,
    )
    assert client.get("/auth/me", headers=_auth_header(stale_property_token)).status_code == 401

    admin_token = str(_login(client, world.prop_a.admin.email)["access_token"])
    world.prop_a.admin.property_id = world.prop_b.property_id
    db_session.flush()
    assert client.get("/auth/me", headers=_auth_header(admin_token)).status_code == 401


@pytest.mark.parametrize(
    ("role_attr", "endpoint", "expected_status"),
    [
        ("admin", "/_test/admin", 200),
        ("staff", "/_test/admin", 403),
        ("resident", "/_test/admin", 403),
        ("staff", "/_test/staff", 200),
        ("admin", "/_test/staff", 403),
        ("resident", "/_test/staff", 403),
        ("resident", "/_test/resident", 200),
        ("admin", "/_test/resident", 403),
        ("staff", "/_test/resident", 403),
    ],
)
def test_role_based_access_control(
    client: TestClient,
    world: AuthWorld,
    role_attr: str,
    endpoint: str,
    expected_status: int,
) -> None:
    user: User = getattr(world.prop_a, role_attr)
    token = str(_login(client, user.email)["access_token"])
    response = client.get(endpoint, headers=_auth_header(token))
    assert response.status_code == expected_status


@pytest.mark.parametrize("role_attr", ["admin", "staff", "resident"])
def test_property_scoping_enforced_for_all_roles(
    client: TestClient,
    world: AuthWorld,
    role_attr: str,
) -> None:
    user_a: User = getattr(world.prop_a, role_attr)
    token_a = str(_login(client, user_a.email)["access_token"])

    own_property = client.get(
        f"/_test/properties/{world.prop_a.property_id}",
        headers=_auth_header(token_a),
    )
    assert own_property.status_code == 200

    other_property = client.get(
        f"/_test/properties/{world.prop_b.property_id}",
        headers=_auth_header(token_a),
    )
    assert other_property.status_code == 403

    tickets_response = client.get("/_test/tickets", headers=_auth_header(token_a))
    assert tickets_response.status_code == 200
    assert tickets_response.json()["ticket_ids"] == [world.ticket_a.id]


def test_admin_cross_property_action_rejected(client: TestClient, world: AuthWorld) -> None:
    admin_a_token = str(_login(client, world.prop_a.admin.email)["access_token"])
    assert (
        client.get(
            f"/_test/properties/{world.prop_a.property_id}/admin",
            headers=_auth_header(admin_a_token),
        ).status_code
        == 200
    )
    assert (
        client.get(
            f"/_test/properties/{world.prop_b.property_id}/admin",
            headers=_auth_header(admin_a_token),
        ).status_code
        == 403
    )
