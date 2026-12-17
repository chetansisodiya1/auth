// In-memory fixtures for Vite only. No mail, identity provider or external service is contacted.
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto'
import { TOTP } from 'otpauth'
import { z } from 'zod'
import type { Account, Challenge, PostEndpoints, Session } from '../src/lib/contracts.ts'
import {
  email,
  loginSchema,
  name,
  password,
  recoveryCode,
  signUpSchema,
  verificationCode,
} from '../src/lib/validation.ts'

const seedEmail = 'demo@example.com'
const seedPassword = 'Chetqn-demo-2026'
const seedCode = '084123'
const minute = 60000
const random = () => randomBytes(24).toString('hex')
const newCode = () => String(randomInt(1000000)).padStart(6, '0')
const newRecoveryCodes = () =>
  Array.from({ length: 8 }, () =>
    randomBytes(6).toString('hex').toUpperCase().match(/.{4}/g)!.join('-'),
  )

export class DemoError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

function hash(value: string, salt = random()) {
  return { salt, digest: scryptSync(value, salt, 32) }
}

type User = {
  name: string
  email: string
  avatar: string | null
  password: ReturnType<typeof hash>
  changedAt: string
  factor?: 'demo' | TOTP
  codes: string[]
  reset?: { token: string; expires: number }
}

type Client = {
  csrfToken: string
  expires: number
  user?: User
  challenge?: {
    user: User
    step: 'two-factor' | 'email'
    code: string
    resendAt: number
    expires: number
  }
  signIn?: Account['lastSignIn']
  enrollment?: TOTP
}

function profile(fullName: string, address: string, pass: string): User {
  return {
    name: fullName,
    email: address,
    password: hash(pass),
    avatar: null,
    changedAt: new Date().toISOString(),
    codes: [],
  }
}

function validPassword(user: User, value: string) {
  return timingSafeEqual(user.password.digest, hash(value, user.password.salt).digest)
}

function verifyFactor(user: User, body: unknown) {
  const { method, code } = z
    .object({ method: z.enum(['authenticator', 'recovery']), code: z.string() })
    .parse(body)
  if (method === 'recovery') {
    const formatted = recoveryCode.parse(code)
    const index = user.codes.findIndex((entry) => entry.replaceAll('-', '') === formatted)
    if (index < 0) throw new DemoError('This recovery code is incorrect or has already been used.')
    user.codes.splice(index, 1)
  } else {
    const valid =
      user.factor === 'demo'
        ? code === seedCode
        : user.factor?.validate({ token: verificationCode.parse(code), window: 1 }) != null
    if (!valid) throw new DemoError('Incorrect code. Check your authenticator and try again.')
  }
}

function deviceLabel(agent: string) {
  const browser = /Edg\//.test(agent)
    ? 'Edge'
    : /Firefox|FxiOS/.test(agent)
      ? 'Firefox'
      : /Chrome|CriOS/.test(agent)
        ? 'Chrome'
        : /Safari/.test(agent)
          ? 'Safari'
          : 'Browser'
  const os = /iPhone/.test(agent)
    ? 'iPhone'
    : /iPad/.test(agent)
      ? 'iPad'
      : /Android/.test(agent)
        ? 'Android'
        : /Mac OS/.test(agent)
          ? 'macOS'
          : /Windows/.test(agent)
            ? 'Windows'
            : /Linux/.test(agent)
              ? 'Linux'
              : null
  return os ? browser + ' on ' + os : browser
}

export class DemoStore {
  private clients = new Map<string, Client>()
  private users = new Map<string, User>()
  private seed = profile('Demo User', seedEmail, seedPassword)
  private originalHash = this.seed.password

  constructor() {
    this.seed.factor = 'demo'
    this.seed.changedAt = new Date(Date.now() - 6 * 24 * 60 * minute).toISOString()
    this.seed.codes = newRecoveryCodes()
    this.users.set(seedEmail, this.seed)
  }

