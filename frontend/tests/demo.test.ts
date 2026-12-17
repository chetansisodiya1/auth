import { afterEach, describe, expect, it, vi } from 'vitest'
import { DemoStore } from '../demo/store'
import type { Session } from '../src/lib/contracts'

const registration = { email: 'tester@example.com', password: 'test-only-pass', name: 'Test User' }

function demo() {
  const store = new DemoStore()
  const { key, session } = store.session()
  const post = (path: string, body: unknown = {}) =>
    store.post(key, session.csrfToken, 'Chrome/1', path, body) as Session
  return { store, key, session, post }
}

afterEach(() => vi.useRealTimers())

describe('the Vite fixtures', () => {
  it('rejects an old session and a mismatched CSRF token', () => {
    const { store, key, post } = demo()
    expect(() => store.post(key, 'bad', '', '/auth/login', {})).toThrow('session changed')
    post('/auth/logout')
    expect(() => post('/auth/register', registration)).toThrow('session changed')
  })

  it('holds unverified registrations until a valid code arrives', () => {
    const { post } = demo()
    const result = post('/auth/register', registration)
    expect(result.user).toBeNull()
    expect(result.challenge?.step).toBe('email')
    expect(() => post('/auth/login', registration)).toThrow('Incorrect email')
    expect(() => post('/auth/resend')).toThrow('Wait before')
    const final = post('/auth/verify-email', { code: result.challenge?.demoCode })
    expect(final.user?.email).toBe(registration.email)
    expect(final.challenge).toBeNull()
  })

  it('resends after 30 seconds and expires the challenge after 10 minutes', () => {
    vi.useFakeTimers()
    const { store, key, post } = demo()
    post('/auth/register', registration)
    vi.advanceTimersByTime(30000)
    const resent = post('/auth/resend')
    expect(resent.challenge?.demoCode).toMatch(/^\d{6}$/)
    vi.advanceTimersByTime(600001)
    expect(store.session(key).session.challenge).toBeNull()
    expect(() => post('/auth/verify-email', { code: resent.challenge?.demoCode })).toThrow(
      'expired',
    )
  })

  it('rejects stale reset links and never stores the password in the profile', () => {
    vi.useFakeTimers()
    const { store, post } = demo()
    const code = post('/auth/register', registration).challenge?.demoCode
    const verified = post('/auth/verify-email', { code })
    expect(JSON.stringify(verified)).not.toContain(registration.password)
    const guest = store.session()
    const response = store.post(guest.key, guest.session.csrfToken, '', '/auth/forgot-password', {
      email: registration.email,
    })
    expect(response).toHaveProperty('demoResetToken')
    vi.advanceTimersByTime(15 * 60 * 1000 + 1)
    const body = {
      token: 'demoResetToken' in response ? response.demoResetToken : undefined,
      password: 'another-password',
    }
    expect(() =>
      store.post(guest.key, guest.session.csrfToken, '', '/auth/reset-password', body),
    ).toThrow('expired')
  })
})
