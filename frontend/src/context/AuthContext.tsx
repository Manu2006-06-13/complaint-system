import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  authApi,
  getStoredToken,
  propertiesApi,
  setStoredToken,
  setUnauthorizedHandler,
} from '../lib/api'
import type {
  LoginPayload,
  PropertyHierarchy,
  RegisterPayload,
  TokenResponse,
  User,
} from '../types/api'

interface AuthContextValue {
  user: User | null
  property: PropertyHierarchy | null
  token: string | null
  isLoading: boolean
  isAuthenticated: boolean
  sessionNotice: string | null
  clearSessionNotice: () => void
  login: (payload: LoginPayload) => Promise<User>
  register: (payload: RegisterPayload) => Promise<User>
  logout: () => void
  refreshProperty: () => Promise<PropertyHierarchy | null>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken())
  const [user, setUser] = useState<User | null>(null)
  const [property, setProperty] = useState<PropertyHierarchy | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredToken()))
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)

  const clearSession = useCallback((notice: string | null = null) => {
    setStoredToken(null)
    setToken(null)
    setUser(null)
    setProperty(null)
    setSessionNotice(notice)
  }, [])

  const applyTokenResponse = useCallback(async (res: TokenResponse): Promise<User> => {
    setStoredToken(res.access_token)
    setToken(res.access_token)
    setUser(res.user)
    setSessionNotice(null)
    try {
      const hierarchy = await propertiesApi.getHierarchy(res.user.property_id)
      setProperty(hierarchy)
    } catch {
      setProperty(null)
    }
    return res.user
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession('Your session expired. Please sign in again.')
    })
    return () => setUnauthorizedHandler(null)
  }, [clearSession])

  useEffect(() => {
    const existingToken = getStoredToken()
    if (!existingToken) {
      setIsLoading(false)
      return
    }

    let active = true
    ;(async () => {
      try {
        const currentUser = await authApi.me()
        if (!active) return
        setUser(currentUser)
        try {
          const hierarchy = await propertiesApi.getHierarchy(currentUser.property_id)
          if (active) setProperty(hierarchy)
        } catch {
          if (active) setProperty(null)
        }
      } catch {
        if (active) {
          clearSession(null)
        }
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [clearSession])

  const login = useCallback(
    async (payload: LoginPayload): Promise<User> => {
      const res = await authApi.login(payload)
      return applyTokenResponse(res)
    },
    [applyTokenResponse],
  )

  const register = useCallback(
    async (payload: RegisterPayload): Promise<User> => {
      const res = await authApi.register(payload)
      return applyTokenResponse(res)
    },
    [applyTokenResponse],
  )

  const logout = useCallback(() => {
    clearSession(null)
  }, [clearSession])

  const refreshProperty = useCallback(async (): Promise<PropertyHierarchy | null> => {
    if (!user) return null
    const hierarchy = await propertiesApi.getHierarchy(user.property_id)
    setProperty(hierarchy)
    return hierarchy
  }, [user])

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      property,
      token,
      isLoading,
      isAuthenticated: Boolean(user && token),
      sessionNotice,
      clearSessionNotice,
      login,
      register,
      logout,
      refreshProperty,
    }),
    [
      user,
      property,
      token,
      isLoading,
      sessionNotice,
      clearSessionNotice,
      login,
      register,
      logout,
      refreshProperty,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider')
  }
  return ctx
}