  private clearExpired() {
    for (const [id, client] of this.clients) {
      if (client.expires < Date.now()) this.clients.delete(id)
      if (client.challenge && client.challenge.expires < Date.now()) delete client.challenge
    }
  }

  session(key?: string) {
    this.clearExpired()
    const client = key && this.clients.get(key)
    if (client) return { key, session: this.view(client) }
    const id = random()
    const guest = { csrfToken: random(), expires: Date.now() + 8 * 60 * minute }
    this.clients.set(id, guest)
    return { key: id, session: this.view(guest) }
  }

  private view(client: Client): Session {
    const { user, challenge: pending } = client
    let challenge: Challenge | null = null
    if (pending?.step === 'email') {
      challenge = {
        step: 'email',
        email: pending.user.email,
        name: pending.user.name,
        resendAt: pending.resendAt,
        expiresAt: pending.expires,
        demoCode: pending.code,
      }
    } else if (pending) {
      challenge = { step: 'two-factor' }
      if (pending.user.factor === 'demo') {
        challenge.demoCode = seedCode
        challenge.demoRecoveryCode = pending.user.codes[0]
      }
    }
    return {
      csrfToken: client.csrfToken,
      demo: {
        email: seedEmail,
        password: this.seed.password === this.originalHash ? seedPassword : undefined,
        authenticatorCode: user?.factor === 'demo' ? seedCode : undefined,
      },
      user:
        user && client.signIn
          ? {
              name: user.name,
              email: user.email,
              avatar: user.avatar,
              passwordChangedAt: user.changedAt,
              twoFactor: Boolean(user.factor),
              recoveryCodesRemaining: user.codes.length,
              lastSignIn: client.signIn,
            }
          : null,
      challenge,
    }
  }

  private revoke(user: User, keep?: Client) {
    for (const [id, client] of this.clients) {
      if (client !== keep && (client.user === user || client.challenge?.user === user))
        this.clients.delete(id)
    }
  }

  private signIn(client: Client, user: User, agent: string) {
    client.user = user
    client.csrfToken = random()
    delete client.challenge
    client.signIn = { device: deviceLabel(agent), at: new Date().toISOString() }
    return this.view(client)
  }

  private begin(client: Client, user: User, agent: string, register = false) {
    if (!register && !user.factor) return this.signIn(client, user, agent)
    client.challenge = {
      user,
      step: register ? 'email' : 'two-factor',
      code: newCode(),
      resendAt: Date.now() + 30000,
      expires: Date.now() + 10 * minute,
    }
    return this.view(client)
  }

