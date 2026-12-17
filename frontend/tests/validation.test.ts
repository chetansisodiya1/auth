import { describe, expect, it } from 'vitest'
import {
  changePasswordSchema,
  email,
  loginSchema,
  name,
  password,
  recoveryCode,
  resetSchema,
  verificationCode,
} from '../src/lib/validation'
import { initials, dateLabel } from '../src/account/format'

describe('credential validation', () => {
  it('trims names and addresses while preserving password whitespace', () => {
    expect(name.parse('  Meera Shah  ')).toBe('Meera Shah')
    expect(email.parse('  meera+app@example.com  ')).toBe('meera+app@example.com')
    expect(password.parse('  long password  ')).toBe('  long password  ')
    expect(loginSchema.parse({ email: 'meera@example.com', password: 'old' }).password).toBe('old')
  })

  it('checks empty names, invalid addresses, minimums and upper limits', () => {
    expect(name.safeParse('  ').success).toBe(false)
    expect(name.safeParse('a'.repeat(81)).success).toBe(false)
    expect(email.safeParse('someone@').success).toBe(false)
    expect(password.safeParse('a'.repeat(11)).success).toBe(false)
    expect(password.safeParse('a'.repeat(12)).success).toBe(true)
    expect(password.safeParse('a'.repeat(129)).success).toBe(false)
  })

  it('prevents mismatches and reuse when changing an existing password', () => {
    const pair = { password: 'a-test-password', confirmPassword: 'a-test-password' }
    expect(resetSchema.safeParse({ ...pair, confirmPassword: 'x' }).success).toBe(false)
    expect(
      changePasswordSchema.safeParse({ ...pair, currentPassword: pair.password }).success,
    ).toBe(false)
    expect(
      changePasswordSchema.safeParse({ ...pair, currentPassword: 'something else' }).success,
    ).toBe(true)
  })

  it('keeps leading zeros and normalizes copied recovery codes', () => {
    expect(verificationCode.parse('001238')).toBe('001238')
    expect(verificationCode.safeParse('0123').success).toBe(false)
    expect(verificationCode.safeParse('12w456').success).toBe(false)
    expect(recoveryCode.parse(' 79ff-abcd ef01 ')).toBe('79FFABCDEF01')
    expect(recoveryCode.safeParse('aaaa-bbbb').success).toBe(false)
  })
})

describe('profile formatting', () => {
  it('uses first and last initials and handles a single name', () => {
    expect(initials(' Demo User ')).toBe('DU')
    expect(initials('jane doe smith')).toBe('JS')
    expect(initials('anu')).toBe('A')
  })
  it('formats password changes in the design date format', () => {
    expect(dateLabel('2026-12-08T10:00:00')).toBe('8 Dec 2026')
  })
})
