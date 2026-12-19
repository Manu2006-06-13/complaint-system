export type UserRole = 'resident' | 'staff' | 'admin'
export type PropertyType = 'hostel' | 'pg' | 'apartment'
export type UnitType = 'room' | 'flat' | 'common_area'

export interface User {
  id: number
  name: string
  email: string
  role: UserRole
  property_id: number
  unit_id: number | null
  specialty: string | null
  created_at: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  user: User
}

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  name: string
  email: string
  password: string
  property_id: number
  unit_id: number
}

export interface Unit {
  id: number
  floor_id: number
  unit_number: string
  unit_type: UnitType
}

export interface Floor {
  id: number
  block_id: number
  floor_number: number
  label: string
}

export interface FloorHierarchy extends Floor {
  units: Unit[]
}

export interface Block {
  id: number
  property_id: number
  name: string
}

export interface BlockHierarchy extends Block {
  floors: FloorHierarchy[]
}

export interface PropertyHierarchy {
  id: number
  name: string
  property_type: PropertyType
  address: string
  blocks: BlockHierarchy[]
}

export interface CreateBlockPayload {
  name: string
}

export interface CreateFloorPayload {
  floor_number: number
  label: string
}

export interface CreateUnitPayload {
  unit_number: string
  unit_type: UnitType
}
