import { test, expect, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { BOOTH_CONFIG } from '../../src/configs/booth'

const viewports = [
  { name: 'desktop', width: 1366, height: 768 },
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'mobile', width: 390, height: 844 },
] as const
// Each real capture also waits for the 160 ms flash and 180 ms settle interval.
const captureDurationMs = BOOTH_CONFIG.captureCount * (BOOTH_CONFIG.countdownSeconds * 1000 + 340) + 100
const progressSteps = ['프레임 선택', '사진 촬영', '사진 선택', '꾸미기', '완성']
const progressRoutes = ['/frames', '/camera', '/select', '/preview', '/complete']

async function expectPageToFit(page: Page, stage: string) {
  const stepIndex = progressRoutes.indexOf(new URL(page.url()).pathname)
  const header = page.locator('.site-header')
  const progress = header.getByRole('navigation', { name: '촬영 진행 단계' })
  await expect(page.locator('.progress-strip')).toHaveCount(0)
  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    await page.evaluate(() => document.fonts.ready)
    await expect(header).toBeVisible()
    expect((await header.boundingBox())!.height, `${stage} header stays on one row at ${viewport.name}`).toBeLessThanOrEqual(viewport.name === 'mobile' ? 60 : 64)
    if (stepIndex >= 0) {
      await expect(header).toHaveClass(/\bhas-progress\b/)
      await expect(progress).toBeVisible()
      const steps = progress.locator('.progress-steps')
      const current = steps.locator('[aria-current="step"]')
      await expect(steps.locator('li')).toHaveCount(5)
      await expect(steps.locator('li > b')).toHaveText(progressSteps)
      await expect(current).toHaveCount(1)
      await expect(current.locator('b')).toHaveText(progressSteps[stepIndex]!)
      const compact = progress.locator('.compact-progress')
      if (viewport.name === 'desktop') {
        await expect(steps).toBeVisible()
        for (const step of await steps.locator('li').all()) await expect(step).toBeVisible()
        await expect(compact).toBeHidden()
      } else {
        await expect(steps).toBeHidden()
        await expect(compact).toBeVisible()
        await expect(compact).toContainText(progressSteps[stepIndex]!)
        await expect(compact).toContainText(`${stepIndex + 1} / 5`)
      }
    } else {
      await expect(page.getByRole('navigation', { name: '촬영 진행 단계' })).toHaveCount(0)
      await expect(header).not.toHaveClass(/\bhas-progress\b/)
    }
    await expect.poll(() => page.evaluate(() => {
      const issues: string[] = []
      const root = document.documentElement
      if (Math.max(root.scrollWidth, document.body.scrollWidth) > innerWidth + 1) issues.push('document horizontal overflow')
      if (Math.max(root.scrollHeight, document.body.scrollHeight) > innerHeight + 1) issues.push('document vertical overflow')
      for (const element of document.querySelectorAll<HTMLElement>('body *')) {
        const style = getComputedStyle(element)
        const bounds = element.getBoundingClientRect()
        if (!bounds.width || !bounds.height || style.visibility === 'hidden' || style.display === 'none') continue
        if (/(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1) issues.push(`vertical scroller: ${element.className}`)
        if (/(auto|scroll)/.test(style.overflowX) && element.scrollWidth > element.clientWidth + 1) issues.push(`horizontal scroller: ${element.className}`)
      }
      const controls = document.querySelectorAll<HTMLElement>('button, a[href], input')
      for (const element of controls) {
        const bounds = element.getBoundingClientRect()
        if (!bounds.width || !bounds.height || getComputedStyle(element).visibility === 'hidden') continue
        if (bounds.left < -1 || bounds.right > innerWidth + 1 || bounds.top < -1 || bounds.bottom > innerHeight + 1) {
          issues.push(`control outside viewport: ${element.getAttribute('aria-label') || element.textContent?.trim() || element.className}`)
        }
      }
      return issues
    }), { message: `${stage} must fit ${viewport.width}×${viewport.height} without scrolling or clipped controls` }).toEqual([])
    await page.screenshot({ path: `.local/${stage}-${viewport.name}.png`, fullPage: false })
  }
  await page.setViewportSize({ width: viewports[0].width, height: viewports[0].height })
}

