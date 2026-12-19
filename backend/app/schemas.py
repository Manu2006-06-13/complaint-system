from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models import PropertyType, UnitType, UserRole


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    property_id: int = Field(gt=0)
    unit_id: int = Field(gt=0)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Name must not be blank")
        return stripped

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return value.strip().lower()


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return value.strip().lower()


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: UserRole
    property_id: int
    unit_id: int | None
    specialty: str | None
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class _StrippedNameMixin(BaseModel):
    @staticmethod
    def _strip_required(value: str, label: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError(f"{label} must not be blank")
        return stripped


class BlockCreate(_StrippedNameMixin):
    name: str = Field(min_length=1, max_length=150)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        return cls._strip_required(value, "Block name")


class FloorCreate(_StrippedNameMixin):
    floor_number: int
    label: str = Field(min_length=1, max_length=100)

    @field_validator("label")
    @classmethod
    def strip_label(cls, value: str) -> str:
        return cls._strip_required(value, "Floor label")


class UnitCreate(_StrippedNameMixin):
    unit_number: str = Field(min_length=1, max_length=100)
    unit_type: UnitType

    @field_validator("unit_number")
    @classmethod
    def strip_unit_number(cls, value: str) -> str:
        return cls._strip_required(value, "Unit number")


class AssignUnitRequest(BaseModel):
    unit_id: int = Field(gt=0)


class UnitResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    floor_id: int
    unit_number: str
    unit_type: UnitType


class FloorResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    block_id: int
    floor_number: int
    label: str


class FloorHierarchyResponse(FloorResponse):
    units: list[UnitResponse]


class BlockResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    property_id: int
    name: str


class BlockHierarchyResponse(BlockResponse):
    floors: list[FloorHierarchyResponse]


class PropertyHierarchyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    property_type: PropertyType
    address: str
    blocks: list[BlockHierarchyResponse]
