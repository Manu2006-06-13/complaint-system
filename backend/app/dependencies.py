from collections.abc import Callable
from typing import Any, TypeVar

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import Select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, UserRole
from app.security import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)
SelectRowT = TypeVar("SelectRowT", bound=tuple[Any, ...])


def _unauthorized(detail: str = "Could not validate credentials") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _unauthorized("Authentication required")

    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.ExpiredSignatureError:
        raise _unauthorized("Token has expired") from None
    except jwt.InvalidTokenError:
        raise _unauthorized("Invalid authentication token") from None

    subject = payload.get("sub")
    if not isinstance(subject, str) or not subject.isascii() or not subject.isdigit():
        raise _unauthorized("Invalid authentication token")

    user = db.get(User, int(subject))
    if user is None:
        raise _unauthorized()

    token_role = payload.get("role")
    token_property_id = payload.get("property_id")
    if token_role != user.role.value or token_property_id != user.property_id:
        raise _unauthorized("Token claims are no longer valid")

    return user


def require_roles(*allowed_roles: UserRole) -> Callable[..., User]:
    allowed = frozenset(allowed_roles)

    def role_dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this action",
            )
        return current_user

    return role_dependency


require_admin = require_roles(UserRole.ADMIN)
require_staff = require_roles(UserRole.STAFF)
require_resident = require_roles(UserRole.RESIDENT)


def verify_property_access(current_user: User, property_id: int) -> None:
    if current_user.property_id != property_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied for this property",
        )


def require_property_access(
    property_id: int,
    current_user: User = Depends(get_current_user),
) -> User:
    verify_property_access(current_user, property_id)
    return current_user


def scope_query_to_property(
    stmt: Select[SelectRowT],
    model: Any,
    current_user: User,
) -> Select[SelectRowT]:
    return stmt.where(model.property_id == current_user.property_id)