test.beforeAll(async () => { await mkdir('.local', { recursive: true }) })

test.beforeEach(async ({ page }) => {
  // Keep browser tests independent of local credentials and live backend services.
  // Tests needing authentication or storage override this route with explicit fixtures.
  await page.route('**/api/**', route => route.fulfill({
    status: new URL(route.request().url()).pathname === '/api/config' ? 200 : 501,
    contentType: 'application/json',
    body: JSON.stringify(new URL(route.request().url()).pathname === '/api/config'
      ? { storageReady: false, authenticated: false, requiresAuth: false, localPreview: true }
      : { error: 'No API fixture is registered for this request.', code: 'MISSING_FIXTURE' }),
  }))
})

test('landing and frame gallery fit desktop, tablet and mobile viewports', async ({ page }) => {
  const browserErrors: string[] = []
  page.on('pageerror', error => browserErrors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('우리의 오늘을,')
  await expect(page.getByRole('img', { name: 'YCC 마스코트', exact: true })).toBeVisible()
  await expect.poll(() => page.locator('img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
  await expectPageToFit(page, 'welcome')
  expect(await page.evaluate(() => Array.from(new Set(Array.from(document.fonts)
    .filter(font => font.status === 'loaded')
    .map(font => font.family.replace(/["']/g, '')))).sort())).toEqual(['Inter Variable', 'Noto Sans KR Variable'])
  await page.getByRole('button', { name: '이용 안내', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '네 컷으로 남기는 오늘' })).toBeVisible()
  await expectPageToFit(page, 'help')
  await page.getByRole('button', { name: '확인했어요', exact: true }).click()
  await page.getByRole('button', { name: '사진 보관 안내', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '사진은 안전하게, 추억은 오래.' })).toBeVisible()
  await expectPageToFit(page, 'privacy')
  await page.getByRole('button', { name: '확인했어요', exact: true }).click()
  await page.getByRole('link', { name: '프레임 둘러보기', exact: true }).click()
  await expect(page).toHaveURL('/frames')
  await expect(page.locator('.frame-card')).toHaveCount(4)
  await expect.poll(() => page.locator('img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
  const colors = page.locator('.color-selector')
  await expect(colors).toBeVisible()
  await expect(colors.getByRole('button')).toHaveCount(5)
  for (const name of ['블랙', '그레이', '화이트', '블루', '핑크']) {
    await expect(colors.getByRole('button', { name: `${name} 선택`, exact: true })).toBeVisible()
  }
  const frameBounds = () => page.locator('.frame-grid, .frame-card, .frame-card-art .frame-preview').evaluateAll(elements => elements.map(element => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return { x, y, width, height }
  }))
  const classicBounds = new Map<string, Awaited<ReturnType<typeof frameBounds>>>()
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    classicBounds.set(viewport.name, await frameBounds())
  }
  await page.setViewportSize(viewports[0])
  for (const [name, stage] of [['레트로 컴퓨터', 'computer'], ['크리스마스', 'christmas'], ['와글와글', 'chaos']]) {
    const card = page.locator('.frame-card').filter({ has: page.getByRole('heading', { name, exact: true }) })
    await card.click()
    await expect(card).toHaveAttribute('aria-pressed', 'true')
    await expect(colors).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^(블랙|그레이|화이트|블루|핑크) 선택$/ })).toHaveCount(0)
    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      expect(await frameBounds(), `${name} keeps the classic frame layout at ${viewport.name}`).toEqual(classicBounds.get(viewport.name))
    }
    await expectPageToFit(page, `frames-${stage}`)
  }
  await page.locator('.frame-card').filter({ has: page.getByRole('heading', { name: '클래식', exact: true }) }).click()
  await expect(colors).toBeVisible()
  await expect(colors.getByRole('button')).toHaveCount(5)
  await colors.getByRole('button', { name: '핑크 선택', exact: true }).click()
  await expect(colors.getByRole('button', { name: '핑크 선택', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(colors.getByRole('button', { name: '블루 선택', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await expect(colors.getByRole('button', { pressed: true })).toHaveCount(1)
  await expectPageToFit(page, 'frames')
  expect(browserErrors).toEqual([])
})

test('fresh camera URLs return to welcome and authenticated devices enter from the frame gallery without a dialog', async ({ page }) => {
  const apiRequests: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(new URL(request.url()).pathname)
  })
  await page.route('**/api/config', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ storageReady: true, authenticated: true, requiresAuth: true }),
  }))
  await page.goto('/camera')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('link', { name: '프레임 둘러보기', exact: true }).click()
  await expect(page).toHaveURL('/frames')
  expect(apiRequests).toEqual([])
  await page.getByRole('button', { name: '이 프레임으로 촬영하기' }).click()
  await expect(page).toHaveURL('/camera')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByLabel('좌우 반전된 실시간 카메라 화면')).toBeVisible()
  expect(apiRequests).toEqual(['/api/config'])
})

test('event access clears a closed code, rejects a wrong code and disables submission while retrying', async ({ page }) => {
  let configRequests = 0
  const passwords: string[] = []
  let releaseAuthentication!: () => void
  const pendingAuthentication = new Promise<void>(resolve => { releaseAuthentication = resolve })
  await page.route('**/api/config', async route => {
    configRequests++
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ storageReady: true, authenticated: false, requiresAuth: true }),
    })
  })
  await page.route('**/api/auth', async route => {
    const { password } = route.request().postDataJSON() as { password: string }
    passwords.push(password)
    if (password !== 'YCC-fixture-code') {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: '행사 입장 코드를 확인해 주세요.', code: 'INVALID_PASSWORD' }) })
      return
    }
    await pendingAuthentication
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ authenticated: true }) })
  })
  await page.goto('/frames')
  await page.getByRole('button', { name: '이 프레임으로 촬영하기' }).click()
  const access = page.getByRole('dialog', { name: '행사 입장 코드' })
  await access.getByLabel('행사 입장 코드', { exact: true }).fill('discard-this-code')
  await access.getByRole('button', { name: '닫기', exact: true }).click()
  await expect(access).toHaveCount(0)
  await expect(page).toHaveURL('/frames')
  expect(passwords).toEqual([])
  await page.getByRole('button', { name: '이 프레임으로 촬영하기' }).click()
  await expect(access.getByLabel('행사 입장 코드', { exact: true })).toHaveValue('')
  await expect(access.getByRole('button', { name: '확인하고 촬영하기' })).toBeDisabled()
  await expect(access.getByRole('checkbox')).toHaveCount(0)
  expect(configRequests).toBe(2)
  await access.getByLabel('행사 입장 코드', { exact: true }).fill('wrong-code')
  await access.getByRole('button', { name: '확인하고 촬영하기' }).click()
  await expect(access.getByRole('alert')).toHaveText('행사 입장 코드를 확인해 주세요.')
  await expect(page).toHaveURL('/frames')
  await access.getByLabel('행사 입장 코드', { exact: true }).fill('YCC-fixture-code')
  const submission = access.getByRole('button', { name: '확인하고 촬영하기' }).click()
  try {
    await expect(access.getByRole('button', { name: '확인하고 있어요' })).toBeDisabled()
  } finally { releaseAuthentication() }
  await submission
  await expect(page).toHaveURL('/camera')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(passwords).toEqual(['wrong-code', 'YCC-fixture-code'])
})

