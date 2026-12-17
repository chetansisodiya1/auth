import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'

export const testPassword = 'test-password-1234'
export function testEmail() {
  return 'demo-' + randomUUID().slice(0, 10) + '@example.com'
}
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
export const label = (page: Page, name: string) => page.getByLabel(name, { exact: true })
export const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })

export async function register(page: Page, email = testEmail()) {
  await page.goto('/sign-up')
  await label(page, 'Full name').fill('Taylor Kapoor')
  await label(page, 'Email address').fill(email)
  await label(page, 'Password').fill(testPassword)
  await button(page, 'Create account').click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await page.getByRole('button', { name: /Use demo code/ }).click()
  await button(page, 'Verify email').click()
  await expect(page).toHaveURL(/\/dashboard$/)
  return email
}

export async function login(page: Page, email: string, password = testPassword) {
  await page.goto('/sign-in/email')
  await label(page, 'Email address').fill(email)
  await label(page, 'Password').fill(password)
  await button(page, 'Sign in').click()
}

export async function demoLogin(page: Page) {
  await page.goto('/')
  await button(page, 'Continue with Google').click()
  await page.getByRole('button', { name: /Use demo code/ }).click()
  await button(page, 'Verify and sign in').click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

export async function signOut(page: Page) {
  await button(page, 'Sign out').click()
  await expect(page).toHaveURL(/\/sign-in$/)
}

export async function assertFit(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(1)
}
