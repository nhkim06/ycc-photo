import { test, expect } from '@playwright/test'
import { BOOTH_CONFIG } from '../../src/configs/booth'

test('an open booth finishes capture and saving even when deployment assets become unavailable', async ({ page }) => {
  const errors: string[] = []
  const initialAssets: { status: number; type: string; resource: string }[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => {
    const resource = response.request().resourceType()
    if (['script', 'stylesheet'].includes(resource) && new URL(response.url()).pathname.startsWith('/assets/')) {
      initialAssets.push({ status: response.status(), type: response.headers()['content-type'] || '', resource })
    }
  })
  await page.route('**/api/**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ storageReady: false, requiresAuth: false, authenticated: false, localPreview: true }),
  }))
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  expect(initialAssets.some(asset => asset.resource === 'script')).toBe(true)
  expect(initialAssets.some(asset => asset.resource === 'stylesheet')).toBe(true)
  for (const asset of initialAssets) {
    expect(asset.status).toBe(200)
    expect(asset.type).toMatch(asset.resource === 'script' ? /javascript/ : /text\/css/)
  }
  await page.getByRole('button', { name: '촬영 시작하기' }).click()
  await page.clock.install()
  await page.getByRole('button', { name: '이 프레임으로 촬영하기' }).click()
  const video = page.getByLabel('좌우 반전된 실시간 카메라 화면')
  await expect(video).toBeVisible()
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2)
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 50))

  // A new deployment can remove the old hashed assets while this tab stays open.
  // No route transition may request JavaScript or CSS after the booth has loaded.
  const lateAssets: string[] = []
  await page.route('**/*', async route => {
    if (['script', 'stylesheet'].includes(route.request().resourceType())) {
      lateAssets.push(new URL(route.request().url()).pathname)
      await route.fulfill({ status: 404, contentType: 'text/plain', body: 'NOT_FOUND' })
    } else await route.fallback()
  })
  await expect(page.locator('.camera-countdown')).toHaveText(String(BOOTH_CONFIG.countdownSeconds))
  await page.clock.runFor(BOOTH_CONFIG.captureCount * (BOOTH_CONFIG.countdownSeconds * 1000 + 340) + 100)
  await page.clock.resume()
  await expect(page).toHaveURL('/select')
  await expect(page.locator('.photo-choice')).toHaveCount(BOOTH_CONFIG.captureCount)
  for (let index = 0; index < 4; index++) await page.locator('.photo-choice').nth(index).click()
  await page.getByRole('button', { name: '네 컷 꾸미기' }).click()
  await expect(page).toHaveURL('/preview')
  await expect(page.getByRole('img', { name: '최종 인생네컷 미리보기' })).toBeVisible()
  await expect(page.getByRole('button', { name: '이대로 완성하기' })).toBeEnabled()
  await page.getByRole('button', { name: '이대로 완성하기' }).click()
  await expect(page).toHaveURL('/complete')
  await expect(page.getByRole('heading', { name: '네 컷이 예쁘게 완성됐어요' })).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '고화질 사진 PC에 저장' }).click()
  expect((await download).suggestedFilename()).toBe('YCC-photo-4x6.png')
  expect(lateAssets).toEqual([])
  expect(errors).toEqual([])
})