test('real camera capture, four-photo ordering, canvas filters, identical PNG download and kiosk reset', async ({ page }) => {
  const browserErrors: string[] = []
  const apiRequests: string[] = []
  const uploads: string[] = []
  page.on('pageerror', error => browserErrors.push(error.message))
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url())
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/photos') uploads.push(request.url())
  })
  await page.goto('/')
  await page.getByRole('button', { name: /촬영 시작하기/ }).click()
  await expect(page).toHaveURL('/frames')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByText('추억을 남기기 전에', { exact: true })).toHaveCount(0)
  expect(apiRequests).toEqual([])
  await page.getByRole('button', { name: '핑크 선택', exact: true }).click()
  await expect(page.getByRole('button', { name: '핑크 선택', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '블루 선택', exact: true }).click()
  await page.clock.install()
  await page.getByRole('button', { name: '이 프레임으로 촬영하기' }).click()
  await expect(page).toHaveURL('/camera')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(apiRequests.map(url => new URL(url).pathname)).toEqual(['/api/config'])
  const video = page.getByLabel('좌우 반전된 실시간 카메라 화면')
  await expect(video).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2)
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 50))
  await video.evaluate(element => {
    const stream = (element as HTMLVideoElement).srcObject as MediaStream
    ;(window as Window & { observedCameraTracks?: MediaStreamTrack[] }).observedCameraTracks = stream.getTracks()
  })
  expect(BOOTH_CONFIG.captureCount).toBe(6)
  await expect(page.locator('.capture-thumb')).toHaveCount(6)
  await expectPageToFit(page, 'camera')
  await expect(page.locator('.camera-countdown')).toHaveText(String(BOOTH_CONFIG.countdownSeconds))
  await expect(page.getByRole('button', { name: '촬영 시작', exact: true })).toHaveCount(0)
  await page.clock.runFor((BOOTH_CONFIG.countdownSeconds - 1) * 1000)
  await expect(page.locator('.capture-thumb.captured')).toHaveCount(0)
  await page.clock.runFor(1000)
  await expect(page.locator('.capture-thumb.captured')).toHaveCount(1)
  await page.clock.runFor(340)
  await expect(page.locator('.camera-countdown')).toHaveText(String(BOOTH_CONFIG.countdownSeconds))
  await page.keyboard.down('Space')
  await page.clock.runFor(1)
  await expect(page.locator('.capture-thumb.captured')).toHaveCount(2)
  await page.clock.runFor(340)
  await page.keyboard.down('Space')
  await page.clock.runFor(1)
  await expect(page.locator('.capture-thumb.captured')).toHaveCount(2)
  await page.keyboard.up('Space')
  // Execute the real sequential timers for the configured six captures.
  await page.clock.runFor(captureDurationMs)
  await page.clock.resume()
  await expect(page).toHaveURL('/select')
  await expect(page.locator('.photo-choice')).toHaveCount(BOOTH_CONFIG.captureCount)
  expect(await page.evaluate(() => (window as Window & { observedCameraTracks?: MediaStreamTrack[] }).observedCameraTracks?.every(track => track.readyState === 'ended'))).toBe(true)
  const decorate = page.getByRole('button', { name: '네 컷 꾸미기' })
  await expect(decorate).toBeDisabled()
  await expectPageToFit(page, 'selection-empty')
  for (let index = 0; index < 3; index++) await page.locator('.photo-choice').nth(index).click()
  await expect(decorate).toBeDisabled()
  await page.locator('.photo-choice').nth(3).click()
  await expect(decorate).toBeEnabled()
  await expect(page.locator('.photo-choice[aria-pressed="true"]')).toHaveCount(4)
  for (let index = 4; index < BOOTH_CONFIG.captureCount; index++) await expect(page.locator('.photo-choice').nth(index)).toBeDisabled()
  await page.getByRole('button', { name: '사진 2 앞 순서로 이동', exact: true }).click()
  await expect(page.locator('.selected-photo-row').first().locator('img')).toHaveAttribute('alt', '선택한 사진 2')
  await expect(page.locator('.selected-photo-row').nth(1).locator('img')).toHaveAttribute('alt', '선택한 사진 1')
  await expectPageToFit(page, 'selection')
  await decorate.click()
  await expect(page).toHaveURL('/preview')
  const preview = page.getByRole('img', { name: '최종 인생네컷 미리보기' })
  await expect(preview).toBeVisible()
  await expect.poll(() => preview.evaluate(image => [(image as HTMLImageElement).naturalWidth, (image as HTMLImageElement).naturalHeight])).toEqual([1200, 1800])
  const classicColors = page.getByRole('group', { name: '클래식 컬러', exact: true })
  const themeFrames = page.getByRole('group', { name: '테마 프레임', exact: true })
  const finish = page.getByRole('button', { name: '이대로 완성하기' })
  await expect(page.getByRole('heading', { name: '클래식 프레임', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: '테마 프레임', exact: true })).toBeVisible()
  await expect(classicColors.getByRole('button')).toHaveCount(5)
  await expect(themeFrames.getByRole('button')).toHaveCount(3)
  await expect(classicColors.getByRole('button', { name: '블루', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(themeFrames.getByRole('button', { pressed: true })).toHaveCount(0)
  await expect(finish).toBeEnabled()
  let previousImage = await preview.getAttribute('src')
  await themeFrames.getByRole('button', { name: '레트로 컴퓨터', exact: true }).click()
  await expect(themeFrames.getByRole('button', { name: '레트로 컴퓨터', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(classicColors.getByRole('button', { pressed: true })).toHaveCount(0)
  await expect(themeFrames.getByRole('button', { pressed: true })).toHaveCount(1)
  await expect(finish).toBeEnabled()
  await expect(preview).not.toHaveAttribute('src', previousImage!)
  await expectPageToFit(page, 'preview-theme')
  previousImage = await preview.getAttribute('src')
  await classicColors.getByRole('button', { name: '핑크', exact: true }).click()
  await expect(classicColors.getByRole('button', { name: '핑크', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(classicColors.getByRole('button', { pressed: true })).toHaveCount(1)
  await expect(themeFrames.getByRole('button', { pressed: true })).toHaveCount(0)
  await expect(finish).toBeEnabled()
  await expect(preview).not.toHaveAttribute('src', previousImage!)
  previousImage = await preview.getAttribute('src')
  await classicColors.getByRole('button', { name: '블루', exact: true }).click()
  await expect(classicColors.getByRole('button', { name: '블루', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(classicColors.getByRole('button', { name: '핑크', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await expect(classicColors.getByRole('button', { pressed: true })).toHaveCount(1)
  await expect(themeFrames.getByRole('button', { pressed: true })).toHaveCount(0)
  await expect(finish).toBeEnabled()
  await expect(preview).not.toHaveAttribute('src', previousImage!)
  await page.getByRole('button', { name: /흑백/ }).click()
  await expect(page.getByRole('button', { name: /흑백/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '이대로 완성하기' })).toBeEnabled()
  await expect(preview).toBeVisible()
  const finalImage = await preview.evaluate(async image => {
    const url = (image as HTMLImageElement).src
    const bytes = await (await fetch(url)).arrayBuffer()
    const hash = await crypto.subtle.digest('SHA-256', bytes)
    return { url, hash: Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('') }
  })
  await expectPageToFit(page, 'preview')
  await page.getByRole('button', { name: '이대로 완성하기' }).click()
  await expect(page).toHaveURL('/complete')
  await expect(page.getByRole('heading', { name: '네 컷이 예쁘게 완성됐어요' })).toBeVisible()
  await expect(page.getByRole('img', { name: '휴대폰 다운로드용 QR코드' })).toHaveCount(0)
  expect(uploads).toEqual([])
  await expectPageToFit(page, 'complete')
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '고화질 사진 PC에 저장' }).click()
  const downloaded = await downloading
  expect(downloaded.suggestedFilename()).toBe('YCC-photo-4x6.png')
  const file = await readFile((await downloaded.path())!)
  expect(createHash('sha256').update(file).digest('hex')).toBe(finalImage.hash)
  const metadata = await sharp(file).metadata()
  expect({ width: metadata.width, height: metadata.height, density: metadata.density, format: metadata.format }).toEqual({ width: 1200, height: 1800, density: 300, format: 'png' })
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  for (const [x, y] of [[320, 485], [876, 485], [320, 1185], [876, 1185]]) {
    const index = (y! * info.width + x!) * 4
    expect(data[index]).toBe(data[index + 1])
    expect(data[index + 1]).toBe(data[index + 2])
    expect(data[index + 3]).toBe(255)
  }
  expect([...data.subarray((10 * info.width + 10) * 4, (10 * info.width + 10) * 4 + 4)]).toEqual([25, 71, 207, 255])
  await page.getByRole('button', { name: '완료하고 처음으로' }).click()
  await expect(page).toHaveURL('/')
  expect(await page.evaluate(async url => { try { return (await fetch(url)).ok } catch { return false } }, finalImage.url)).toBe(false)
  await page.goBack()
  await expect(page).toHaveURL('/')
  expect(browserErrors).toEqual([])
})

test('expired mobile download links remain public and show the expiry message', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let authRequests = 0
  page.on('request', request => { if (new URL(request.url()).pathname === '/api/auth') authRequests++ })
  await page.route('**/api/photos?token=*', route => route.fulfill({
    status: 410,
    contentType: 'application/json',
    body: JSON.stringify({ error: '사진 보관 기간이 만료되었습니다.', code: 'EXPIRED' }),
  }))
  await page.goto(`/download/${'a'.repeat(64)}`)
  await expect(page.getByRole('heading', { name: '사진 보관 기간이 만료되었어요' })).toBeVisible()
  await expect(page.getByText('사진은 개인정보 보호를 위해 24시간 후 자동 삭제됩니다.')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(authRequests).toBe(0)
  await expectPageToFit(page, 'download-expired')
})

test('API fixture: event authentication, upload retry, QR link and public mobile PNG download', async ({ page }) => {
  // This fixture exercises the browser's API contract; it does not claim a live Supabase upload.
  const token = 'k'.repeat(43)
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  let authRequests = 0
  let authenticated = false
  let configRequests = 0
  let publicReads = 0
  const uploads: { id: string; bytes: Buffer }[] = []
  let storedImage: Buffer | null = null
  await page.route('**/api/config', async route => {
    configRequests++
    await route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ storageReady: true, authenticated, requiresAuth: true }),
    })
  })
  await page.route('**/api/auth', async route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ password: 'YCC-fixture-code' })
    authRequests++
    authenticated = true
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ authenticated: true }) })
  })
  await page.route(/\/api\/photos(?:\?|$)/, async route => {
    const request = route.request()
    if (request.method() === 'POST') {
      expect(request.headers()['content-type']).toBe('image/png')
      const id = request.headers()['x-idempotency-key']!
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
      const bytes = request.postDataBuffer()!
      expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
      uploads.push({ id, bytes })
      storedImage = bytes
      if (uploads.length === 1) {
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: '저장 서버에 잠시 연결하지 못했어요.', code: 'STORAGE_UNAVAILABLE' }) })
      } else {
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ token, expiresAt }) })
      }
    } else {
      expect(request.method()).toBe('GET')
      expect(new URL(request.url()).searchParams.get('token')).toBe(token)
      publicReads++
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ imageUrl: new URL('/fixture-photo.png', request.url()).href, expiresAt }) })
    }
  })
  await page.route('**/fixture-photo.png', async route => {
    expect(storedImage).not.toBeNull()
    await route.fulfill({ status: 200, contentType: 'image/png', body: storedImage! })
  })
  await page.goto('/')
  await page.getByRole('button', { name: /촬영 시작하기/ }).click()
  await expect(page).toHaveURL('/frames')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByText('추억을 남기기 전에', { exact: true })).toHaveCount(0)
  expect(authRequests).toBe(0)
  expect(configRequests).toBe(0)
  await page.getByRole('button', { name: '이 프레임으로 촬영하기' }).click()
  const access = page.getByRole('dialog', { name: '행사 입장 코드' })
  await expect(access).toBeVisible()
  await expect(access.getByRole('checkbox')).toHaveCount(0)
  const confirm = access.getByRole('button', { name: '확인하고 촬영하기' })
  await expect(confirm).toBeDisabled()
  await expect(access.getByLabel('행사 입장 코드', { exact: true })).toHaveAttribute('type', 'password')
  await access.getByLabel('행사 입장 코드', { exact: true }).fill('YCC-fixture-code')
  await expect(confirm).toBeEnabled()
  await expectPageToFit(page, 'event-access')
  await page.clock.install()
  await confirm.click()
  await expect(page).toHaveURL('/camera')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(authRequests).toBe(1)
  const video = page.getByLabel('좌우 반전된 실시간 카메라 화면')
  await expect(video).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2)
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 50))
  await expect(page.locator('.camera-countdown')).toHaveText(String(BOOTH_CONFIG.countdownSeconds))
  await page.clock.runFor(captureDurationMs)
  await page.clock.resume()
  await expect(page).toHaveURL('/select')
  await expect(page.locator('.photo-choice')).toHaveCount(BOOTH_CONFIG.captureCount)
  for (let index = 0; index < 4; index++) await page.locator('.photo-choice').nth(index).click()
  await page.getByRole('button', { name: '네 컷 꾸미기' }).click()
  await expect(page.getByRole('button', { name: '이대로 완성하기' })).toBeEnabled()
  expect(uploads).toHaveLength(0)
  await page.getByRole('button', { name: '이대로 완성하기' }).click()
  await expect(page.getByRole('alert')).toHaveText('저장 서버에 잠시 연결하지 못했어요.')
  expect(uploads).toHaveLength(1)
  await expectPageToFit(page, 'complete-retry')
  await page.getByRole('button', { name: '업로드 다시 시도' }).click()
  const qr = page.getByRole('img', { name: '휴대폰 다운로드용 QR코드' })
  await expect(qr).toBeVisible()
  expect(uploads).toHaveLength(2)
  expect(uploads[1]!.id).toBe(uploads[0]!.id)
  expect(uploads[1]!.bytes.equals(uploads[0]!.bytes)).toBe(true)
  const qrLink = page.getByRole('link', { name: '사진 다운로드 페이지 열기' })
  await expect(qrLink).toHaveAttribute('href', `http://127.0.0.1:5173/download/${token}`)
  await expect(qr).toHaveAttribute('src', /^data:image\/png;base64,/)
  await expect.poll(() => qr.evaluate(element => [(element as HTMLImageElement).naturalWidth, (element as HTMLImageElement).naturalHeight])).toEqual([288, 288])
  await expectPageToFit(page, 'complete-qr-fixture')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/download/${token}`)
  await expect(page.getByRole('heading', { name: '우리의 오늘을, 간직해요.' })).toBeVisible()
  const mobilePhoto = page.getByRole('img', { name: '다운로드할 YCC 인생네컷 사진' })
  await expect(mobilePhoto).toBeVisible()
  await expect.poll(() => mobilePhoto.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBe(1200)
  await expect(page.getByText('iPhone에서는 공유 메뉴의 ‘이미지 저장’을 선택해 주세요.')).toBeVisible()
  await expectPageToFit(page, 'download-fixture')
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '고화질 사진 저장하기' }).click()
  const downloaded = await downloading
  const saved = await readFile((await downloaded.path())!)
  expect(saved.equals(storedImage!)).toBe(true)
  expect(publicReads).toBe(2)
  expect(authRequests).toBe(1)
  await expect(page.getByRole('status')).toHaveText('사진을 저장한 후 갤러리나 다운로드 폴더를 확인해 주세요.')
  await expectPageToFit(page, 'download-saved')
})
