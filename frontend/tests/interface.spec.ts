import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { assertFit, button, demoLogin, label, link, testEmail, testPassword } from './helpers'

async function checkAccessibility(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  const issues = violations.map((v) => [
    v.id,
    v.nodes.map((node) => [node.target, node.failureSummary]),
  ])
  expect.soft(issues, screen).toEqual([])
}

test('changing sign-in steps keeps the card visible without an intermediate loader', async ({
  page,
}) => {
  await page.goto('/sign-in')
  const emailLink = link(page, 'Continue with email')
  await expect(emailLink).toBeVisible()
  await expect(emailLink).toHaveCSS('font-family', /Geist Mono/)
  const stopSampling = await page.evaluateHandle(() => {
    const flashes = new Set<string>()
    function sample() {
      let element = document.querySelector<HTMLElement>('.auth-card')
      if (!element?.offsetHeight) flashes.add(location.pathname + ' missing card')
      while (element) {
        if (Number(getComputedStyle(element).opacity) < 1)
          flashes.add(location.pathname + ' faded page')
        element = element.parentElement
      }
      frame = requestAnimationFrame(sample)
    }
    let frame = requestAnimationFrame(sample)
    return () => {
      cancelAnimationFrame(frame)
      return [...flashes]
    }
  })

  await emailLink.click()
  await expect(label(page, 'Email address')).toHaveCSS('font-family', /Geist Mono/)
  await link(page, 'Forgot password?').click()
  await link(page, 'Back to sign in').click()
  await link(page, 'Create an account').click()
  await link(page, 'Sign in').click()
  await emailLink.click()
  await expect(button(page, 'Sign in')).toBeVisible()
  expect(await stopSampling.evaluate((stop) => stop())).toEqual([])
})

test('all ten screens fit a narrow viewport and meet automated accessibility checks', async ({
  page,
}) => {
  test.setTimeout(75000)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const check = async (heading: string, title = heading) => {
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeAttached()
    await expect(page).toHaveTitle(title)
    if (title !== 'Overview' && title !== 'Security') {
      const card = page.locator('.auth-card')
      await expect(card.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      await expect(card.locator('.brand-tile')).toBeVisible()
      expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    }
    await assertFit(page)
    await checkAccessibility(page, heading)
  }
  await page.goto('/')
  await check('Sign in')
  await page.goto('/sign-in/notes')
  await check('Continue to Notes')
  await expect(page.locator('.auth-card .connected-marks .application-mark')).toBeVisible()
  await link(page, 'Continue with email').click()
  await check('Sign in with email')
  await link(page, 'Forgot password?').click()
  await check('Forgot password?', 'Forgot password')
  await label(page, 'Email address').fill('demo@example.com')
  await button(page, 'Send reset link').click()
  await link(page, 'Open demo reset link').click()
  await check('Set a new password')
  await page.goto('/sign-up')
  await check('Create your account')
  await label(page, 'Full name').fill('Example')
  await label(page, 'Email address').fill('long-address-for-layout-testing-' + testEmail())
  await label(page, 'Password').fill(testPassword)
  await button(page, 'Create account').click()
  await check('Check your email')
  await page.goto('/')
  await button(page, 'Continue with Google').click()
  await check('Two-step verification')
  await expect(page.locator('.auth-card .otp-digit')).toHaveCount(6)
  await expect(page.locator('.auth-card .otp-divider')).toBeVisible()
  await page.getByRole('button', { name: /Use demo code/ }).click()
  await button(page, 'Verify and sign in').click()
  await check('Demo User', 'Overview')
  await link(page, 'Security').click()
  await check('Security')
  await button(page, 'Manage').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await checkAccessibility(page, 'Manage authenticator')
  const dialog = page.getByRole('dialog')
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
})

test('keyboard navigation, OTP paste, accessible dialogs and focus return', async ({
  page,
  browserName,
}) => {
  if (browserName === 'chromium')
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await button(page, 'Continue with Google').focus()
  await page.keyboard.press('Enter')
  const code = label(page, '6-digit verification code')
  await code.focus()
  if (browserName === 'chromium') {
    await page.evaluate(() => navigator.clipboard.writeText('084 123'))
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+v' : 'Control+v')
  } else {
    await code.pressSequentially('084123')
  }
  await expect(code).toHaveValue('084123')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/dashboard$/)
  await button(page, 'Edit profile').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'Edit profile')).toBeFocused()
})

test('no raw credential storage, desktop and mobile actions stay reachable', async ({ page }) => {
  await demoLogin(page)
  const header = await page.getByRole('navigation', { name: 'Account' }).elementHandle()
  await link(page, 'Security').click()
  await expect(page.getByRole('region', { name: 'Sessions' })).toBeVisible()
  expect(await header.evaluate((el) => el.isConnected)).toBe(true)
  for (const width of [320, 360, 393, 480, 481, 640, 660, 661, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 620 })
    await assertFit(page)
    const target = await button(page, 'Change password').boundingBox()
    expect(target).not.toBeNull()
    expect(target!.x + target!.width).toBeLessThanOrEqual(width)
  }
  const saved = await page.evaluate(() => ({
    cookies: document.cookie,
    storage: [...Object.keys(localStorage), ...Object.keys(sessionStorage)],
  }))
  expect(saved.cookies).not.toContain('chetqn_demo')
  expect(saved.storage).toEqual([])
})

test('service interruption, retry and live OAuth navigation', async ({ page }) => {
  let down = true
  await page.route('**/api/session', async (route) => {
    if (down) return route.fulfill({ status: 503, body: 'Temporarily unavailable' })
    return route.fulfill({
      json: { user: null, challenge: null, csrfToken: 'test-token', application: 'notes' },
    })
  })
  await page.route('**/oauth2/authorization/github', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>GitHub redirect</title>' }),
  )
  await page.goto('/sign-in')
  await expect(page.getByRole('heading', { name: 'Can’t connect' })).toBeVisible()
  down = false
  await button(page, 'Try again').click()
  await expect(page.getByRole('heading', { name: 'Continue to Notes' })).toBeVisible()
  await expect(button(page, 'Demo')).toHaveCount(0)
  await button(page, 'Continue with GitHub').click()
  await expect(page).toHaveURL(/\/oauth2\/authorization\/github$/)
})
