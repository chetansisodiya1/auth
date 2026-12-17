import { expect, test } from '@playwright/test'
import { button, label } from './helpers'

test('sign-in preserves the CSRF token and tab handle through a second-factor challenge', async ({
  page,
}) => {
  const flow = 'q'.repeat(43)
  const guest = {
    csrfToken: 'first',
    user: null,
    challenge: null,
    application: { id: 'links', name: 'Links', icon: 'link' },
  }
  await page.route('**/api/session', (route) => route.fulfill({ json: guest }))
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({ json: { ...guest, csrfToken: 'second', challenge: { step: 'two-factor' } } }),
  )
  await page.route('**/api/auth/two-factor', (route) =>
    route.fulfill({
      json: {
        ...guest,
        csrfToken: 'third',
        continueAuthorization: true,
        user: {
          email: 'tester@example.com',
          name: 'Test User',
          twoFactor: true,
          recoveryCodesRemaining: 8,
          lastSignIn: { device: 'Browser', at: new Date().toISOString() },
          passwordChangedAt: null,
          avatar: null,
        },
      },
    }),
  )
  await page.route('**/oauth2/continue?flow=' + flow, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>OAuth continuation</title>' }),
  )
  await page.goto('/sign-in?redirect_uri=https://invalid.example/&flow=' + flow)
  await expect(page.getByRole('heading', { name: 'Continue to Links' })).toBeVisible()
  await expect(page).toHaveTitle('Continue to Links')
  await page.getByRole('link', { name: 'Continue with email' }).click()
  await label(page, 'Email address').fill('tester@example.com')
  await label(page, 'Password').fill('example-password')
  const login = page.waitForRequest('**/api/auth/login')
  await button(page, 'Sign in').click()
  const request = await login
  expect(request.method()).toBe('POST')
  expect(request.headers()['x-csrf-token']).toBe('first')
  expect(request.headers()['x-auth-flow']).toBe(flow)
  expect(request.postDataJSON()).toEqual({
    email: 'tester@example.com',
    password: 'example-password',
  })
  await expect(page.getByRole('heading', { name: 'Two-step verification' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Use demo code/ })).toHaveCount(0)
  const verification = page.waitForRequest('**/api/auth/two-factor')
  await label(page, '6-digit verification code').fill('001234')
  await button(page, 'Verify and sign in').click()
  expect((await verification).headers()['x-csrf-token']).toBe('second')
  expect((await verification).headers()['x-auth-flow']).toBe(flow)
  expect((await verification).postDataJSON()).toEqual({ method: 'authenticator', code: '001234' })
  await expect(page).toHaveURL('/oauth2/continue?flow=' + flow)
})

test('registration resends after the deadline and keeps codes private', async ({ page }) => {
  const guest = { csrfToken: 'test', user: null, challenge: null }
  const challenge = {
    step: 'email',
    name: 'Test',
    email: 'test@example.com',
    resendAt: Date.now() - 100,
    expiresAt: Date.now() + 120000,
  }
  const newExpiry = Date.now() + 600000
  await page.route('**/api/session', (route) => route.fulfill({ json: { ...guest, challenge } }))
  await page.route('**/api/auth/resend', (route) =>
    route.fulfill({
      json: {
        ...guest,
        challenge: { ...challenge, resendAt: Date.now() + 30000, expiresAt: newExpiry },
      },
    }),
  )
  await page.goto('/verify-email')
  await expect(page.locator('time')).toHaveAttribute(
    'datetime',
    new Date(challenge.expiresAt).toISOString(),
  )
  await label(page, '6-digit verification code').fill('000321')
  await button(page, 'Resend code').click()
  await expect(page.getByRole('button', { name: /Resend code in/ })).toBeDisabled()
  await expect(page.locator('time')).toHaveAttribute('datetime', new Date(newExpiry).toISOString())
  await expect(label(page, '6-digit verification code')).toHaveValue('')
  await expect(page.getByRole('button', { name: /Use demo code/ })).toHaveCount(0)
})

test('recovery requests in live mode do not disclose account existence or a reset link', async ({
  page,
}) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { csrfToken: 'test', user: null, challenge: null } }),
  )
  await page.route('**/api/auth/forgot-password', (route) => route.fulfill({ json: {} }))
  await page.goto('/forgot-password')
  await label(page, 'Email address').fill('tester@example.com')
  await button(page, 'Send reset link').click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await expect(page.getByText(/If an account exists/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open demo reset link' })).toHaveCount(0)
})

function googleAccount() {
  return {
    name: 'Test User',
    email: 'tester@example.com',
    twoFactor: false,
    recoveryCodesRemaining: 0,
    lastSignIn: { device: 'Browser', at: new Date().toISOString() },
    passwordChangedAt: null,
    avatar: null,
    providers: [
      { id: 'google', linked: true },
      { id: 'github', linked: false },
    ],
    pendingLink: undefined as undefined | { provider: string; token: string },
  }
}

