import { expect, test, type Page } from '@playwright/test'
import { TOTP } from 'otpauth'
import { button, label, link, login, signOut, testEmail, testPassword } from './helpers'

const notes = 'http://127.0.0.1:9101'
const links = 'http://127.0.0.1:9102'
const inbox = 'http://127.0.0.1:8025/api/v1'

type Message = { ID: string; Subject: string; To: { Address: string }[] }

async function emailBody(address: string, subject: string) {
  let message: Message | undefined
  await expect
    .poll(async () => {
      const list = await fetch(inbox + '/messages').then((r) => r.json())
      message = list.messages.find(
        (m: Message) => m.To[0].Address === address && m.Subject.includes(subject),
      )
      return Boolean(message)
    })
    .toBe(true)
  const mail = await fetch(inbox + '/message/' + message!.ID).then((r) => r.json())
  return mail.Text as string
}

async function signup(page: Page, email: string) {
  await label(page, 'Full name').fill('Local Tester')
  await label(page, 'Email address').fill(email)
  await label(page, 'Password').fill(testPassword)
  await button(page, 'Create account').click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await expect(page.getByText('Use demo code')).toHaveCount(0)
  const code = (await emailBody(email, 'verification')).match(/\b[0-9]{6}\b/)![0]
  await page.reload()
  await label(page, '6-digit verification code').fill(code)
  await button(page, 'Verify email').click()
}

test('two registered apps exchange distinct codes and reuse a central sign-in', async ({
  page,
}) => {
  const email = testEmail()
  await page.goto(notes)
  await link(page, 'Sign in with Chetqn').click()
  await expect(page.getByRole('heading', { name: 'Continue to Notes' })).toBeVisible()
  await expect(button(page, 'Demo')).toHaveCount(0)
  await link(page, 'Create an account').click()
  await signup(page, email)
  await expect(page).toHaveURL(notes + '/')
  await expect(page.getByText(email, { exact: false })).toBeVisible()
  await link(page, 'Open Links').click()
  await expect(page).toHaveURL(links + '/')
  await expect(page.getByText(email, { exact: false })).toBeVisible()
  await page.goto('/dashboard')
  await signOut(page)
  await page.goto(links + '/login')
  await expect(page.getByRole('heading', { name: 'Continue to Links' })).toBeVisible()
  await link(page, 'Continue with email').click()
  await label(page, 'Email address').fill(email)
  await label(page, 'Password').fill(testPassword)
  await button(page, 'Sign in').click()
  await expect(page).toHaveURL(links + '/')
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([])
})

test('profile, authenticator, single-use recovery and sign-out everywhere', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = testEmail()
  await page.goto('/sign-up')
  await signup(page, email)
  await expect(page).toHaveURL(/dashboard$/)
  const image = await page.screenshot({ clip: { x: 0, y: 0, width: 100, height: 100 } })
  await button(page, 'Edit profile').click()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: image })
  await expect(page.locator('[role=dialog] img')).toHaveAttribute('src', /^data:image\/jpeg/)
  await label(page, 'Full name').fill('Updated Tester')
  await button(page, 'Save changes').click()
  await expect(page.getByRole('heading', { name: 'Updated Tester' })).toBeVisible()
  await page.reload()
  await expect(page.locator('.person img')).toBeVisible()
  await link(page, 'Security').click()
  await button(page, 'Set up').click()
  await button(page, 'Show QR code').click()
  const dialog = page.getByRole('dialog')
  const key = await dialog.getByText(/^[A-Z2-7]{32}$/).innerText()
  const otp = new TOTP({ secret: key }).generate()
  await label(page, '6-digit verification code').fill(otp)
  await button(page, 'Enable two-step verification').click()
  const codes = dialog.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  await expect(codes).toHaveCount(8)
  const [first, second, third] = await codes.allTextContents()
  await button(page, 'I’ve saved my codes').click()
  await signOut(page)
  await page.goto(notes + '/login')
  await link(page, 'Continue with email').click()
  await label(page, 'Email address').fill(email)
  await label(page, 'Password').fill(testPassword)
  await button(page, 'Sign in').click()
  await expect(page).toHaveURL(/\/two-step-verification\?flow=[\w-]{43}$/)
  await label(page, '6-digit verification code').fill(otp)
  await button(page, 'Verify and sign in').click()
  await expect(page.getByRole('alert')).toContainText('new code')
  await button(page, 'Use a recovery code').click()
  await label(page, 'Recovery code').fill(first)
  await button(page, 'Verify and sign in').click()
  await expect(page).toHaveURL(notes + '/')
  await link(page, 'Open Links').click()
  await expect(page).toHaveURL(links + '/')
  await expect(page.getByText(email, { exact: false })).toBeVisible()
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/dashboard$/)
  const other = await browser.newPage({ baseURL })
  try {
    await login(other, email)
    await button(other, 'Use a recovery code').click()
    await label(other, 'Recovery code').fill(first)
    await button(other, 'Verify and sign in').click()
    await expect(other.getByRole('alert')).toContainText('already been used')
    await label(other, 'Recovery code').fill(second)
    await button(other, 'Verify and sign in').click()
    await expect(other).toHaveURL(/dashboard$/)
    await link(page, 'Security').click()
    await button(page, 'Regenerate').click()
    await button(page, 'Use a recovery code').click()
    await label(page, 'Recovery code').fill(third)
    await button(page, 'Generate new codes').click()
    await expect(codes).toHaveCount(8)
    await button(page, 'I’ve saved my codes').click()
    await button(page, 'Sign out everywhere').click()
    await dialog.getByRole('button', { name: 'Sign out everywhere' }).click()
    await expect(page).toHaveURL(/sign-in$/)
    await other.reload()
    await expect(other).toHaveURL(/sign-in$/)
  } finally {
    await other.close()
  }
})

test('password reset revokes an existing login and a link works once', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = testEmail()
  await page.goto('/sign-up')
  await signup(page, email)
  await expect(page).toHaveURL(/dashboard$/)
  const other = await browser.newPage({ baseURL })
  try {
    await other.goto('/forgot-password')
    await label(other, 'Email address').fill(email)
    await button(other, 'Send reset link').click()
    await expect(other.getByText('If an account exists', { exact: false })).toBeVisible()
    const url = (await emailBody(email, 'Reset')).match(
      /http:\/\/localhost:5173\/reset-password\?token=[\w-]+/,
    )![0]
    const password = 'live-changed-test-pass'
    for (const attempt of [1, 2]) {
      await other.goto(url)
      await label(other, 'New password').fill(password)
      await label(other, 'Confirm password').fill(password)
      await button(other, 'Reset password').click()
      if (attempt === 1) await expect(other).toHaveURL(/sign-in$/)
      else await expect(other.getByRole('alert')).toContainText('invalid or has expired')
    }
    await page.reload()
    await expect(page).toHaveURL(/sign-in$/)
    await login(page, email, password)
    await expect(page).toHaveURL(/dashboard$/)
  } finally {
    await other.close()
  }
})
