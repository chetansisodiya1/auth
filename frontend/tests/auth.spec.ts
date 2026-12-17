import { expect, test } from '@playwright/test'
import {
  assertFit,
  button,
  label,
  link,
  login,
  register,
  signOut,
  testEmail,
  testPassword,
} from './helpers'

test('provider styles match in both themes and Notes is kept across sign-in methods', async ({
  page,
}) => {
  await page.goto('/sign-in/notes')
  await expect(page.getByRole('heading', { name: 'Continue to Notes' })).toBeVisible()
  await expect(page.getByText('A single sign-in for @chetqn apps.')).toBeVisible()
  for (const mode of ['dark', 'light']) {
    const toggle = button(page, 'Switch to ' + mode + ' mode')
    if (await toggle.isVisible()) await toggle.click()
    await expect(
      button(page, 'Switch to ' + (mode === 'dark' ? 'light' : 'dark') + ' mode'),
    ).toBeVisible()
    await expect(button(page, 'Continue with Google')).toHaveCSS(
      'background-color',
      mode === 'dark' ? 'rgb(29, 29, 32)' : 'rgb(255, 255, 255)',
    )
    const styles = await page.locator('.entry [data-slot=button]').evaluateAll((buttons) =>
      buttons.map((b) => {
        const c = getComputedStyle(b)
        return {
          background: c.backgroundColor,
          border: c.border,
          shadow: c.boxShadow,
          height: c.height,
        }
      }),
    )
    expect(styles).toHaveLength(3)
    expect(styles[0].background).toBe(mode === 'dark' ? 'rgb(29, 29, 32)' : 'rgb(255, 255, 255)')
    expect(styles[0]).toEqual(styles[1])
    expect(styles[0]).toEqual(styles[2])
    await page.reload()
    await expect(
      button(page, 'Switch to ' + (mode === 'dark' ? 'light' : 'dark') + ' mode'),
    ).toBeVisible()
  }
  await link(page, 'Continue with email').click()
  await link(page, 'Other sign-in options').click()
  await expect(page.getByRole('heading', { name: 'Continue to Notes' })).toBeVisible()
  await button(page, 'Continue with GitHub').click()
  await expect(page).toHaveURL(/two-step-verification\?app=notes/)
  await label(page, '6-digit verification code').fill('000000')
  await button(page, 'Verify and sign in').click()
  await expect(page.getByRole('alert')).toContainText('Incorrect code')
  await page.getByRole('button', { name: /Use demo code/ }).click()
  await button(page, 'Verify and sign in').click()
  await expect(page.getByRole('heading', { name: 'Demo User' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('Signed in to Notes in demo mode.')
  await signOut(page)
  await page.goBack()
  await expect(page.getByText('Demo User')).toHaveCount(0)
})

test('email validation, password visibility, failed sign-in and demo autofill', async ({
  page,
}) => {
  await page.goto('/')
  await link(page, 'Continue with email').click()
  await button(page, 'Sign in').click()
  await expect(label(page, 'Email address')).toBeFocused()
  await expect(page.getByText('Enter your email address.')).toBeVisible()
  await label(page, 'Email address').fill('no-account@example.com')
  await label(page, 'Password').fill('bad-password')
  await button(page, 'Show password').click()
  await expect(label(page, 'Password')).toHaveAttribute('type', 'text')
  await button(page, 'Hide password').click()
  await expect(label(page, 'Password')).toHaveAttribute('type', 'password')
  await button(page, 'Sign in').click()
  await expect(page.getByRole('alert')).toContainText('Incorrect email or password')
  await button(page, 'Demo').click()
  await button(page, 'Use demo account').click()
  await expect(label(page, 'Email address')).toHaveValue('demo@example.com')
  await button(page, 'Sign in').click()
  await expect(page.getByText('Two-step verification', { exact: true })).toBeVisible()
})

test('registration, email correction, incomplete and wrong code, refresh, sign-in', async ({
  page,
}) => {
  const email = testEmail()
  await page.goto('/')
  await link(page, 'Create an account').click()
  await button(page, 'Create account').click()
  await expect(page.getByRole('alert')).toHaveCount(3)
  await label(page, 'Full name').fill('Jia Jain')
  await label(page, 'Email address').fill('wrong-' + email)
  await label(page, 'Password').fill('short')
  await button(page, 'Create account').click()
  await expect(page.getByRole('alert')).toHaveText('Use at least 12 characters.')
  await label(page, 'Password').fill(testPassword)
  await button(page, 'Create account').click()
  await link(page, 'Change email address').click()
  await expect(label(page, 'Full name')).toHaveValue('Jia Jain')
  await label(page, 'Email address').fill(email)
  await label(page, 'Password').fill(testPassword)
  await button(page, 'Create account').click()
  await expect(page.getByRole('button', { name: /Resend code in/ })).toBeDisabled()
  await page.reload()
  await expect(page.getByText(email, { exact: false })).toBeVisible()
  const code = label(page, '6-digit verification code')
  await code.fill('123')
  await button(page, 'Verify email').click()
  await expect(page.getByRole('alert')).toContainText('Enter the 6-digit code')
  const fill = page.getByRole('button', { name: /Use demo code/ })
  await code.fill((await fill.innerText()).endsWith('000000') ? '111111' : '000000')
  await button(page, 'Verify email').click()
  await expect(page.getByRole('alert')).toContainText('Incorrect code')
  await fill.click()
  await button(page, 'Verify email').click()
  await expect(page.getByRole('heading', { name: 'Jia Jain' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Jia Jain' })).toBeVisible()
  await assertFit(page)
  await signOut(page)
  await login(page, email)
  await expect(page).toHaveURL(/dashboard$/)
})

test('reset link changes the password once and rejects a second use', async ({ page }) => {
  const email = await register(page)
  await signOut(page)
  await link(page, 'Continue with email').click()
  await label(page, 'Email address').fill(email)
  await link(page, 'Forgot password?').click()
  await expect(page.getByRole('heading', { name: 'Forgot password?' })).toBeVisible()
  await expect(label(page, 'Email address')).toHaveValue(email)
  await button(page, 'Send reset link').click()
  await link(page, 'Open demo reset link').click()
  await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible()
  const url = page.url()
  const changed = 'new-demo-password-1234'
  await label(page, 'New password').fill(changed)
  await label(page, 'Confirm password').fill('different')
  await button(page, 'Reset password').click()
  await expect(page.getByRole('alert')).toContainText('Passwords do not match')
  await label(page, 'Confirm password').fill(changed)
  await button(page, 'Reset password').click()
  await expect(page).toHaveURL(/sign-in$/)
  await page.goto(url)
  await label(page, 'New password').fill(testPassword)
  await label(page, 'Confirm password').fill(testPassword)
  await button(page, 'Reset password').click()
  await expect(page.getByRole('alert')).toContainText('invalid or has expired')
  await login(page, email)
  await expect(page.getByRole('alert')).toContainText('Incorrect email or password')
  await login(page, email, changed)
  await expect(page).toHaveURL(/dashboard$/)
})
