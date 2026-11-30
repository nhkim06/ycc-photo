import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import sharp from 'sharp'

test.beforeAll(async () => { await mkdir('.local', { recursive: true }) })

test('landing and frame gallery render without overflow at desktop and mobile sizes', async ({ page }) => {
  const browserErrors: string[] = []
  page.on('pageerror', error => browserErrors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('우리의 오늘을,')
  await expect(page.getByRole('img', { name: '귀여운 YCC 마스코트' })).toBeVisible()
  await expect.poll(() => page.locator('img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
  await page.screenshot({ path: '.local/welcome-desktop.png', fullPage: true })
  await page.getByRole('link', { name: '프레임 둘러보기', exact: true }).click()
  await expect(page).toHaveURL('/frames')
  await expect(page.locator('.frame-card')).toHaveCount(4)
  await expect.poll(() => page.locator('img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
  for (const name of ['블랙', '그레이', '화이트', '블루', '핑크']) {
    await expect(page.getByRole('button', { name: `${name} 선택`, exact: true })).toBeVisible()
  }
  await page.screenshot({ path: '.local/frames-desktop.png', fullPage: true })

  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: '.local/frames-mobile.png', fullPage: true })
  await page.goto('/')
  await expect(page.getByRole('button', { name: /촬영 시작하기/ })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: '.local/welcome-mobile.png', fullPage: true })
  expect(browserErrors).toEqual([])
})

test('real camera capture, four-photo ordering, canvas filters, identical PNG download and kiosk reset', async ({ page }) => {
  const browserErrors: string[] = []
  const uploads: string[] = []
  page.on('pageerror', error => browserErrors.push(error.message))
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/photos') uploads.push(request.url())
  })
  await page.goto('/')
  await page.getByRole('button', { name: /촬영 시작하기/ }).click()
  const dialog = page.getByRole('dialog', { name: '추억을 남기기 전에' })
  await expect(dialog).toBeVisible()
  const consentButton = dialog.getByRole('button', { name: '동의하고 시작하기' })
  await expect(consentButton).toBeDisabled()
  await dialog.getByRole('checkbox').check()
  await expect(consentButton).toBeEnabled()
  await consentButton.click()
  await expect(page).toHaveURL('/frames')
  await page.getByRole('button', { name: '핑크 선택', exact: true }).click()
  await expect(page.getByRole('button', { name: '핑크 선택', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '블루 선택', exact: true }).click()
  await page.getByRole('button', { name: '이 프레임으로 촬영하기' }).click()
  await expect(page).toHaveURL('/camera')
  const video = page.getByLabel('좌우 반전된 실시간 카메라 화면')
  await expect(video).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2)
  await video.evaluate(element => {
    const stream = (element as HTMLVideoElement).srcObject as MediaStream
    ;(window as Window & { observedCameraTracks?: MediaStreamTrack[] }).observedCameraTracks = stream.getTracks()
  })
  await page.clock.install()
  await page.getByRole('button', { name: '촬영 시작', exact: true }).click()
  await expect(page.locator('.camera-countdown')).toHaveText('5')
  await page.screenshot({ path: '.local/camera-desktop.png', fullPage: true })
  // Execute the real sequential timers, including all eight 5-second countdowns.
  await page.clock.runFor(44_000)
  await page.clock.resume()
  await expect(page).toHaveURL('/select')
  await expect(page.locator('.photo-choice')).toHaveCount(8)
  expect(await page.evaluate(() => (window as Window & { observedCameraTracks?: MediaStreamTrack[] }).observedCameraTracks?.every(track => track.readyState === 'ended'))).toBe(true)
  const decorate = page.getByRole('button', { name: '네 컷 꾸미기' })
  await expect(decorate).toBeDisabled()
  for (let index = 0; index < 4; index++) await page.locator('.photo-choice').nth(index).click()
  await expect(decorate).toBeEnabled()
  await expect(page.locator('.photo-choice').nth(4)).toBeDisabled()
  await page.getByRole('button', { name: '사진 2 앞 순서로 이동', exact: true }).click()
  await expect(page.locator('.selected-photo-row').first().locator('img')).toHaveAttribute('alt', '선택한 사진 2')
  await expect(page.locator('.selected-photo-row').nth(1).locator('img')).toHaveAttribute('alt', '선택한 사진 1')
  await page.screenshot({ path: '.local/selection-desktop.png', fullPage: true })
  await decorate.click()
  await expect(page).toHaveURL('/preview')
  const preview = page.getByRole('img', { name: '최종 인생네컷 미리보기' })
  await expect(preview).toBeVisible()
  await expect.poll(() => preview.evaluate(image => [(image as HTMLImageElement).naturalWidth, (image as HTMLImageElement).naturalHeight])).toEqual([1200, 1800])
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
  await page.screenshot({ path: '.local/preview-desktop.png', fullPage: true })
  await page.getByRole('button', { name: '이대로 완성하기' }).click()
  await expect(page).toHaveURL('/complete')
  await expect(page.getByRole('heading', { name: '네 컷이 예쁘게 완성됐어요' })).toBeVisible()
  await expect(page.getByRole('img', { name: '휴대폰 다운로드용 QR코드' })).toHaveCount(0)
  expect(uploads).toEqual([])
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
  await page.screenshot({ path: '.local/complete-desktop.png', fullPage: true })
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
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: '.local/download-expired-mobile.png', fullPage: true })
})

