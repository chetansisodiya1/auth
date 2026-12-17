import { expect, test } from '@playwright/test'
import { assertFit, button, label, link } from './helpers'

const admin = {
  id: '4d3f7c2a-1b8e-4a6f-9c5d-2e7b8a1f0c3d',
  role: 'ADMIN',
  adminUntil: null,
  adminSetup: false,
  name: 'Demo Admin',
  email: 'admin@example.com',
  avatar: null,
  passwordChangedAt: null,
  twoFactor: true,
  recoveryCodesRemaining: 8,
  lastSignIn: { device: 'Browser', at: new Date().toISOString() },
}

const session = { csrfToken: 'test-csrf', user: admin, challenge: null }

const member = {
  id: '1ed22483-79da-4ca0-a531-61c811a66bb8',
  name: 'Example Member',
  email: 'member@example.com',
  role: 'USER',
  enabled: true,
  twoFactor: false,
  createdAt: new Date().toISOString(),
  lastLoginAt: Date.now(),
  sessions: 1,
  password: false,
  google: true,
  github: false,
}

test('admin can see the admin requirement, recheck enrollment and confirm a promotion', async ({
  page,
}) => {
  const target = { ...member }
  const changes: unknown[] = []
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { ...session, user: { ...admin, adminUntil: Date.now() + 900_000 } } }),
  )
  await page.route('**/api/admin/users?*', (route) =>
    route.fulfill({ json: { items: [target], total: 1, page: 1, pageSize: 20 } }),
  )
  await page.route('**/api/admin/sessions?*', (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }),
  )
  await page.route('**/api/admin/users/' + target.id, (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: target })
    changes.push(route.request().postDataJSON())
    target.role = 'ADMIN'
    return route.fulfill({ json: { success: true } })
  })

  await page.goto('/admin/users')
  await expect(page).toHaveTitle('Users')
  await page.getByRole('link', { name: /Example Member/ }).click()
  const grant = button(page, 'Grant admin access')
  await expect(grant).toBeVisible()
  await expect(grant).toBeDisabled()
  await expect(grant).toHaveAccessibleDescription(/Security → Authenticator app → Set up/)
  await assertFit(page)

  await button(page, 'Check again').click()
  await expect(grant).toBeDisabled()
  target.twoFactor = true
  await button(page, 'Check again').click()
  await expect(grant).toBeEnabled()
  await expect(button(page, 'Check again')).toHaveCount(0)
  await grant.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(target.email)
  await expect(dialog).toContainText('remove your admin access')
  await expect(dialog).toContainText('your own authenticator')
  expect(changes).toHaveLength(0)
  await dialog.getByLabel('6-digit verification code').fill('123456')
  await dialog.getByRole('button', { name: 'Grant admin access' }).click()
  await expect(button(page, 'Remove admin access')).toBeVisible()
  await expect(grant).toHaveCount(0)
  expect(changes).toEqual([{ action: 'PROMOTE', code: '123456' }])
})

test('an admin can grant access after the account is unblocked', async ({ page }) => {
  const actor = { ...admin, adminUntil: Date.now() + 900_000 }
  const target = { ...member, enabled: false, twoFactor: true }
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { ...session, user: actor } }),
  )
  await page.route('**/api/admin/users/' + target.id, (route) => route.fulfill({ json: target }))
  await page.route('**/api/admin/sessions?*', (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }),
  )
  await page.goto('/admin/users/' + target.id)
  const grant = button(page, 'Grant admin access')
  await expect(grant).toBeDisabled()
  await expect(grant).toHaveAccessibleDescription(/Unblock this account/)
  await expect(button(page, 'Check again')).toHaveCount(0)
  target.enabled = true
  await page.reload()
  await expect(button(page, 'Block account')).toBeVisible()
  await expect(grant).toBeEnabled()
})

test('admins can remove peer access but cannot demote or block themselves', async ({ page }) => {
  const actor = { ...admin, adminUntil: Date.now() + 900_000 }
  const peer = { ...member, role: 'ADMIN', twoFactor: true }
  const changes: unknown[] = []
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { ...session, user: actor } }),
  )
  await page.route('**/api/admin/sessions?*', (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }),
  )
  await page.route('**/api/admin/users/' + actor.id, (route) =>
    route.fulfill({ json: { ...member, ...actor } }),
  )
  await page.route('**/api/admin/users/' + peer.id, (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: peer })
    changes.push(route.request().postDataJSON())
    peer.role = 'USER'
    return route.fulfill({ json: { success: true } })
  })
  await page.goto('/admin/users/' + actor.id)
  await expect(page.getByText('Manage your own sign-in methods', { exact: false })).toBeVisible()
  await expect(button(page, 'Remove admin access')).toHaveCount(0)
  await expect(button(page, 'Block account')).toHaveCount(0)
  await page.goto('/admin/users/' + peer.id)
  await button(page, 'Remove admin access').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('6-digit verification code').fill('654321')
  await dialog.getByRole('button', { name: 'Remove admin access' }).click()
  await expect(button(page, 'Grant admin access')).toBeEnabled()
  expect(changes).toEqual([{ action: 'DEMOTE', code: '654321' }])
})

