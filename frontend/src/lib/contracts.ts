import type { AdminEndpoints, Role } from '@/admin/types'

export type Account = {
  id?: string
  role?: Role
  adminUntil?: number | null
  adminSetup?: boolean
  name: string
  email: string
  avatar: string | null
  passwordChangedAt: string | null
  twoFactor: boolean
  recoveryCodesRemaining: number
  lastSignIn: { device: string; at: string }
  providers?: { id: Provider; linked: boolean }[]
  pendingLink?: { provider: Provider; token: string }
}

export type Challenge =
  | {
      step: 'email'
      email: string
      name: string
      resendAt: number
      expiresAt?: number
      demoCode?: string
    }
  | { step: 'two-factor'; demoCode?: string; demoRecoveryCode?: string }

export type Session = {
  csrfToken: string
  user: Account | null
  challenge: Challenge | null
  application?:
    'notes' | { id: string; name: string; icon: 'notes' | 'link' | 'app'; logo?: string }
  continueAuthorization?: boolean
  demo?: { email: string; password?: string; authenticatorCode?: string }
}

export type Provider = 'google' | 'github'
export type Verification = { method: 'authenticator' | 'recovery'; code: string }
export type Setup = { secret: string; uri: string }
export type CodesResult = { session: Session; codes: string[] }

type Empty = Record<string, never>
type Endpoint<Body, Result = Session> = { body: Body; result: Result }

// Paths are relative to /api. Session tokens are only ever sent as HttpOnly cookies.
export type PostEndpoints = AdminEndpoints & {
  '/account/admin/claim': Endpoint<{ key: string; code: string }>
  '/account/admin/unlock': Endpoint<{ code: string }>
  '/account/admin/lock': Endpoint<Empty>
  '/auth/login': Endpoint<{ email: string; password: string }>
  '/demo/provider': Endpoint<{ provider: Provider }>
  '/auth/register': Endpoint<{ email: string; name: string; password: string }>
  '/auth/verify-email': Endpoint<{ code: string }>
  '/auth/resend': Endpoint<Empty>
  '/auth/forgot-password': Endpoint<{ email: string }, { demoResetToken?: string }>
  '/auth/reset-password': Endpoint<{ token: string; password: string }>
  '/auth/two-factor': Endpoint<Verification>
  '/auth/logout': Endpoint<Empty>
  '/account/logout-all': Endpoint<Empty>
  '/account/profile': Endpoint<{ name: string; avatar: string | null }>
  '/account/providers/start': Endpoint<{ provider: Provider }, { authorizationUrl: string }>
  '/account/providers/finish': Endpoint<{ token: string; confirm: boolean }>
  '/account/password': Endpoint<{ currentPassword: string; password: string }>
  '/account/two-factor/setup': Endpoint<Empty, Setup>
  '/account/two-factor/enable': Endpoint<{ code: string }, CodesResult>
  '/account/two-factor/disable': Endpoint<Verification>
  '/account/recovery-codes': Endpoint<Verification, CodesResult>
}
