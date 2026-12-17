export type Role = 'ADMIN' | 'USER'
export type Page<T> = { items: T[]; total: number; page: number; pageSize: number }
export type Person = {
  id: string
  name: string
  email: string
  role: Role
  enabled: boolean
  createdAt: string
  lastLoginAt: number | null
  twoFactor: boolean
  sessions: number
  password: boolean
  google: boolean
  github: boolean
}
export type UserAction = 'BLOCK' | 'UNBLOCK' | 'SIGN_OUT' | 'PROMOTE' | 'DEMOTE'
export type LoginSession = Pick<Person, 'name' | 'email' | 'role'> & {
  id: string
  userId: string
  device: string
  startedAt: number
  lastAccessAt: number
  current: boolean
}
export type Activity = {
  id: number
  at: number
  type: string
  actor: string | null
  target: string | null
  clientId: string | null
  method: string | null
}
export type OverviewData = {
  counts: Record<
    'users' | 'today' | 'sessions' | 'applications' | 'blocked' | 'google' | 'github' | 'twoFactor',
    number
  >
  growth: { date: string; registrations: number }[]
  recent: Activity[]
  issuer: string
  localMail: boolean
  google: boolean
  github: boolean
}
export type AppForm = {
  name: string
  website: string
  callback: string
  logo: string | null
  scopes: string[]
  revision?: number
}
export type RegisteredApp = AppForm & {
  id: string
  enabled: boolean
  createdAt: number
  updatedAt: number
  revision: number
}
export type AppResult = { application: RegisteredApp; secret?: string }
export type AppAction = 'ENABLE' | 'DISABLE' | 'ROTATE'

type Mutation<T, R = { success: true }> = { body: T & { code: string }; result: R }
export type AdminEndpoints = {
  '/admin/applications': Mutation<AppForm, AppResult>
} & Record<
  `/admin/applications/${string}/status`,
  Mutation<{ action: AppAction; revision: number }, AppResult>
> &
  Record<
    `/admin/applications/${string}`,
    Mutation<AppForm | { action: AppAction; revision: number }, AppResult>
  > &
  Record<`/admin/users/${string}`, Mutation<{ action: UserAction }>> &
  Record<`/admin/sessions/${string}/revoke`, Mutation<unknown>>