test('API fixture: event authentication, upload retry, QR link and public mobile PNG download', async ({ page }) => {
  // This fixture exercises the browser's API contract; it does not claim a live Supabase upload.
  const token = 'k'.repeat(43)
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  let authRequests = 0
  let publicReads = 0
  const uploads: { id: string; bytes: Buffer }[] = []
  let storedImage: Buffer | null = null
  await page.route('**/api/config', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ storageReady: true, authenticated: false, requiresAuth: true }),
  }))
  await page.route('**/api/auth', async route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ password: 'YCC-fixture-code' })
    authRequests++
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
  const consent = page.getByRole('dialog', { name: '추억을 남기기 전에' })
  await consent.getByLabel('행사 입장 코드').fill('YCC-fixture-code')
  await consent.getByRole('checkbox').check()
  await consent.getByRole('button', { name: '동의하고 시작하기' }).click()
  await expect(page).toHaveURL('/frames')
  expect(authRequests).toBe(1)
  await page.getByRole('button', { name: '이 프레임으로 촬영하기' }).click()
  const video = page.getByLabel('좌우 반전된 실시간 카메라 화면')
  await expect(video).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2)
  await page.clock.install()
  await page.getByRole('button', { name: '촬영 시작', exact: true }).click()
  await page.clock.runFor(44_000)
  await page.clock.resume()
  await expect(page).toHaveURL('/select')
  for (let index = 0; index < 4; index++) await page.locator('.photo-choice').nth(index).click()
  await page.getByRole('button', { name: '네 컷 꾸미기' }).click()
  await expect(page.getByRole('button', { name: '이대로 완성하기' })).toBeEnabled()
  expect(uploads).toHaveLength(0)
  await page.getByRole('button', { name: '이대로 완성하기' }).click()
  await expect(page.getByRole('alert')).toHaveText('저장 서버에 잠시 연결하지 못했어요.')
  expect(uploads).toHaveLength(1)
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
  await page.screenshot({ path: '.local/complete-qr-fixture-desktop.png', fullPage: true })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/download/${token}`)
  await expect(page.getByRole('heading', { name: '우리의 오늘을, 간직해요.' })).toBeVisible()
  const mobilePhoto = page.getByRole('img', { name: '다운로드할 YCC 인생네컷 사진' })
  await expect(mobilePhoto).toBeVisible()
  await expect.poll(() => mobilePhoto.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBe(1200)
  await expect(page.getByText('iPhone에서는 공유 메뉴의 ‘이미지 저장’을 선택해 주세요.')).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await page.screenshot({ path: '.local/download-fixture-mobile.png', fullPage: true })
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '고화질 사진 저장하기' }).click()
  const downloaded = await downloading
  const saved = await readFile((await downloaded.path())!)
  expect(saved.equals(storedImage!)).toBe(true)
  expect(publicReads).toBe(2)
  expect(authRequests).toBe(1)
  await expect(page.getByRole('status')).toHaveText('사진을 저장한 후 갤러리나 다운로드 폴더를 확인해 주세요.')
})
