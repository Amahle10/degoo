import { test } from 'node:test'
import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { once } from 'node:events'
import { account, fixture, visitor } from './fixture.js'

test(
  'PayFast verification, order lifecycle, tenant isolation and private feedback',
  { timeout: 180000 },
  async (t) => {
    const f = await fixture()
    t.after(f.close)
    const login = await f.call('/auth/login', { method: 'POST', data: account })
    assert.equal(login.status, 200)
    const session = login.body.session
    const other = await f.call('/auth/register', {
      method: 'POST',
      data: { ...account, email: 'other@example.test', name: 'Other Kitchen', category: 'Takeaway' },
    })
    assert.equal(other.status, 201)
    const publicMenu = await f.call('/stores/the-kota-spot')
    assert.ok(publicMenu.body.paymentReady)
    assert.equal(publicMenu.body.store.email, undefined)
    const product = publicMenu.body.products[0]
    const ordered = {
      customer: visitor,
      fulfilment: 'delivery',
      area: 'Soweto',
      address: '12 Main Road',
      items: [
        {
          product: product._id,
          quantity: 2,
          portion: 'Large',
          removals: ['Cheese'],
          extras: ['Fried egg'],
          instructions: 'Sauce on the side',
          price: 1,
        },
      ],
    }
    assert.equal(
      (
        await f.call('/stores/the-kota-spot/checkout', {
          method: 'POST',
          data: { ...ordered, area: 'Outside' },
        })
      ).status,
      400
    )
    assert.equal(
      (
        await f.call('/stores/the-kota-spot/checkout', {
          method: 'POST',
          data: { ...ordered, items: [{ ...ordered.items[0], extras: ['Fried egg', 'Fried egg'] }] },
        })
      ).status,
      400
    )
    const checkout = await f.call('/stores/the-kota-spot/checkout', { method: 'POST', data: ordered })
    assert.equal(checkout.status, 201)
    const { ref, tracking, form } = checkout.body
    const total = 18100
    assert.equal(form.fields.amount, '181.00')
    assert.equal(form.action, 'https://sandbox.payfast.co.za/eng/process')
    assert.equal((await f.call('/track/' + ref)).status, 404)
    const track = () => f.call('/track/' + tracking)
    assert.equal((await track()).body.payment, 'pending')
    assert.equal((await f.itn(ref, total, {}, false)).status, 400)
    assert.equal((await f.itn(ref, total + 1)).status, 400)
    f.verification.source = false
    assert.equal((await f.itn(ref, total)).status, 400)
    f.verification.source = true
    f.verification.payment = false
    assert.equal((await f.itn(ref, total)).status, 400)
    f.verification.payment = true
    const socket = io(f.url, { auth: { tracking }, transports: ['websocket'] })
    t.after(() => socket.close())
    await once(socket, 'connect')
    const live = once(socket, 'order', { signal: AbortSignal.timeout(5000) })
    assert.equal((await f.itn(ref, total)).status, 200)
    await live
    assert.equal((await f.itn(ref, total)).status, 200)
    const order = (await track()).body
    assert.equal(order.status, 'awaiting')
    assert.equal(order.history.length, 2)
    const manage = () => f.call('/manage', { session })
    const row = (await manage()).body.orders[0]
    assert.equal(row.items[0].unit, 7800)
    assert.ok(decodeURIComponent(row.whatsappBusiness).includes('Sauce on the side'))
    assert.ok(decodeURIComponent(row.whatsappBusiness).includes('Remove Cheese'))
    assert.equal((await f.call('/manage')).status, 401)
    assert.equal((await f.call('/manage', { session: other.body.session })).body.orders.length, 0)
    const update = (status, eta, owner = session) =>
      f.call('/manage/orders/' + row._id, { method: 'PATCH', session: owner, data: { status, eta } })
    assert.equal((await update('accepted', 20, other.body.session)).status, 404)
    assert.equal((await update('accepted')).status, 400)
    assert.equal((await update('accepted', 20)).status, 200)
    const assignment = await f.call('/manage/deliveries/' + row._id, {
      method: 'PATCH',
      session,
      data: { courier: 'Test courier', transport: 'bicycle' },
    })
    assert.equal(assignment.status, 200)
    assert.equal((await manage()).body.orders[0].deliveryAssignment.transport, 'bicycle')
    assert.equal((await track()).body.eta, 20)
    assert.ok(decodeURIComponent((await manage()).body.orders[0].whatsappCustomer.accepted).includes(tracking))
    assert.equal((await update('ready')).status, 409)
    for (const state of ['preparing', 'dispatched', 'delivered', 'completed'])
      assert.equal((await update(state)).status, 200, state)
    const ratings = { food: 5, service: 4, time: 5, accuracy: 5, overall: 5 }
    const feedback = () => f.call('/track/' + tracking + '/feedback', { method: 'POST', data: ratings })
    assert.equal((await feedback()).status, 200)
    assert.equal((await feedback()).status, 409)
    const dashboard = (await manage()).body
    assert.equal(dashboard.stats.revenue, total)
    assert.equal(dashboard.stats.completed, 1)
    assert.equal(dashboard.stats.satisfaction, 5)
    assert.equal(dashboard.store.payfast, undefined)
    assert.equal(dashboard.orders[0].provider, undefined)
  }
)