test('a nominated user activates the first admin and a regular user cannot open admin routes', async ({
  page,
}) => {
  const actor = { ...admin, role: 'USER', adminSetup: false }
  const key = 'a'.repeat(64)
  let body: unknown
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { ...session, user: actor } }),
  )
  await page.route('**/api/account/admin/claim', (route) => {
    body = route.request().postDataJSON()
    return route.fulfill({
      json: { ...session, user: { ...admin, adminUntil: Date.now() + 900_000 } },
    })
  })
  await page.route('**/api/admin/overview', (route) => route.fulfill({ json: overview }))
  await page.goto('/admin')
  await expect(page).toHaveURL(/dashboard$/)
  await link(page, 'Security').click()
  await expect(button(page, 'Activate admin access')).toHaveCount(0)
  actor.adminSetup = true
  await page.reload()
  await button(page, 'Activate admin access').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('One-time setup key', { exact: true }).fill(key)
  await dialog.getByLabel('6-digit verification code').fill('003210')
  await dialog.getByRole('button', { name: 'Verify and activate' }).click()
  await expect(page.getByText('Total users')).toBeVisible()
  expect(body).toEqual({ key, code: '003210' })
  await assertFit(page)
})

const application = {
  id: 'ca_test',
  name: 'GoLink',
  website: 'https://golink.example.com',
  callback: 'https://golink.example.com/callback',
  logo: null,
  scopes: ['openid', 'profile', 'email'],
  enabled: true,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  revision: 1,
}

const overview = {
  counts: {
    users: 3,
    today: 1,
    sessions: 2,
    applications: 1,
    blocked: 0,
    google: 2,
    github: 1,
    twoFactor: 2,
  },
  growth: [],
  recent: [],
  issuer: 'http://localhost:5173',
  localMail: true,
  google: true,
  github: true,
}

test('admin unlocks the panel and registers an application with a one-time secret', async ({
  page,
}) => {
  await page.route('**/api/session', (route) => route.fulfill({ json: session }))
  await page.route('**/api/account/admin/unlock', (route) =>
    route.fulfill({
      json: { ...session, user: { ...admin, adminUntil: Date.now() + 900_000 } },
    }),
  )
  await page.route('**/api/admin/overview', (route) => route.fulfill({ json: overview }))
  await page.route(/\/api\/admin\/applications\?page=\d+$/, (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 12 } }),
  )

  let submitted: Record<string, unknown> | undefined
  await page.route(/\/api\/admin\/applications$/, async (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ status: 405 })
    submitted = route.request().postDataJSON()
    await route.fulfill({ json: { application, secret: 'one-time-client-secret' } })
  })
  await page.route(/\/api\/admin\/applications\/ca_test$/, (route) =>
    route.fulfill({ json: application }),
  )

  let rotated: Record<string, unknown> | undefined
  await page.route(/\/api\/admin\/applications\/ca_test\/status$/, async (route) => {
    rotated = route.request().postDataJSON()
    await route.fulfill({
      json: { application: { ...application, revision: 2 }, secret: 'rotated-client-secret' },
    })
  })

  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Unlock admin panel' })).toBeVisible()
  await label(page, '6-digit verification code').fill('123456')
  await button(page, 'Unlock admin panel').click()
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
  await expect(page.getByText('Total users')).toBeVisible()
  await assertFit(page)

  const menu = page.getByRole('button', { name: 'Open navigation' })
  if (await menu.isVisible()) await menu.click()
  await link(page, 'Applications').click()
  await expect(page.getByRole('heading', { name: 'Applications', exact: true })).toBeVisible()
  await link(page, 'Register application').click()
  await expect(page.getByRole('heading', { name: 'Register application' })).toBeVisible()

  await label(page, 'Application name').fill('GoLink')
  await expect(page.getByRole('region', { name: 'Sign-in preview' })).toContainText(
    'Continue to GoLink',
  )
  await label(page, 'Website URL').fill('https://golink.example.com')
  await label(page, 'Callback URL').fill('https://golink.example.com/callback')
  await label(page, '6-digit verification code').fill('654321')
  await button(page, 'Register application').click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Copy the client secret' })).toBeVisible()
  await expect(dialog.getByText('one-time-client-secret')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Done' })).toBeDisabled()
  await dialog.getByLabel('I have stored this secret safely.').check()
  await dialog.getByRole('button', { name: 'Done' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'GoLink', exact: true })).toBeVisible()
  await expect(page.getByText('ca_test').first()).toBeVisible()
  await assertFit(page)
  expect(submitted).toMatchObject({
    name: 'GoLink',
    website: 'https://golink.example.com',
    callback: 'https://golink.example.com/callback',
    logo: null,
    scopes: ['openid', 'profile', 'email'],
    code: '654321',
  })

  await button(page, 'Rotate client secret').click()
  const rotate = page.getByRole('dialog')
  await rotate.getByLabel('6-digit verification code').fill('111111')
  await rotate.getByRole('button', { name: 'Rotate client secret' }).click()
  const rotatedSecret = page.getByRole('dialog')
  await expect(rotatedSecret.getByRole('heading', { name: 'Copy the client secret' })).toBeVisible()
  await expect(rotatedSecret.getByText('rotated-client-secret')).toBeVisible()
  await rotatedSecret.getByLabel('I have stored this secret safely.').check()
  await rotatedSecret.getByRole('button', { name: 'Done' }).click()
  expect(rotated).toMatchObject({ action: 'ROTATE', revision: 1, code: '111111' })
})

