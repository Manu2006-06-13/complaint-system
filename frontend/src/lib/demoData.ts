import type { PropertyType, UnitType, UserRole } from '../types/api'

export interface DemoAccount {
  label: string
  role: UserRole
  email: string
  password: string
  propertyName: string
}

export interface DemoPropertyOption {
  id: number
  name: string
  propertyType: PropertyType
  emailPrefix: string
  units: Array<{
    id: number
    label: string
    unitType: UnitType
  }>
}

export const DEMO_PASSWORD = 'DemoPass123!'

export const DEMO_PROPERTIES: DemoPropertyOption[] = [
  {
    id: 1,
    name: 'Oakwood Residency',
    propertyType: 'apartment',
    emailPrefix: 'oakwood',
    units: [
      { id: 1, label: 'Block B · 1st Floor · B-104 (Flat)', unitType: 'flat' },
      { id: 2, label: 'Block B · 2nd Floor · B-204 (Flat)', unitType: 'flat' },
      { id: 3, label: 'Block B · 2nd Floor · B-205 (Flat)', unitType: 'flat' },
    ],
  },
  {
    id: 2,
    name: 'Metro Stay PG',
    propertyType: 'pg',
    emailPrefix: 'metro',
    units: [
      { id: 4, label: 'Main Wing · 1st Floor · Room 101', unitType: 'room' },
      { id: 5, label: 'Main Wing · 1st Floor · Room 102', unitType: 'room' },
      { id: 6, label: 'Main Wing · 2nd Floor · Room 201', unitType: 'room' },
    ],
  },
  {
    id: 3,
    name: 'Campus North Hostel',
    propertyType: 'hostel',
    emailPrefix: 'campus',
    units: [
      { id: 7, label: 'Block C · 1st Floor · Room 11', unitType: 'room' },
      { id: 8, label: 'Block C · 1st Floor · Room 12', unitType: 'room' },
      { id: 9, label: 'Block C · 2nd Floor · Room 21', unitType: 'room' },
    ],
  },
]

export function getDemoAccounts(property: DemoPropertyOption): DemoAccount[] {
  return [
    {
      label: 'Admin',
      role: 'admin',
      email: `admin@${property.emailPrefix}.demo.example`,
      password: DEMO_PASSWORD,
      propertyName: property.name,
    },
    {
      label: 'Staff (Plumbing)',
      role: 'staff',
      email: `plumbing@${property.emailPrefix}.demo.example`,
      password: DEMO_PASSWORD,
      propertyName: property.name,
    },
    {
      label: 'Resident',
      role: 'resident',
      email: `resident1@${property.emailPrefix}.demo.example`,
      password: DEMO_PASSWORD,
      propertyName: property.name,
    },
  ]
}
