from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.dependencies import (
    require_admin,
    require_property_access,
    scope_query_to_property,
    verify_property_access,
)
from app.models import Block, Floor, Property, Unit, User, UserRole
from app.schemas import (
    AssignUnitRequest,
    BlockCreate,
    BlockHierarchyResponse,
    BlockResponse,
    FloorCreate,
    FloorHierarchyResponse,
    FloorResponse,
    PropertyHierarchyResponse,
    UnitCreate,
    UnitResponse,
    UserResponse,
)

router = APIRouter(prefix="/properties", tags=["properties"])


def _get_unit_in_property(db: Session, unit_id: int, property_id: int) -> Unit | None:
    return db.scalar(
        select(Unit)
        .join(Floor, Unit.floor_id == Floor.id)
        .join(Block, Floor.block_id == Block.id)
        .where(Unit.id == unit_id, Block.property_id == property_id)
    )


@router.get("/{property_id}/hierarchy", response_model=PropertyHierarchyResponse)
def get_property_hierarchy(
    property_id: int,
    _current_user: User = Depends(require_property_access),
    db: Session = Depends(get_db),
) -> PropertyHierarchyResponse:
    property_row = db.scalar(
        select(Property)
        .where(Property.id == property_id)
        .options(
            selectinload(Property.blocks)
            .selectinload(Block.floors)
            .selectinload(Floor.units)
        )
    )
    if property_row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property not found",
        )

    blocks = [
        BlockHierarchyResponse(
            id=block.id,
            property_id=block.property_id,
            name=block.name,
            floors=[
                FloorHierarchyResponse(
                    id=floor.id,
                    block_id=floor.block_id,
                    floor_number=floor.floor_number,
                    label=floor.label,
                    units=[
                        UnitResponse.model_validate(unit)
                        for unit in sorted(floor.units, key=lambda u: (u.unit_number, u.id))
                    ],
                )
                for floor in sorted(block.floors, key=lambda f: (f.floor_number, f.id))
            ],
        )
        for block in sorted(property_row.blocks, key=lambda b: (b.name, b.id))
    ]
    return PropertyHierarchyResponse(
        id=property_row.id,
        name=property_row.name,
        property_type=property_row.property_type,
        address=property_row.address,
        blocks=blocks,
    )


@router.post(
    "/{property_id}/blocks",
    response_model=BlockResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_block(
    property_id: int,
    payload: BlockCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> BlockResponse:
    verify_property_access(current_user, property_id)

    property_row = db.get(Property, property_id)
    if property_row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property not found",
        )

    existing = db.scalar(
        select(Block.id).where(
            Block.property_id == property_id,
            func.lower(Block.name) == payload.name.lower(),
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A block with this name already exists in this property",
        )

    block = Block(property_id=property_id, name=payload.name)
    db.add(block)
    db.commit()
    db.refresh(block)
    return BlockResponse.model_validate(block)


@router.post(
    "/{property_id}/blocks/{block_id}/floors",
    response_model=FloorResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_floor(
    property_id: int,
    block_id: int,
    payload: FloorCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> FloorResponse:
    verify_property_access(current_user, property_id)

    block = db.scalar(
        select(Block).where(Block.id == block_id, Block.property_id == property_id)
    )
    if block is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Block not found in this property",
        )

    existing = db.scalar(
        select(Floor.id).where(
            Floor.block_id == block_id,
            Floor.floor_number == payload.floor_number,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A floor with this number already exists in this block",
        )

    floor = Floor(
        block_id=block_id,
        floor_number=payload.floor_number,
        label=payload.label,
    )
    db.add(floor)
    db.commit()
    db.refresh(floor)
    return FloorResponse.model_validate(floor)


@router.post(
    "/{property_id}/floors/{floor_id}/units",
    response_model=UnitResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_unit(
    property_id: int,
    floor_id: int,
    payload: UnitCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> UnitResponse:
    verify_property_access(current_user, property_id)

    floor = db.scalar(
        select(Floor)
        .join(Block, Floor.block_id == Block.id)
        .where(Floor.id == floor_id, Block.property_id == property_id)
    )
    if floor is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Floor not found in this property",
        )

    existing = db.scalar(
        select(Unit.id).where(
            Unit.floor_id == floor_id,
            func.lower(Unit.unit_number) == payload.unit_number.lower(),
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A unit with this number already exists on this floor",
        )

    unit = Unit(
        floor_id=floor_id,
        unit_number=payload.unit_number,
        unit_type=payload.unit_type,
    )
    db.add(unit)
    db.commit()
    db.refresh(unit)
    return UnitResponse.model_validate(unit)


@router.get("/{property_id}/users", response_model=list[UserResponse])
def list_property_users(
    property_id: int,
    role: UserRole | None = Query(default=None),
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[UserResponse]:
    verify_property_access(current_user, property_id)

    stmt = scope_query_to_property(select(User), User, current_user)
    if role is not None:
        stmt = stmt.where(User.role == role)
    stmt = stmt.order_by(User.role, User.name, User.id)

    users = db.scalars(stmt).all()
    return [UserResponse.model_validate(user) for user in users]


@router.patch(
    "/{property_id}/residents/{resident_id}/unit",
    response_model=UserResponse,
)
def assign_resident_unit(
    property_id: int,
    resident_id: int,
    payload: AssignUnitRequest,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> UserResponse:
    verify_property_access(current_user, property_id)

    user = db.scalar(
        select(User).where(User.id == resident_id, User.property_id == property_id)
    )
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found in this property",
        )
    if user.role != UserRole.RESIDENT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only residents can be assigned to a unit",
        )

    unit = _get_unit_in_property(db, payload.unit_id, property_id)
    if unit is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unit does not belong to this property",
        )

    user.unit_id = unit.id
    db.commit()
    db.refresh(user)
    return UserResponse.model_validate(user)
