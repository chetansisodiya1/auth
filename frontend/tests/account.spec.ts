import { expect, test } from '@playwright/test'
import { TOTP } from 'otpauth'
import {
  assertFit,
  button,
  demoLogin,
  label,
  link,
  login,
  register,
  signOut,
  testPassword,
} from './helpers'

test('guest routes, session restore, profile photo and name editing', async ({ page }) => {
  await page.goto('/security')
  await expect(page).toHaveURL(/sign-in$/)
  const email = await register(page)
  const thumbnail = await page.screenshot({ clip: { x: 0, y: 0, width: 80, height: 80 } })
  await button(page, 'Edit profile').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const file = page.locator('input[type=file]')
  await file.setInputFiles({
    name: 'wrong.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('text'),
  })
  await expect(page.getByRole('alert')).toContainText('JPG, PNG or WebP')
  await file.setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: thumbnail })
  await expect(page.locator('[role=dialog] img')).toHaveAttribute(
    'src',
    /^data:image\/jpeg;base64,/,
  )
  await label(page, 'Full name').fill('Maya Singh')
  await button(page, 'Save changes').click()
  await expect(page.getByRole('heading', { name: 'Maya Singh' })).toBeVisible()
  await page.reload()
  await expect(page.locator('.person img')).toBeVisible()
  await expect(page.getByText(email)).toBeVisible()
  await button(page, 'Edit profile').click()
  await button(page, 'Remove').click()
  await button(page, 'Save changes').click()
  await expect(page.locator('.person .avatar')).toHaveText('MS')
  await link(page, 'Manage sessions').click()
  await expect(page).toHaveURL(/security#sessions/)
  await expect(page.locator('#sessions')).toBeInViewport()
  await assertFit(page)
})

test('change password rejects wrong current value and saves only after confirmation', async ({
  page,
}) => {
  const email = await register(page)
  await link(page, 'Security').click()
  await button(page, 'Change password').click()
  const dialog = page.getByRole('dialog')
  const nextPassword = 'test-another-67890'
  await label(page, 'Current password').fill('oops')
  await label(page, 'New password').fill(nextPassword)
  await label(page, 'Confirm password').fill(nextPassword)
  await dialog.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByRole('alert')).toContainText('current password is incorrect')
  await label(page, 'Current password').fill(testPassword)
  await dialog.getByRole('button', { name: 'Change password' }).click()
  await expect(dialog).toHaveCount(0)
  await signOut(page)
  await login(page, email, nextPassword)
  await expect(page).toHaveURL(/dashboard$/)
})

test('authenticator enrollment, one-time recovery codes, renewal and disabling', async ({
  page,
}) => {
  const email = await register(page)
  await link(page, 'Security').click()
  await button(page, 'Set up').click()
  await button(page, 'Show QR code').click()
  const dialog = page.getByRole('dialog')
  const base32 = await dialog.getByText(/^[A-Z2-7]{32}$/).innerText()
  const generator = new TOTP({ secret: base32 })
  const otp = label(page, '6-digit verification code')
  await otp.fill(generator.generate())
  await button(page, 'Enable two-step verification').click()
  const codes = dialog.getByText(/^[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/)
  await expect(codes).toHaveCount(8)
  const first = await codes.first().innerText()
  const download = page.waitForEvent('download')
  await button(page, 'Download').click()
  expect((await download).suggestedFilename()).toBe('chetqn-recovery-codes.txt')
  await button(page, 'I’ve saved my codes').click()
  await expect(page.getByText('8 unused codes remaining')).toBeVisible()
  await signOut(page)
  await login(page, email)
  await button(page, 'Use a recovery code').click()
  await label(page, 'Recovery code').fill(first.toLowerCase())
  await button(page, 'Verify and sign in').click()
  await link(page, 'Security').click()
  await expect(page.getByText('7 unused codes remaining')).toBeVisible()
  await signOut(page)
  await login(page, email)
  await button(page, 'Use a recovery code').click()
  await label(page, 'Recovery code').fill(first)
  await button(page, 'Verify and sign in').click()
  await expect(page.getByRole('alert')).toContainText('already been used')
  await button(page, 'Use an authenticator code').click()
  await otp.fill(generator.generate())
  await button(page, 'Verify and sign in').click()
  await link(page, 'Security').click()
  await button(page, 'Regenerate').click()
  await otp.fill(generator.generate())
  await button(page, 'Generate new codes').click()
  await expect(codes).toHaveCount(8)
  expect(await codes.first().innerText()).not.toBe(first)
  await button(page, 'I’ve saved my codes').click()
  await button(page, 'Manage').click()
  await otp.fill(generator.generate())
  await button(page, 'Turn off two-step verification').click()
  await expect(button(page, 'Set up')).toBeVisible()
  await signOut(page)
  await login(page, email)
  await expect(page).toHaveURL(/dashboard$/)
})

test('sign out everywhere can be cancelled and invalidates other sessions', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = await register(page)
  const other = await browser.newPage({ baseURL })
  try {
    await login(other, email)
    await expect(other).toHaveURL(/dashboard$/)
    await link(page, 'Security').click()
    await button(page, 'Sign out everywhere').click()
    await button(page, 'Cancel').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await button(page, 'Sign out everywhere').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Sign out everywhere' }).click()
    await expect(page).toHaveURL(/sign-in$/)
    await other.reload()
    await expect(other).toHaveURL(/sign-in$/)
  } finally {
    await other.close()
  }
})

test('session expiry while editing leads back to sign-in', async ({ page, context }) => {
  await demoLogin(page)
  await button(page, 'Edit profile').click()
  await context.clearCookies()
  await button(page, 'Save changes').click()
  await expect(page).toHaveURL(/sign-in$/)
  await expect(page.getByRole('status')).toContainText('session expired')
})
