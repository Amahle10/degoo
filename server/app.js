import express from 'express'
import { createServer } from 'node:http'
import { lookup } from 'node:dns/promises'
import { ObjectId } from 'mongodb'
import { Server } from 'socket.io'
import helmet from 'helmet'
import cors from 'cors'
import rateLimit from 'express-rate-limit'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import multer from 'multer'
import sharp from 'sharp'
import { z } from 'zod'
import {
  canonical,
  checkout,
  decrypt,
  digest,
  encrypt,
  labels,
  line,
  matches,
  nextStatuses,
  openAt,
  priceOrder,
  product,
  ratings,
  reference,
  request,
  settings,
  signature,
  slug,
  token,
  whatsapp,
} from './domain.js'

const payfastHost = 'sandbox.payfast.co.za'
const fail = (status, message) => Object.assign(new Error(message), { status })
const required = (record, message = 'Record not found.') => {
  if (!record) throw fail(404, message)
  return record
}
const oid = (value) => {
  if (!/^[a-f0-9]{24}$/.test(value)) throw fail(404, 'Record not found.')
  return new ObjectId(value)
}
const money = (cents) => 'R' + (cents / 100).toFixed(2)
const authSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(10)
    .max(72)
    .refine((v) => Buffer.byteLength(v) <= 72),
})
const credentials = z.object({
  merchant_id: z.string().regex(/^\d{5,12}$/),
  merchant_key: z.string().regex(/^[a-zA-Z0-9]{8,40}$/),
  passphrase: z.string().trim().min(1).max(100),
})
const paymentAmount = z.number().int().min(500).max(10000000)
const average = (values) =>
  values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null
const publicStore = ({
  _id,
  name,
  slug,
  category,
  logo,
  address,
  phone,
  whatsapp: contact,
  hours,
  collection,
  delivery,
  paused,
  areas,
  categories,
  demo,
}) => ({
  _id,
  name,
  slug,
  category,
  logo,
  address,
  phone,
  whatsapp: contact,
  hours,
  collection,
  delivery,
  paused,
  areas,
  categories,
  demo,
  open: openAt({ hours, paused }),
})