test('registration trend supports focus, zero counts and both navigation layouts', async ({
  page,
}) => {
  const actor = { ...admin, adminUntil: Date.now() + 900_000 }
  const growth = Array.from({ length: 14 }, (_, i) => ({
    date: '2026-12-' + String(i + 1).padStart(2, '0'),
    registrations: i === 2 ? 7 : 0,
  }))
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { ...session, user: actor } }),
  )
  await page.route('**/api/admin/overview', (route) =>
    route.fulfill({ json: { ...overview, growth } }),
  )
  await page.goto('/admin')
  const chart = page.getByRole('group', { name: 'Daily registrations' })
  await expect(chart.getByRole('button')).toHaveCount(14)
  await expect(page.getByText('7 registrations', { exact: true })).toBeVisible()
  await chart.getByRole('button').nth(2).focus()
  await expect(page.getByText('7 on 3 Dec', { exact: true })).toBeVisible()
  await chart.getByRole('button').first().focus()
  await expect(page.getByText('0 on 1 Dec', { exact: true })).toBeVisible()
  await page.setViewportSize({ width: 1024, height: 780 })
  await expect(page.getByRole('timer')).toHaveText(/^\d\d:\d\d$/)
  await button(page, 'Collapse sidebar').click()
  await expect(page.getByRole('navigation', { name: 'Administration' })).toBeHidden()
  await link(page, 'Register application').click()
  await expect(page.getByRole('heading', { name: 'Register application' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Administration' })).toBeHidden()
  await button(page, 'Expand sidebar').click()
  await expect(page.getByRole('navigation', { name: 'Administration' })).toBeVisible()
  await page.setViewportSize({ width: 320, height: 568 })
  await button(page, 'Open navigation').click()
  const drawer = page.getByRole('dialog', { name: 'Admin navigation' })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('timer')).toHaveText(/^\d\d:\d\d$/)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Open navigation')).toBeFocused()
  await assertFit(page)
})

test('editing shows the current app and a live preview before saving', async ({ page }) => {
  const actor = { ...admin, adminUntil: Date.now() + 900_000 }
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { ...session, user: actor } }),
  )
  await page.route('**/api/admin/applications/ca_test', (route) =>
    route.fulfill({ json: application }),
  )
  await page.goto('/admin/applications/ca_test/edit')
  const preview = page.getByRole('region', { name: 'Sign-in preview' })
  await expect(preview).toContainText('Continue to GoLink')
  await expect(label(page, 'Website URL')).toHaveValue(application.website)
  await expect(label(page, 'Callback URL')).toHaveValue(application.callback)
  await label(page, 'Application name').fill('Notes')
  await expect(preview).toContainText('Continue to Notes')
  const buffer = await page.screenshot({ clip: { x: 0, y: 0, width: 80, height: 80 } })
  await label(page, 'Application logo').setInputFiles({
    name: 'icon.png',
    mimeType: 'image/png',
    buffer,
  })
  await expect(preview.locator('img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  await button(page, 'Remove logo').click()
  await expect(preview.locator('img')).toHaveCount(0)
  await link(page, 'Cancel').click()
  await expect(page.getByRole('heading', { level: 1, name: 'GoLink' })).toBeVisible()
})
