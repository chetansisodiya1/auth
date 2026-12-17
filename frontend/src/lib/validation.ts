import { z } from 'zod'

export const email = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  .max(254, 'Email is too long.')
  .pipe(z.email('Enter a valid email address.'))
export const name = z
  .string()
  .trim()
  .min(1, 'Enter your name.')
  .max(80, 'Use 80 characters or fewer.')
export const password = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(128, 'Use 128 characters or fewer.')
export const existingPassword = z
  .string()
  .min(1, 'Enter your password.')
  .max(128, 'Use 128 characters or fewer.')
export const verificationCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.')
export const recoveryCode = z
  .string()
  .trim()
  .toUpperCase()
  .transform((text) => text.replace(/[-\s]/g, ''))
  .pipe(z.string().regex(/^[A-Z0-9]{12}$/, 'Enter your 12-character recovery code.'))

export const signUpSchema = z.object({ name, email, password })
export const loginSchema = z.object({ email, password: existingPassword })
export const resetSchema = z
  .object({ password, confirmPassword: z.string() })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  })
export const changePasswordSchema = resetSchema
  .safeExtend({ currentPassword: existingPassword })
  .refine((data) => data.password !== data.currentPassword, {
    path: ['password'],
    message: 'Choose a different password.',
  })