async function verifySource(ip) {
  const addresses = await Promise.all(
    ['www.payfast.co.za', 'sandbox.payfast.co.za', 'w1w.payfast.co.za', 'w2w.payfast.co.za'].map((host) =>
      lookup(host, { all: true }).catch(() => [])
    )
  )
  return addresses.flat().some((a) => a.address === ip.replace(/^::ffff:/, ''))
}
async function verifyPayfast(body) {
  const response = await fetch('https://' + payfastHost + '/eng/query/validate', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw fail(502, 'PayFast validation is temporarily unavailable.')
  return (await response.text()).trim() === 'VALID'
}

export function createApp(db, config, verifier = { source: verifySource, payment: verifyPayfast }) {
  const app = express()
  const server = createServer(app)
  const io = new Server(server, {
    cors: { origin: config.web },
    allowRequest: (req, cb) => cb(null, !req.headers.origin || req.headers.origin === config.web),
  })
  const stores = db.collection('stores'),
    products = db.collection('products'),
    orders = db.collection('orders')
  const quotes = db.collection('quotes'),
    images = db.collection('images')
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 0 },
  })
  const authLimit = rateLimit({ windowMs: 15 * 60000, limit: 30 })
  const writeLimit = rateLimit({ windowMs: 60000, limit: 30 })
  const privateLimit = rateLimit({ windowMs: 60000, limit: 120 })
  const sign = (id) =>
    jwt.sign({ sub: String(id) }, config.jwt, { algorithm: 'HS256', expiresIn: '8h', issuer: 'degoo' })
  const identity = (value) => oid(jwt.verify(value, config.jwt, { algorithms: ['HS256'], issuer: 'degoo' }).sub)
  const secretFor = (store) =>
    store.payfast ? decrypt(store.payfast, config.encryption) : store.demo ? config.demoPayment : null
  const notify = (order) => {
    io.to('store:' + order.storeId).emit('orders')
    if (order.tokenHash && order.kind === 'menu') io.to('track:' + order.tokenHash).emit('order')
  }
  const trackLink = (order) => config.web + '/track/' + decrypt(order.privateToken, config.encryption)
  const quoteLink = (quote) => config.web + '/quote/' + decrypt(quote.privateToken, config.encryption)
  const privateKey = (value) => {
    if (!/^[a-f0-9]{64}$/.test(value)) throw fail(404, 'Link not found.')
    return digest(value)
  }
  const orderTracking = async (value) =>
    required(await orders.findOne({ tokenHash: privateKey(value), kind: 'menu' }), 'Order link not found.')
  const privateQuote = async (value) =>
    required(await quotes.findOne({ tokenHash: privateKey(value) }), 'Quotation link not found.')

  app.disable('x-powered-by')
  if (config.proxy) app.set('trust proxy', config.proxy)
  app.use(
    helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, referrerPolicy: { policy: 'no-referrer' } })
  )
  app.use(cors({ origin: config.web }))
  app.use(express.json({ limit: '128kb' }))
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.get('/api/health', async (_, res) => {
    await db.command({ ping: 1 })
    res.json({ ok: true })
  })

  const auth = async (req, _res, next) => {
    try {
      req.storeId = identity(req.get('authorization')?.replace(/^Bearer /, ''))
    } catch {
      throw fail(401, 'Sign in to continue.')
    }
    req.store = required(await stores.findOne({ _id: req.storeId }))
    next()
  }
  io.on('connection', (socket) => {
    const { session, tracking } = socket.handshake.auth
    try {
      if (session) socket.join('store:' + identity(session))
      if (typeof tracking === 'string') socket.join('track:' + privateKey(tracking))
    } catch {
      socket.disconnect(true)
    }
  })

  app.post('/api/auth/register', authLimit, async (req, res) => {
    const { email, password } = authSchema.parse(req.body)
    const name = line.parse(req.body.name)
    const category = line.parse(req.body.category)
    const base =
      name
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 52)
        .replace(/-$/, '') || 'store'
    const requested = req.body.slug ? slug.parse(req.body.slug) : base
    const storefront = {
      name,
      category,
      slug: requested,
      logo: '',
      address: '',
      phone: '',
      whatsapp: '',
      hours: [],
      collection: true,
      delivery: false,
      paused: false,
      areas: [],
      categories: [],
      demo: false,
      email,
      passwordHash: await bcrypt.hash(password, 12),
    }
    try {
      const result = await stores.insertOne(storefront)
      res.status(201).json({ session: sign(result.insertedId) })
    } catch (error) {
      if (error.code !== 11000 || error.keyPattern?.email || req.body.slug) throw error
      const result = await stores.insertOne({
        ...storefront,
        _id: new ObjectId(),
        slug: base + '-' + token().slice(0, 8),
      })
      res.status(201).json({ session: sign(result.insertedId) })
    }
  })
  app.post('/api/auth/login', authLimit, async (req, res) => {
    const { email, password } = authSchema.parse(req.body)
    const found = await stores.findOne({ email })
    if (
      !(await bcrypt.compare(
        password,
        found?.passwordHash ?? '$2b$12$L9uZ4cge27tTe9qDL58f7uEdYVTB1uZf9JO7/ErMhrRX1C1C3sFB2'
      )) ||
      !found
    )
      throw fail(401, 'Invalid email or password.')
    res.json({ session: sign(found._id) })
  })

  app.get('/api/stores/:slug', async (req, res) => {
    const store = required(await stores.findOne({ slug: slug.parse(req.params.slug) }), 'Storefront not found.')
    res.json({
      store: publicStore(store),
      products: await products.find({ storeId: store._id }, { projection: { storeId: 0 } }).toArray(),
      paymentReady: !!secretFor(store),
    })
  })

  app.get('/api/images/:id', async (req, res) => {
    const image = required(await images.findOne({ _id: oid(req.params.id), private: { $ne: true } }))
    res.set({ 'Cache-Control': 'public, max-age=86400', 'Content-Type': 'image/webp' }).send(image.data.buffer)
  })
  async function saveImage(req, res, owner) {
    if (!req.file || !['image/png', 'image/jpeg', 'image/webp'].includes(req.file.mimetype))
      throw fail(400, 'Upload a PNG, JPEG or WebP image.')
    let data
    try {
      data = await sharp(req.file.buffer, { limitInputPixels: 16000000 })
        .rotate()
        .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer()
    } catch {
      throw fail(400, 'This image could not be read.')
    }
    const image = { data, storeId: owner, private: !req.storeId }
    if (image.private) image.expiresAt = new Date(Date.now() + 86400000)
    const result = await images.insertOne(image)
    res.status(201).json({ path: '/api/images/' + result.insertedId })
  }
  async function ownedImage(path, storeId) {
    if (!path?.startsWith('/api/images/')) return
    required(
      await images.findOne({ _id: oid(path.split('/').at(-1)), storeId, private: { $ne: true } }),
      'Image not found.'
    )
  }
  app.post('/api/stores/:slug/quote-image', writeLimit, upload.single('image'), async (req, res) => {
    const store = required(await stores.findOne({ slug: slug.parse(req.params.slug) }))
    await saveImage(req, res, store._id)
  })
  app.post('/api/manage/image', auth, writeLimit, upload.single('image'), (req, res) =>
    saveImage(req, res, req.storeId)
  )
  app.get('/api/manage/quote-image/:id', auth, async (req, res) => {
    const image = required(
      await images.findOne({
        _id: oid(req.params.id),
        storeId: req.storeId,
        private: true,
        quoteId: { $exists: true },
      })
    )
    res.type('webp').send(image.data.buffer)
  })

  function paymentForm(order, secrets, returnPath, name) {
    const values = {
      merchant_id: secrets.merchant_id,
      merchant_key: secrets.merchant_key,
      return_url: config.web + returnPath,
      cancel_url: config.web + returnPath,
      notify_url: config.api + '/api/payfast/itn',
      ...(order.customer.email ? { email_address: order.customer.email } : {}),
      m_payment_id: order.ref,
      amount: (order.total / 100).toFixed(2),
      item_name: name,
    }
    const signed = canonical(Object.entries(values))
    return {
      action: 'https://' + payfastHost + '/eng/process',
      fields: { ...values, signature: signature(signed, secrets.passphrase) },
    }
  }
  function paymentRecord(store, extras) {
    const secrets = secretFor(store)
    if (!secrets) throw fail(409, 'This business has not configured sandbox payments.')
    return {
      ...extras,
      storeId: store._id,
      ref: reference(),
      payment: 'pending',
      provider: encrypt(secrets, config.encryption),
      createdAt: new Date(),
    }
  }
  app.post('/api/stores/:slug/checkout', writeLimit, async (req, res) => {
    const input = checkout.parse(req.body)
    const store = required(await stores.findOne({ slug: slug.parse(req.params.slug) }))
    const menu = await products
      .find({ storeId: store._id, _id: { $in: input.items.map((item) => oid(item.product)) } })
      .toArray()
    let priced
    try {
      priced = priceOrder(input, store, menu)
    } catch (error) {
      throw fail(400, error.message)
    }
    paymentAmount.parse(priced.total)
    const tracking = token()
    const order = paymentRecord(store, {
      ...input,
      ...priced,
      kind: 'menu',
      status: 'received',
      tokenHash: digest(tracking),
      privateToken: encrypt(tracking, config.encryption),
      history: [{ status: 'received', at: new Date() }],
    })
    const form = paymentForm(order, secretFor(store), '/track/' + tracking, order.ref)
    await orders.insertOne(order)
    res.status(201).json({ tracking, ref: order.ref, form })
  })
  app.post(
    '/api/payfast/itn',
    express.text({ type: 'application/x-www-form-urlencoded', limit: '16kb' }),
    async (req, res) => {
      if (typeof req.body !== 'string') throw fail(400, 'Invalid notification.')
      const entries = [...new URLSearchParams(req.body)]
      const fields = Object.fromEntries(entries)
      if (entries.length !== Object.keys(fields).length || !fields.m_payment_id)
        throw fail(400, 'Invalid notification.')
      const order = required(await orders.findOne({ ref: fields.m_payment_id }))
      const secrets = decrypt(order.provider, config.encryption)
      const body = canonical(entries.filter(([key]) => key !== 'signature'))
      if (
        !matches(fields.signature, signature(body, secrets.passphrase)) ||
        fields.merchant_id !== secrets.merchant_id ||
        fields.amount_gross !== (order.total / 100).toFixed(2) ||
        !fields.pf_payment_id ||
        !(await verifier.source(req.ip)) ||
        !(await verifier.payment(body))
      )
        throw fail(400, 'Payment verification failed.')
      if (fields.payment_status === 'COMPLETE') {
        const now = new Date()
        const update = { $set: { payment: 'verified', verifiedAt: now, providerRef: fields.pf_payment_id } }
        if (order.kind === 'menu') {
          update.$set.status = 'awaiting'
          update.$push = { history: { status: 'awaiting', at: now } }
        }
        const changed = await orders.updateOne({ _id: order._id, payment: 'pending' }, update)
        if (changed.modifiedCount) notify(order)
      }
      res.sendStatus(200)
    }
  )
  app.get('/api/track/:token', privateLimit, async (req, res) => {
    const order = await orderTracking(req.params.token)
    const store = required(await stores.findOne({ _id: order.storeId }))
    const {
      ref,
      status,
      payment,
      items,
      total,
      fee,
      history,
      eta,
      fulfilment,
      createdAt,
      scheduled,
      feedback,
      address,
      area,
      demoSeed,
    } = order
    res.json({
      ref,
      status,
      payment,
      items,
      total,
      fee,
      history,
      eta,
      fulfilment,
      createdAt,
      scheduled,
      feedback,
      address,
      area,
      demoSeed,
      store: store.name,
      collectionAddress: store.address,
      slug: store.slug,
    })
  })
  app.post('/api/track/:token/feedback', privateLimit, async (req, res) => {
    const feedback = ratings.parse(req.body)
    const result = await orders.updateOne(
      {
        tokenHash: privateKey(req.params.token),
        kind: 'menu',
        status: 'completed',
        feedback: { $exists: false },
      },
      { $set: { feedback } }
    )
    if (!result.modifiedCount) throw fail(409, 'Feedback is available once per completed order.')
    const order = await orderTracking(req.params.token)
    notify(order)
    res.json({ feedback })
  })

  app.post('/api/stores/:slug/quotes', writeLimit, async (req, res) => {
    const store = required(await stores.findOne({ slug: slug.parse(req.params.slug) }))
    const input = request.parse(req.body)
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Johannesburg',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
    if (input.date < today || !store[input.fulfilment])
      throw fail(400, 'Check the completion date and fulfilment method.')
    if (
      new Set(input.images).size !== input.images.length ||
      input.images.some((path) => !path.startsWith('/api/images/'))
    )
      throw fail(400, 'Invalid reference images.')
    const key = token(),
      quoteId = new ObjectId()
    const imageIds = input.images.map((path) => oid(path.split('/').at(-1)))
    if (imageIds.length) {
      const filter = { _id: { $in: imageIds }, storeId: store._id, private: true, quoteId: { $exists: false } }
      const result = await images.updateMany(filter, { $set: { quoteId }, $unset: { expiresAt: '' } })
      if (result.modifiedCount !== imageIds.length) {
        await images.updateMany(
          { quoteId },
          { $unset: { quoteId: '' }, $set: { expiresAt: new Date(Date.now() + 86400000) } }
        )
        throw fail(400, 'One or more reference images are unavailable.')
      }
    }
    try {
      await quotes.insertOne({
        _id: quoteId,
        ...input,
        storeId: store._id,
        createdAt: new Date(),
        state: 'requested',
        tokenHash: digest(key),
        privateToken: encrypt(key, config.encryption),
      })
    } catch (error) {
      await images.updateMany(
        { quoteId },
        { $unset: { quoteId: '' }, $set: { expiresAt: new Date(Date.now() + 86400000) } }
      )
      throw error
    }
    res.status(201).json({ token: key })
  })
  async function quotePayments(quote) {
    return orders.find({ quoteId: quote._id, payment: 'verified' }).project({ total: 1, stage: 1 }).toArray()
  }
  app.get('/api/quote/:token', privateLimit, async (req, res) => {
    const quote = await privateQuote(req.params.token)
    const store = required(await stores.findOne({ _id: quote.storeId }))
    const { specifications, date, state, offer } = quote
    const payments = await quotePayments(quote)
    res.json({
      specifications,
      date,
      state,
      offer,
      store: store.name,
      slug: store.slug,
      paid: payments.reduce((sum, item) => sum + item.total, 0),
    })
  })
  app.post('/api/quote/:token/accept', writeLimit, async (req, res) => {
    const quote = await privateQuote(req.params.token)
    const result = await quotes.updateOne(
      { _id: quote._id, state: 'offered', 'offer.revision': z.string().parse(req.body.revision) },
      { $set: { state: 'accepted' } }
    )
    if (!result.modifiedCount)
      throw fail(409, 'This quotation has changed. Refresh and review the latest offer.')
    res.json({ ok: true })
  })
  app.post('/api/quote/:token/pay', writeLimit, async (req, res) => {
    const quote = await privateQuote(req.params.token)
    if (quote.state !== 'accepted') throw fail(409, 'Accept the quotation first.')
    const store = required(await stores.findOne({ _id: quote.storeId }))
    const paid = (await quotePayments(quote)).reduce((sum, item) => sum + item.total, 0)
    const stage = paid
      ? 'balance'
      : quote.offer.deposit && quote.offer.deposit < quote.offer.total
        ? 'deposit'
        : 'full'
    const total = stage === 'deposit' ? quote.offer.deposit : quote.offer.total - paid
    if (!total) throw fail(409, 'This quotation is paid in full.')
    const record = paymentRecord(store, {
      kind: 'quote',
      quoteId: quote._id,
      stage,
      total,
      customer: quote.customer,
    })
    const key = { _id: quote._id + ':' + stage }
    let order
    try {
      order = await orders.findOneAndUpdate(
        key,
        { $setOnInsert: record },
        { upsert: true, returnDocument: 'after' }
      )
    } catch (error) {
      if (error.code !== 11000) throw error
      order = required(await orders.findOne(key))
    }
    if (order.payment === 'verified') throw fail(409, 'This payment is already verified.')
    res.json({
      form: paymentForm(
        order,
        decrypt(order.provider, config.encryption),
        '/quote/' + req.params.token,
        order.ref
      ),
    })
  })

  app.use('/api/manage', auth)
  app.get('/api/manage', async (req, res) => {
    const store = req.store
    const [menu, records, custom] = await Promise.all([
      products.find({ storeId: store._id }).toArray(),
      orders
        .find({ storeId: store._id })
        .project({ provider: 0, tokenHash: 0 })
        .sort({ createdAt: -1 })
        .toArray(),
      quotes.find({ storeId: store._id }).project({ tokenHash: 0 }).sort({ createdAt: -1 }).toArray(),
    ])
    const menuOrders = records.filter((o) => o.kind === 'menu')
    const paid = records.filter((o) => o.payment === 'verified')
    const completed = menuOrders.filter((o) => o.status === 'completed')
    const feedback = completed.filter((o) => o.feedback).map((o) => o.feedback.overall)
    const stats = {
      revenue: paid.reduce((sum, o) => sum + o.total, 0),
      completed: completed.length,
      pending: menuOrders.filter(
        (o) => o.payment === 'verified' && !['completed', 'declined', 'cancelled'].includes(o.status)
      ).length,
      preparation: average(
        completed.flatMap((o) => {
          const started = o.history.find((h) => h.status === 'preparing')
          const ready = o.history.find((h) => ['ready', 'dispatched'].includes(h.status))
          return started && ready ? [(ready.at - started.at) / 60000] : []
        })
      ),
      satisfaction: average(feedback),
    }
    res.json({
      store: { ...publicStore(store), email: store.email, paymentReady: !!secretFor(store) },
      menu,
      stats,
      orders: menuOrders.map(({ privateToken, ...order }) => {
        const url = trackLink({ privateToken })
        const text = order.items
          .map((i) =>
            [
              i.quantity + ' × ' + i.name,
              i.portion,
              i.removals.length ? 'Remove ' + i.removals.join(', ') : '',
              i.extras.length ? 'Add ' + i.extras.map((e) => e.name).join(', ') : '',
              i.instructions,
            ]
              .filter(Boolean)
              .join(' · ')
          )
          .join('\n')
        const location =
          order.fulfilment === 'delivery' ? [order.area, order.address].join(', ') : store.address
        const message =
          order.ref +
          (order.demoSeed ? ' — Seeded demonstration payment\n' : ' — Verified PayFast sandbox payment\n') +
          text +
          '\n' +
          money(order.total) +
          '\n' +
          order.fulfilment +
          ' · ' +
          location +
          (order.scheduled
            ? '\nScheduled ' +
              new Date(order.scheduled).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' })
            : '') +
          '\n' +
          config.web +
          '/dashboard/orders'
        const updates = {
          accepted:
            'Your order has been accepted. Estimated preparation time: ' +
            order.eta +
            ' minutes from preparation.',
          ready: 'Your order is ready for collection.',
          dispatched: 'Your order is out for delivery.',
          delay:
            'Your order is taking a little longer than expected. Contact ' +
            store.name +
            ' for an updated estimate.',
          declined: 'The business declined your order. Contact ' + store.name + ' about your payment.',
          cancelled: 'Your order was cancelled. Contact ' + store.name + ' about your payment.',
          completed: 'Your order is complete. You can leave feedback using your tracking link.',
        }
        const relevant = [
          ['accepted', 'ready', 'dispatched', 'declined', 'cancelled', 'completed'].includes(order.status)
            ? order.status
            : '',
          ...(['accepted', 'preparing', 'dispatched'].includes(order.status) ? ['delay'] : []),
        ].filter(Boolean)
        return {
          ...order,
          next: nextStatuses(order),
          tracking: url,
          whatsappBusiness: order.payment === 'verified' ? whatsapp(store.whatsapp, message) : '',
          whatsappCustomer: Object.fromEntries(
            relevant.map((key) => [
              key,
              whatsapp(order.customer.phone, store.name + ' · ' + order.ref + '\n' + updates[key] + '\n' + url),
            ])
          ),
        }
      }),
      payments: records.map(({ ref, payment, total, kind, createdAt, providerRef }) => ({
        ref,
        payment,
        total,
        kind,
        createdAt,
        providerRef,
      })),
      quotes: custom.map(({ privateToken, ...q }) => ({
        ...q,
        link: quoteLink({ privateToken }),
        paid: paid.filter((o) => String(o.quoteId) === String(q._id)).reduce((sum, o) => sum + o.total, 0),
      })),
    })
  })
  app.patch('/api/manage/settings', async (req, res) => {
    const input = settings.parse(req.body)
    if (req.store.demo && input.slug !== req.store.slug)
      throw fail(400, 'The demonstration storefront uses a fixed URL.')
    await ownedImage(input.logo, req.storeId)
    await stores.updateOne({ _id: req.storeId }, { $set: input })
    res.json({ ok: true })
  })
  app.patch('/api/manage/pause', async (req, res) => {
    const paused = z.boolean().parse(req.body.paused)
    await stores.updateOne({ _id: req.storeId }, { $set: { paused } })
    res.json({ ok: true })
  })
  app.put('/api/manage/payment', authLimit, async (req, res) => {
    const input = credentials.parse(req.body)
    await stores.updateOne({ _id: req.storeId }, { $set: { payfast: encrypt(input, config.encryption) } })
    res.json({ ok: true })
  })
  app.put('/api/manage/categories', async (req, res) => {
    const categories = z
      .array(line)
      .max(50)
      .refine((x) => new Set(x.map((s) => s.toLowerCase())).size === x.length)
      .parse(req.body.categories)
    const used = await products.distinct('category', { storeId: req.storeId })
    if (used.some((name) => !categories.includes(name)))
      throw fail(409, 'Move products out of a category before removing it.')
    await stores.updateOne({ _id: req.storeId }, { $set: { categories } })
    res.json({ ok: true })
  })
  app.post('/api/manage/products', async (req, res) => {
    const input = product.parse(req.body)
    if (!req.store.categories.includes(input.category)) throw fail(400, 'Choose an existing category.')
    await ownedImage(input.image, req.storeId)
    const result = await products.insertOne({ ...input, storeId: req.storeId })
    res.status(201).json({ _id: result.insertedId })
  })
  app.put('/api/manage/products/:id', async (req, res) => {
    const input = product.parse(req.body)
    if (!req.store.categories.includes(input.category)) throw fail(400, 'Choose an existing category.')
    await ownedImage(input.image, req.storeId)
    const result = await products.updateOne({ _id: oid(req.params.id), storeId: req.storeId }, { $set: input })
    if (!result.matchedCount) throw fail(404, 'Product not found.')
    res.json({ ok: true })
  })
  app.delete('/api/manage/products/:id', async (req, res) => {
    const result = await products.deleteOne({ _id: oid(req.params.id), storeId: req.storeId })
    if (!result.deletedCount) throw fail(404, 'Product not found.')
    res.json({ ok: true })
  })
  app.patch('/api/manage/orders/:id', async (req, res) => {
    const input = z
      .object({ status: z.enum(Object.keys(labels)), eta: z.number().int().min(1).max(1440).optional() })
      .parse(req.body)
    const order = required(
      await orders.findOne({ _id: oid(req.params.id), storeId: req.storeId, kind: 'menu' })
    )
    if (!nextStatuses(order).includes(input.status)) throw fail(409, 'This order cannot move to that status.')
    if (input.status === 'accepted' && !input.eta) throw fail(400, 'Enter an estimated preparation time.')
    const result = await orders.updateOne(
      { _id: order._id, status: order.status, payment: 'verified' },
      {
        $set: { status: input.status, ...(input.status === 'accepted' ? { eta: input.eta } : {}) },
        $push: { history: { status: input.status, at: new Date() } },
      }
    )
    if (!result.modifiedCount) throw fail(409, 'The order changed. Refresh and try again.')
    notify(order)
    res.json({ ok: true })
  })
  app.patch('/api/manage/deliveries/:id', async (req, res) => {
    const { courier, transport } = z
      .object({
        courier: line.or(z.literal('')),
        transport: z.enum(['bicycle', 'motorcycle', 'vehicle', 'walking']),
      })
      .parse(req.body)
    const result = await orders.updateOne(
      {
        _id: oid(req.params.id),
        storeId: req.storeId,
        kind: 'menu',
        fulfilment: 'delivery',
        payment: 'verified',
        status: { $in: ['awaiting', 'accepted', 'preparing', 'dispatched'] },
      },
      { $set: { deliveryAssignment: { courier, transport } } }
    )
    if (!result.matchedCount) throw fail(409, 'This delivery can no longer be assigned.')
    res.json({ ok: true })
  })
  app.put('/api/manage/quotes/:id', async (req, res) => {
    const input = z
      .object({ total: paymentAmount, deposit: z.number().int().min(0), notes: z.string().max(1000) })
      .refine(
        (x) => x.deposit === 0 || (x.deposit >= 500 && x.total - x.deposit >= 500),
        'Each instalment must be at least R5.'
      )
      .parse(req.body)
    const result = await quotes.updateOne(
      { _id: oid(req.params.id), storeId: req.storeId, state: { $in: ['requested', 'offered'] } },
      { $set: { state: 'offered', offer: { ...input, revision: token().slice(0, 16) } } }
    )
    if (!result.matchedCount) throw fail(409, 'This quotation can no longer be edited.')
    res.json({ ok: true })
  })
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }))
  app.use((error, _req, res, _next) => {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        error: error.issues.map((i) => [i.path.join('.'), i.message].filter(Boolean).join(' — ')).join('; '),
      })
      return
    }
    if (error.code === 11000) {
      res.status(409).json({ error: 'That email or storefront URL is already in use.' })
      return
    }
    if (error instanceof multer.MulterError) {
      res.status(400).json({ error: 'Upload one image up to 4 MB.' })
      return
    }
    const status = error.status || 500
    if (status >= 500) console.error(error.message)
    res.status(status).json({ error: status >= 500 ? 'Service temporarily unavailable.' : error.message })
  })
  return { app, server, io }
}
