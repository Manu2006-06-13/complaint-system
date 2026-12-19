import type {
  Block,
  CreateBlockPayload,
  CreateFloorPayload,
  CreateUnitPayload,
  Floor,
  LoginPayload,
  PropertyHierarchy,
  RegisterPayload,
  TokenResponse,
  Unit,
  User,
  UserRole,
} from '../types/api'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '')
export const TOKEN_STORAGE_KEY = 'cms_access_token'

type UnauthorizedHandler = () => void
let unauthorizedHandler: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler
}

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors (e.g. restricted privacy mode).
  }
}

export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

function parseErrorDetail(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail
    if (typeof detail === 'string' && detail.trim()) {
      return detail
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const messages = detail
        .map((item) => {
          if (item && typeof item === 'object' && 'msg' in item) {
            const loc =
              'loc' in item && Array.isArray((item as { loc: unknown[] }).loc)
                ? (item as { loc: unknown[] }).loc.filter((part) => part !== 'body').join('.')
                : ''
            const msg = String((item as { msg: unknown }).msg)
            return loc ? `${loc}: ${msg}` : msg
          }
          return ''
        })
        .filter(Boolean)
      if (messages.length > 0) {
        return messages.join(' · ')
      }
    }
  }
  return fallback
}

interface RequestOptions extends RequestInit {
  skipAuth?: boolean
  skipUnauthorizedHandler?: boolean
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { skipAuth = false, skipUnauthorizedHandler = false, headers: rawHeaders, ...rest } = options
  const headers = new Headers(rawHeaders)

  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json')
  }
  if (rest.body && !(rest.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  if (!skipAuth) {
    const token = getStoredToken()
    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers,
    })
  } catch {
    throw new ApiError(0, 'Unable to reach the server. Check that the backend is running.')
  }

  if (response.status === 401 && !skipUnauthorizedHandler && unauthorizedHandler) {
    unauthorizedHandler()
  }

  const contentType = response.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? await response.json().catch(() => null) : null

  if (!response.ok) {
    throw new ApiError(
      response.status,
      parseErrorDetail(payload, `Request failed with status ${response.status}`),
    )
  }

  return payload as T
}

export const authApi = {
  login(data: LoginPayload): Promise<TokenResponse> {
    return apiRequest<TokenResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
      skipAuth: true,
      skipUnauthorizedHandler: true,
    })
  },
  register(data: RegisterPayload): Promise<TokenResponse> {
    return apiRequest<TokenResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
      skipAuth: true,
      skipUnauthorizedHandler: true,
    })
  },
  me(): Promise<User> {
    return apiRequest<User>('/auth/me')
  },
}

export const propertiesApi = {
  getHierarchy(propertyId: number): Promise<PropertyHierarchy> {
    return apiRequest<PropertyHierarchy>(`/properties/${propertyId}/hierarchy`)
  },
  createBlock(propertyId: number, data: CreateBlockPayload): Promise<Block> {
    return apiRequest<Block>(`/properties/${propertyId}/blocks`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  createFloor(propertyId: number, blockId: number, data: CreateFloorPayload): Promise<Floor> {
    return apiRequest<Floor>(`/properties/${propertyId}/blocks/${blockId}/floors`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  createUnit(propertyId: number, floorId: number, data: CreateUnitPayload): Promise<Unit> {
    return apiRequest<Unit>(`/properties/${propertyId}/floors/${floorId}/units`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  },
  listUsers(propertyId: number, role?: UserRole): Promise<User[]> {
    const query = role ? `?role=${encodeURIComponent(role)}` : ''
    return apiRequest<User[]>(`/properties/${propertyId}/users${query}`)
  },
  assignResidentUnit(propertyId: number, residentId: number, unitId: number): Promise<User> {
    return apiRequest<User>(`/properties/${propertyId}/residents/${residentId}/unit`, {
      method: 'PATCH',
      body: JSON.stringify({ unit_id: unitId }),
    })
  },
}