test('Private quote acceptance, deposits and outstanding balances', { timeout: 180000 }, async (t) => {
  const f = await fixture()
  t.after(f.close)
  const session = (await f.call('/auth/login', { method: 'POST', data: account })).body.session
  const day = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  const submitted = await f.call('/stores/the-kota-spot/quotes', {
    method: 'POST',
    data: {
      customer: visitor,
      specifications: 'Two-layer birthday cake',
      flavour: 'Chocolate',
      size: '20 cm',
      images: [],
      dietary: 'No nuts',
      inscription: 'Happy birthday',
      budget: 65000,
      date: day,
      fulfilment: 'collection',
      details: 'Afternoon',
    },
  })
  assert.equal(submitted.status, 201, JSON.stringify(submitted.body))
  const path = '/quote/' + submitted.body.token
  const quote = (await f.call('/manage', { session })).body.quotes[0]
  assert.equal(
    (
      await f.call('/manage/quotes/' + quote._id, {
        session,
        method: 'PUT',
        data: { total: 60000, deposit: 20000, notes: 'Includes inscription' },
      })
    ).status,
    200
  )
  const view = () => f.call(path)
  const offered = (await view()).body
  assert.equal(offered.customer, undefined)
  assert.equal((await f.call(path + '/accept', { method: 'POST', data: { revision: 'old' } })).status, 409)
  assert.equal(
    (await f.call(path + '/accept', { method: 'POST', data: { revision: offered.offer.revision } })).status,
    200
  )
  const pay = () => f.call(path + '/pay', { method: 'POST', data: {} })
  const first = (await pay()).body.form
  assert.equal((await pay()).body.form.fields.m_payment_id, first.fields.m_payment_id)
  assert.equal(first.fields.amount, '200.00')
  assert.equal((await f.itn(first.fields.m_payment_id, 20000)).status, 200)
  assert.equal((await view()).body.paid, 20000)
  const balance = (await pay()).body.form
  assert.equal(balance.fields.amount, '400.00')
  assert.equal((await f.itn(balance.fields.m_payment_id, 40000)).status, 200)
  assert.equal((await view()).body.paid, 60000)
  assert.equal((await pay()).status, 409)
})

test('Onboarding, validated uploads, menu availability and scheduling', { timeout: 180000 }, async (t) => {
  const f = await fixture()
  t.after(f.close)
  const created = await f.call('/auth/register', {
    method: 'POST',
    data: { ...account, email: 'bakery@example.test', name: 'Neighbourhood Bakery', category: 'Bakery' },
  })
  assert.equal(created.status, 201)
  const { session } = created.body
  const manage = (path, method, data) => f.call('/manage' + path, { session, method, data })
  const { store } = (await manage('', 'GET')).body
  assert.equal(store.slug, 'neighbourhood-bakery')
  assert.equal((await manage('/categories', 'PUT', { categories: ['Breads'] })).status, 200)
  const { merchant } = await import('./fixture.js')
  assert.equal((await manage('/payment', 'PUT', merchant)).status, 200)
  const auth = { Authorization: 'Bearer ' + session }
  const { readFile } = await import('node:fs/promises')
  const file = await readFile(new URL('../public/images/kota.webp', import.meta.url))
  const upload = (content, type) => {
    const body = new FormData()
    body.append('image', new Blob([content], { type }), 'photo.webp')
    return fetch(f.url + '/api/manage/image', { method: 'POST', headers: auth, body })
  }
  assert.equal((await upload('invalid image', 'image/webp')).status, 400)
  const fileResponse = await upload(file, 'image/webp')
  assert.equal(fileResponse.status, 201)
  const { path } = await fileResponse.json()
  assert.equal((await fetch(f.url + path)).headers.get('content-type'), 'image/webp')
  const settings = {
    ...store,
    logo: path,
    address: '10 Bakery Road',
    collection: true,
    hours: Array.from({ length: 7 }, (_, day) => ({ day, open: '00:00', close: '00:00' })),
  }
  assert.equal((await manage('/settings', 'PATCH', settings)).status, 200)
  const item = {
    name: 'Seeded Rye',
    description: 'Freshly baked loaf',
    category: 'Breads',
    price: 4600,
    image: path,
    available: true,
    removals: [],
    extras: [],
    portions: [],
  }
  const added = await manage('/products', 'POST', item)
  assert.equal(added.status, 201)
  assert.equal((await manage('/categories', 'PUT', { categories: [] })).status, 409)
  const payload = {
    customer: visitor,
    fulfilment: 'collection',
    scheduled: new Date(Date.now() + 86400000).toISOString(),
    items: [{ product: added.body._id, quantity: 1, portion: '', removals: [], extras: [], instructions: '' }],
  }
  const checkout = () => f.call('/stores/neighbourhood-bakery/checkout', { method: 'POST', data: payload })
  assert.equal((await manage('/pause', 'PATCH', { paused: true })).status, 200)
  assert.equal((await checkout()).status, 400)
  assert.equal((await manage('/pause', 'PATCH', { paused: false })).status, 200)
  assert.equal((await checkout()).status, 201)
  assert.equal((await manage('/products/' + added.body._id, 'PUT', { ...item, available: false })).status, 200)
  assert.equal((await checkout()).status, 400)
})