test('connected accounts require explicit confirmation and allow cancelling a verified link', async ({
  page,
  baseURL,
}) => {
  const user = googleAccount()
  let csrfToken = 'first'
  let starts = 0
  const decisions: boolean[] = []
  const snapshot = () => ({ user, csrfToken, challenge: null })
  await page.route('**/api/session', (route) => route.fulfill({ json: snapshot() }))
  await page.route('**/api/account/providers/start', (route) => {
    expect(route.request().headers()['x-csrf-token']).toBe(csrfToken)
    expect(route.request().postDataJSON()).toEqual({ provider: 'github' })
    starts++
    return route.fulfill({
      json: { authorizationUrl: 'https://github.com/login/oauth/authorize?state=test' },
    })
  })
  await page.route('https://github.com/**', (route) => {
    user.pendingLink = { provider: 'github', token: String(starts).repeat(43) }
    csrfToken = 'after-callback-' + starts
    // WebKit cannot fulfill an intercepted request with a 302.
    const review = new URL('/security?link=review', baseURL)
    return route.fulfill({
      contentType: 'text/html',
      body: `<a href="${review.href}">Authorize GitHub</a>`,
    })
  })
  await page.route('**/api/account/providers/finish', (route) => {
    expect(route.request().headers()['x-csrf-token']).toBe(csrfToken)
    const { confirm, token } = route.request().postDataJSON()
    expect(token).toBe(user.pendingLink?.token)
    decisions.push(confirm)
    user.pendingLink = undefined
    user.providers[1].linked = confirm
    csrfToken = 'finished-' + starts
    return route.fulfill({ json: snapshot() })
  })

  await page.goto('/dashboard')
  await page.getByRole('link', { name: /Connected accounts/ }).click()
  await expect(page).toHaveURL(/security#connections$/)
  const connected = page.getByRole('region', { name: 'Connected accounts' })
  await expect(connected).toBeFocused()
  await expect(connected.getByText('Linked', { exact: true })).toHaveCount(1)
  await expect(button(page, 'Link Google')).toHaveCount(0)
  for (const choice of ['Cancel', 'Confirm link']) {
    await button(page, 'Link GitHub').click()
    await page.getByRole('link', { name: 'Authorize GitHub' }).click()
    const dialog = page.getByRole('dialog', { name: 'Link GitHub?' })
    await expect(dialog).toContainText(user.email)
    expect(decisions).toHaveLength(starts - 1)
    await dialog.getByRole('button', { name: choice }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page).toHaveURL('/security')
  }
  expect(decisions).toEqual([false, true])
  await expect(connected.getByText('Linked', { exact: true })).toHaveCount(2)
  await expect(button(page, 'Link GitHub')).toHaveCount(0)
})

test('an expired or conflicting link closes the dialog without approving a replacement', async ({
  page,
}) => {
  const user = googleAccount()
  const snapshot = () => ({ user, csrfToken: 'test', challenge: null })
  await page.route('**/api/session', (route) => route.fulfill({ json: snapshot() }))
  for (const status of [410, 409]) {
    user.pendingLink = { provider: 'github', token: 'a'.repeat(43) }
    const message = status === 410 ? 'This verification has expired.' : 'Already linked.'
    await page.route(
      '**/api/account/providers/finish',
      (route) => {
        expect(route.request().postDataJSON()).toEqual({ token: 'a'.repeat(43), confirm: true })
        user.pendingLink =
          status === 410 ? { provider: 'github', token: 'b'.repeat(43) } : undefined
        return route.fulfill({ status, json: { message } })
      },
      { times: 1 },
    )
    await page.goto('/security?link=review')
    await button(page, 'Confirm link').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('alert')).toContainText(message)
    await expect(button(page, 'Link GitHub')).toBeEnabled()
  }
})

test('connected accounts reject navigation outside the chosen provider', async ({ page }) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { user: googleAccount(), csrfToken: 'test', challenge: null } }),
  )
  await page.route('**/api/account/providers/start', (route) =>
    route.fulfill({ json: { authorizationUrl: 'https://github.com@invalid.example/' } }),
  )
  await page.goto('/security')
  await button(page, 'Link GitHub').click()
  await expect(page.getByRole('alert')).toContainText('Something went wrong')
  await expect(page).toHaveURL('/security')
})

test('an email conflict explains how to link from the original account', async ({ page }) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { csrfToken: 'guest', user: null, challenge: null } }),
  )
  await page.goto('/sign-in?error=existing')
  await expect(page.getByRole('alert')).toContainText('Security → Connected accounts')
})
