import pytest
from fastapi.testclient import TestClient

from app.models import UnitType, User, UserRole
from tests.conftest import AuthWorld, TEST_PASSWORD


def _auth_header(client: TestClient, email: str) -> dict[str, str]:
    response = client.post("/auth/login", json={"email": email, "password": TEST_PASSWORD})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.mark.parametrize("role_attr", ["admin", "staff", "resident"])
def test_get_hierarchy_allowed_for_own_property(
    client: TestClient,
    world: AuthWorld,
    role_attr: str,
) -> None:
    user: User = getattr(world.prop_a, role_attr)
    response = client.get(
        f"/properties/{world.prop_a.property_id}/hierarchy",
        headers=_auth_header(client, user.email),
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["id"] == world.prop_a.property_id
    assert len(body["blocks"]) == 1
    assert body["blocks"][0]["id"] == world.prop_a.block_id
    assert len(body["blocks"][0]["floors"]) == 1
    assert body["blocks"][0]["floors"][0]["units"][0]["id"] == world.prop_a.unit_id


def test_get_hierarchy_auth_and_property_scoping(client: TestClient, world: AuthWorld) -> None:
    assert client.get(f"/properties/{world.prop_a.property_id}/hierarchy").status_code == 401

    for role_attr in ("admin", "staff", "resident"):
        other_user: User = getattr(world.prop_b, role_attr)
        response = client.get(
            f"/properties/{world.prop_a.property_id}/hierarchy",
            headers=_auth_header(client, other_user.email),
        )
        assert response.status_code == 403


def test_admin_can_configure_full_property_layout(client: TestClient, world: AuthWorld) -> None:
    headers = _auth_header(client, world.prop_a.admin.email)
    prop_id = world.prop_a.property_id

    block_resp = client.post(
        f"/properties/{prop_id}/blocks",
        json={"name": "  North Tower  "},
        headers=headers,
    )
    assert block_resp.status_code == 201, block_resp.text
    block = block_resp.json()
    assert block["name"] == "North Tower"
    assert block["property_id"] == prop_id

    ground_floor_resp = client.post(
        f"/properties/{prop_id}/blocks/{block['id']}/floors",
        json={"floor_number": 0, "label": "Ground Floor"},
        headers=headers,
    )
    assert ground_floor_resp.status_code == 201, ground_floor_resp.text
    ground_floor = ground_floor_resp.json()
    assert ground_floor["floor_number"] == 0

    first_floor_resp = client.post(
        f"/properties/{prop_id}/blocks/{block['id']}/floors",
        json={"floor_number": 1, "label": "1st Floor"},
        headers=headers,
    )
    assert first_floor_resp.status_code == 201, first_floor_resp.text
    first_floor = first_floor_resp.json()

    unit_resp = client.post(
        f"/properties/{prop_id}/floors/{first_floor['id']}/units",
        json={"unit_number": "N-102", "unit_type": UnitType.FLAT.value},
        headers=headers,
    )
    assert unit_resp.status_code == 201, unit_resp.text
    unit = unit_resp.json()
    assert unit["unit_number"] == "N-102"
    assert unit["unit_type"] == "flat"

    common_resp = client.post(
        f"/properties/{prop_id}/floors/{ground_floor['id']}/units",
        json={"unit_number": "Lobby", "unit_type": UnitType.COMMON_AREA.value},
        headers=headers,
    )
    assert common_resp.status_code == 201, common_resp.text

    hierarchy_resp = client.get(f"/properties/{prop_id}/hierarchy", headers=headers)
    assert hierarchy_resp.status_code == 200
    blocks = hierarchy_resp.json()["blocks"]
    assert [b["name"] for b in blocks] == ["Block Alpha", "North Tower"]
    north = blocks[1]
    assert [f["floor_number"] for f in north["floors"]] == [0, 1]
    assert [u["unit_number"] for u in north["floors"][0]["units"]] == ["Lobby"]
    assert [u["unit_number"] for u in north["floors"][1]["units"]] == ["N-102"]


def test_duplicate_layout_entries_rejected(client: TestClient, world: AuthWorld) -> None:
    headers = _auth_header(client, world.prop_a.admin.email)
    prop_id = world.prop_a.property_id
    block_id = world.prop_a.block_id

    dup_block = client.post(
        f"/properties/{prop_id}/blocks",
        json={"name": "block alpha"},
        headers=headers,
    )
    assert dup_block.status_code == 409

    dup_floor = client.post(
        f"/properties/{prop_id}/blocks/{block_id}/floors",
        json={"floor_number": 1, "label": "First"},
        headers=headers,
    )
    assert dup_floor.status_code == 409

    hierarchy = client.get(f"/properties/{prop_id}/hierarchy", headers=headers).json()
    floor_id = hierarchy["blocks"][0]["floors"][0]["id"]
    dup_unit = client.post(
        f"/properties/{prop_id}/floors/{floor_id}/units",
        json={"unit_number": "alpha-101", "unit_type": UnitType.ROOM.value},
        headers=headers,
    )
    assert dup_unit.status_code == 409


def test_admin_cannot_target_other_property_block_or_floor(
    client: TestClient,
    world: AuthWorld,
) -> None:
    headers_a = _auth_header(client, world.prop_a.admin.email)
    headers_b = _auth_header(client, world.prop_b.admin.email)
    hierarchy_b = client.get(
        f"/properties/{world.prop_b.property_id}/hierarchy",
        headers=headers_b,
    ).json()
    floor_b_id = hierarchy_b["blocks"][0]["floors"][0]["id"]

    floor_resp = client.post(
        f"/properties/{world.prop_a.property_id}/blocks/{world.prop_b.block_id}/floors",
        json={"floor_number": 5, "label": "5th Floor"},
        headers=headers_a,
    )
    assert floor_resp.status_code == 404

    unit_resp = client.post(
        f"/properties/{world.prop_a.property_id}/floors/{floor_b_id}/units",
        json={"unit_number": "X-501", "unit_type": UnitType.ROOM.value},
        headers=headers_a,
    )
    assert unit_resp.status_code == 404


@pytest.mark.parametrize("role_attr", ["resident", "staff"])
def test_non_admins_cannot_create_or_modify_property_structures(
    client: TestClient,
    world: AuthWorld,
    role_attr: str,
) -> None:
    user: User = getattr(world.prop_a, role_attr)
    headers = _auth_header(client, user.email)
    prop_id = world.prop_a.property_id
    hierarchy = client.get(f"/properties/{prop_id}/hierarchy", headers=headers).json()
    floor_id = hierarchy["blocks"][0]["floors"][0]["id"]

    assert (
        client.post(f"/properties/{prop_id}/blocks", json={"name": "Unauthorized"}, headers=headers).status_code
        == 403
    )
    assert (
        client.post(
            f"/properties/{prop_id}/blocks/{world.prop_a.block_id}/floors",
            json={"floor_number": 9, "label": "9th Floor"},
            headers=headers,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/properties/{prop_id}/floors/{floor_id}/units",
            json={"unit_number": "901", "unit_type": UnitType.ROOM.value},
            headers=headers,
        ).status_code
        == 403
    )
    assert client.get(f"/properties/{prop_id}/users", headers=headers).status_code == 403
    assert (
        client.patch(
            f"/properties/{prop_id}/residents/{world.prop_a.resident.id}/unit",
            json={"unit_id": world.prop_a.unit_id},
            headers=headers,
        ).status_code
        == 403
    )


def test_other_property_admin_rejected_on_all_setup_endpoints(
    client: TestClient,
    world: AuthWorld,
) -> None:
    headers_b = _auth_header(client, world.prop_b.admin.email)
    prop_a_id = world.prop_a.property_id
    hierarchy_a = client.get(
        f"/properties/{prop_a_id}/hierarchy",
        headers=_auth_header(client, world.prop_a.admin.email),
    ).json()
    floor_a_id = hierarchy_a["blocks"][0]["floors"][0]["id"]

    assert (
        client.post(f"/properties/{prop_a_id}/blocks", json={"name": "Sneaky"}, headers=headers_b).status_code
        == 403
    )
    assert (
        client.post(
            f"/properties/{prop_a_id}/blocks/{world.prop_a.block_id}/floors",
            json={"floor_number": 9, "label": "9th Floor"},
            headers=headers_b,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/properties/{prop_a_id}/floors/{floor_a_id}/units",
            json={"unit_number": "901", "unit_type": UnitType.ROOM.value},
            headers=headers_b,
        ).status_code
        == 403
    )
    assert client.get(f"/properties/{prop_a_id}/users", headers=headers_b).status_code == 403
    assert (
        client.patch(
            f"/properties/{prop_a_id}/residents/{world.prop_a.resident.id}/unit",
            json={"unit_id": world.prop_a.unit_id},
            headers=headers_b,
        ).status_code
        == 403
    )


def test_list_property_users_scoped_and_filtered(client: TestClient, world: AuthWorld) -> None:
    headers = _auth_header(client, world.prop_a.admin.email)
    prop_id = world.prop_a.property_id

    all_resp = client.get(f"/properties/{prop_id}/users", headers=headers)
    assert all_resp.status_code == 200
    all_users = all_resp.json()
    assert {u["id"] for u in all_users} == {
        world.prop_a.admin.id,
        world.prop_a.staff.id,
        world.prop_a.resident.id,
    }
    assert all("password_hash" not in u for u in all_users)

    residents_resp = client.get(
        f"/properties/{prop_id}/users",
        params={"role": UserRole.RESIDENT.value},
        headers=headers,
    )
    assert residents_resp.status_code == 200
    assert [u["id"] for u in residents_resp.json()] == [world.prop_a.resident.id]

    staff_resp = client.get(
        f"/properties/{prop_id}/users",
        params={"role": UserRole.STAFF.value},
        headers=headers,
    )
    assert staff_resp.status_code == 200
    assert [u["id"] for u in staff_resp.json()] == [world.prop_a.staff.id]


def test_assign_resident_to_unit_and_validations(client: TestClient, world: AuthWorld) -> None:
    headers = _auth_header(client, world.prop_a.admin.email)
    prop_id = world.prop_a.property_id
    hierarchy = client.get(f"/properties/{prop_id}/hierarchy", headers=headers).json()
    floor_id = hierarchy["blocks"][0]["floors"][0]["id"]

    new_unit = client.post(
        f"/properties/{prop_id}/floors/{floor_id}/units",
        json={"unit_number": "Alpha-102", "unit_type": UnitType.ROOM.value},
        headers=headers,
    ).json()

    assign_resp = client.patch(
        f"/properties/{prop_id}/residents/{world.prop_a.resident.id}/unit",
        json={"unit_id": new_unit["id"]},
        headers=headers,
    )
    assert assign_resp.status_code == 200, assign_resp.text
    assert assign_resp.json()["unit_id"] == new_unit["id"]

    cross_prop_unit = client.patch(
        f"/properties/{prop_id}/residents/{world.prop_a.resident.id}/unit",
        json={"unit_id": world.prop_b.unit_id},
        headers=headers,
    )
    assert cross_prop_unit.status_code == 400

    staff_assign = client.patch(
        f"/properties/{prop_id}/residents/{world.prop_a.staff.id}/unit",
        json={"unit_id": new_unit["id"]},
        headers=headers,
    )
    assert staff_assign.status_code == 400

    other_prop_resident = client.patch(
        f"/properties/{prop_id}/residents/{world.prop_b.resident.id}/unit",
        json={"unit_id": new_unit["id"]},
        headers=headers,
    )
    assert other_prop_resident.status_code == 404
