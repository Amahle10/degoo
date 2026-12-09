import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { account, fixture, visitor } from './fixture.js'

const web = 'http://127.0.0.1:45173'
const f = await fixture({ web })
const vite = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '45173', '--strictPort'],
  { stdio: 'inherit', env: { ...process.env, DEGOO_API_PROXY: f.url } }
)
let browser
try {
  for (let attempt = 0; ; attempt++) {
    try {
      if ((await fetch(web)).ok) break
    } catch {}
    if (attempt >= 70) throw Error('Vite did not start.')
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const fits = async () =>
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 820, height: 950 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto(web)
    await page.getByRole('heading', { name: 'Your food, one link away.' }).waitFor()
    assert.ok(await page.locator('.ld-photo').evaluate((img) => img.complete && img.naturalWidth > 0))
    await fits()
    if (process.env.SCREENSHOT_DIR) {
      await mkdir(process.env.SCREENSHOT_DIR, { recursive: true })
      await page.screenshot({
        path: process.env.SCREENSHOT_DIR + '/landing-' + viewport.width + '.png',
        fullPage: true,
      })
    }
  }
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('link', { name: 'Demo store', exact: true }).click()
  await page.getByRole('heading', { name: 'The Kota Spot' }).waitFor()
  assert.equal(await page.getByRole('link', { name: 'Back to Degoo' }).getAttribute('href'), '/')
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 950 })
    await fits()
  }
  await page.getByRole('textbox', { name: 'Search the menu' }).fill('Original')
  await page.getByRole('button', { name: 'Customise' }).click()
  await page.getByRole('checkbox', { name: 'Cheese', exact: true }).check()
  await page.getByRole('checkbox', { name: /Fried egg/ }).check()
  await page.getByRole('textbox', { name: 'Special instructions' }).fill('Sauce on the side')
  await page.getByRole('button', { name: /Add to basket/ }).click()
  await page.getByRole('button', { name: 'Basket (1)' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Browser customer')
  await page.getByRole('textbox', { name: 'Phone number' }).fill('0821234567')
  await page.getByRole('button', { name: 'Review and pay' }).click()
  await page.getByRole('button', { name: 'Continue to PayFast sandbox' }).waitFor()
  const ref = (
    await page
      .getByRole('dialog')
      .getByText(/Order DG-/)
      .textContent()
  ).match(/DG-[A-F0-9]+/)[0]
  const tracking = await page.getByRole('link', { name: 'Open order tracking' }).getAttribute('href')
  const processPayment = 'https://sandbox.payfast.co.za/eng/process'
  await page.route(processPayment, (route) => route.fulfill({ body: 'PayFast test double' }))
  const submitted = page.waitForRequest(processPayment)
  await page.getByRole('button', { name: 'Continue to PayFast sandbox' }).click()
  const paymentRequest = await submitted
  assert.equal(paymentRequest.method(), 'POST')
  const posted = new URLSearchParams(paymentRequest.postData())
  assert.equal(posted.get('m_payment_id'), ref)
  assert.equal(posted.get('amount'), '63.00')
  await page.goto(web + tracking)
  await page.getByText('Awaiting verified PayFast sandbox payment').waitFor()
  assert.equal((await f.itn(ref, 6300)).status, 200)
  await page.getByRole('heading', { name: 'Awaiting acceptance' }).waitFor()
  const admin = await browser.newPage({ viewport: { width: 390, height: 844 } })
  admin.setDefaultTimeout(12000)
  admin.on('pageerror', (error) => errors.push(error.message))
  await admin.goto(web + '/login')
  await admin.getByRole('textbox', { name: 'Email' }).fill(account.email)
  await admin.getByLabel('Password', { exact: true }).fill(account.password)
  await admin.getByRole('button', { name: 'Log in' }).click()
  await admin.getByRole('heading', { name: 'Overview' }).waitFor()
  const download = admin.waitForEvent('download')
  await admin.getByRole('button', { name: 'Download QR code' }).click()
  assert.equal((await download).suggestedFilename(), 'the-kota-spot-qr.png')
  await admin.getByRole('link', { name: 'Open order board' }).click()
  const card = admin.locator('article').filter({ hasText: ref })
  await card.getByLabel('Estimated preparation (minutes)').fill('24')
  await card.getByRole('button', { name: 'Accept order' }).click()
  await page.getByText('Estimated preparation time · 24 minutes').waitFor()
  for (const label of ['Preparing', 'Ready for collection', 'Collected', 'Completed'])
    await card.getByRole('button', { name: label, exact: true }).click()
  await page.getByRole('heading', { name: 'How was your order?' }).waitFor()
  for (const name of ['Food quality', 'Service', 'Preparation time', 'Order accuracy', 'Overall satisfaction'])
    await page.getByLabel(name, { exact: true }).selectOption('5')
  await page.getByRole('button', { name: 'Submit feedback' }).click()
  await page.getByText('Thank you for sharing your feedback.').waitFor()
  assert.ok(page.url().endsWith(tracking))
  await page.getByRole('link', { name: 'Back to The Kota Spot' }).click()
  await page.getByRole('heading', { name: 'The Kota Spot' }).waitFor()

  const quote = await f.call('/stores/the-kota-spot/quotes', {
    method: 'POST',
    data: {
      customer: visitor,
      specifications: 'Test cake',
      flavour: '',
      size: '',
      images: [],
      dietary: '',
      inscription: '',
      budget: 5000,
      date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      fulfilment: 'collection',
      details: '',
    },
  })
  assert.equal(quote.status, 201)
  await page.goto(web + '/quote/' + quote.body.token)
  await page.getByRole('link', { name: 'Back to The Kota Spot' }).click()
  await page.getByRole('heading', { name: 'The Kota Spot' }).waitFor()
  await page.goto(web + '/track/invalid')
  await page.getByRole('alert').waitFor()
  await page.getByRole('link', { name: 'Back to Degoo' }).click()
  await page.getByRole('heading', { name: 'Your food, one link away.' }).waitFor()
  for (const width of [390, 820, 1440]) {
    await admin.setViewportSize({ width, height: 950 })
    await admin.goto(web + '/dashboard/settings')
    await admin.getByRole('heading', { name: 'Business settings' }).waitFor()
    assert.ok(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (process.env.SCREENSHOT_DIR)
      await admin.screenshot({ path: process.env.SCREENSHOT_DIR + '/settings-' + width + '.png' })
  }
  await admin.getByRole('link', { name: 'View storefront' }).click()
  await admin.getByRole('link', { name: 'Back to dashboard' }).click()
  await admin.getByRole('heading', { name: 'Business settings' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Responsive landing and dashboard checks plus full customer ordering and feedback flow passed.')
} finally {
  if (browser) await browser.close()
  vite.kill()
  await f.close()
}