  post(
    key: string,
    csrf: string,
    agent: string,
    path: string,
    body: unknown,
  ): PostEndpoints[keyof PostEndpoints]['result'] {
    this.clearExpired()
    const client = this.clients.get(key)
    if (!client) throw new DemoError('Your session expired. Please sign in again.', 401)
    if (client.csrfToken !== csrf)
      throw new DemoError('Your session changed. Please try again.', 403)
    const current = client.user
    if (path === '/auth/logout' || path === '/account/logout-all') {
      if (path === '/account/logout-all' && current) this.revoke(current, client)
      client.user = undefined
      client.challenge = undefined
      client.signIn = undefined
      client.enrollment = undefined
      client.csrfToken = random()
      return this.view(client)
    }

    if (current) {
      if (!path.startsWith('/account/'))
        throw new DemoError('Already signed in. Refresh to continue.', 403)
      return this.account(client, current, path, body)
    }
    const pending = client.challenge
    switch (path) {
      case '/demo/provider': {
        z.object({ provider: z.enum(['google', 'github']) }).parse(body)
        return this.begin(client, this.seed, agent)
      }
      case '/auth/register': {
        const data = signUpSchema.parse(body)
        const address = data.email.toLowerCase()
        if (this.users.has(address))
          throw new DemoError('An account with this email already exists. Try signing in.')
        return this.begin(client, profile(data.name, address, data.password), agent, true)
      }
      case '/auth/login': {
        const data = loginSchema.parse(body)
        const user = this.users.get(data.email.toLowerCase())
        if (!user || !validPassword(user, data.password))
          throw new DemoError('Incorrect email or password.')
        return this.begin(client, user, agent)
      }
      case '/auth/verify-email':
      case '/auth/resend': {
        if (pending?.step !== 'email')
          throw new DemoError('Your code expired. Please sign up again.', 410)
        if (path === '/auth/resend') {
          if (pending.resendAt > Date.now())
            throw new DemoError('Wait before requesting another code.', 429)
          return this.begin(client, pending.user, agent, true)
        }
        if (z.object({ code: verificationCode }).parse(body).code !== pending.code)
          throw new DemoError('Incorrect code. Check your email and try again.')
        if (this.users.has(pending.user.email))
          throw new DemoError('This account already exists. Try signing in.')
        this.users.set(pending.user.email, pending.user)
        return this.signIn(client, pending.user, agent)
      }
      case '/auth/two-factor': {
        if (pending?.step !== 'two-factor')
          throw new DemoError('Your sign-in expired. Please sign in again.', 410)
        verifyFactor(pending.user, body)
        return this.signIn(client, pending.user, agent)
      }
      case '/auth/forgot-password': {
        const user = this.users.get(z.object({ email }).parse(body).email.toLowerCase())
        if (user) user.reset = { token: random(), expires: Date.now() + 15 * minute }
        return { demoResetToken: user?.reset?.token }
      }
      case '/auth/reset-password': {
        const data = z.object({ token: z.string().min(1), password }).parse(body)
        const user = [...this.users.values()].find((u) => u.reset?.token === data.token)
        if (!user?.reset || user.reset.expires < Date.now())
          throw new DemoError('This reset link is invalid or has expired.')
        user.password = hash(data.password)
        user.changedAt = new Date().toISOString()
        delete user.reset
        this.revoke(user, client)
        delete client.challenge
        client.csrfToken = random()
        return this.view(client)
      }
      default:
        throw new DemoError('Please sign in again.', 401)
    }
  }

  private account(client: Client, user: User, path: string, body: unknown) {
    switch (path) {
      case '/account/profile': {
        const data = z
          .object({
            name,
            avatar: z
              .string()
              .max(200000)
              .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)
              .nullable(),
          })
          .parse(body)
        user.name = data.name
        user.avatar = data.avatar
        break
      }
      case '/account/password': {
        const data = z.object({ password, currentPassword: z.string() }).parse(body)
        if (!validPassword(user, data.currentPassword))
          throw new DemoError('Your current password is incorrect.')
        if (data.currentPassword === data.password)
          throw new DemoError('Choose a different password.')
        user.password = hash(data.password)
        user.changedAt = new Date().toISOString()
        delete user.reset
        this.revoke(user, client)
        break
      }
      case '/account/two-factor/setup': {
        if (user.factor) throw new DemoError('Two-step verification is already on.')
        const factor = new TOTP({ issuer: 'Chetqn Auth (demo)', label: user.email })
        client.enrollment = factor
        return { secret: factor.secret.base32, uri: factor.toString() }
      }
      case '/account/two-factor/enable': {
        const { code } = z.object({ code: verificationCode }).parse(body)
        if (user.factor || !client.enrollment)
          throw new DemoError('Start authenticator setup again.')
        if (client.enrollment.validate({ token: code, window: 1 }) === null)
          throw new DemoError('Incorrect code. Try the latest code from your app.')
        user.factor = client.enrollment
        delete client.enrollment
        user.codes = newRecoveryCodes()
        return { session: this.view(client), codes: user.codes }
      }
      case '/account/two-factor/disable':
      case '/account/recovery-codes': {
        if (!user.factor) throw new DemoError('Set up an authenticator first.')
        verifyFactor(user, body)
        if (path === '/account/recovery-codes') {
          user.codes = newRecoveryCodes()
          return { session: this.view(client), codes: user.codes }
        }
        delete user.factor
        user.codes = []
        break
      }
      default:
        throw new DemoError('Unknown demo action.', 404)
    }
    return this.view(client)
  }
}
