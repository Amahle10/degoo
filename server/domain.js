import { createHash, timingSafeEqual, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import { z } from 'zod'

export const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(64)
export const line = z.string().trim().min(1).max(160)
const note = z.string().trim().max(1000)
const phone = z
  .string()
  .trim()
  .regex(/^\+?[\d ()-]{9,20}$/)
  .refine((value) => /^\d{9,15}$/.test(value.replace(/\D/g, '')), 'Enter a valid phone number.')
const cents = z.number().int().min(0).max(10000000)
const id = z.string().regex(/^[a-f0-9]{24}$/)
const image = z.string().regex(/^(\/images\/[\w.-]+|\/api\/images\/[a-f0-9]{24})$/)
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const settings = z.object({
  name: line,
  slug,
  category: line,
  logo: image.or(z.literal('')),
  address: line.or(z.literal('')),
  phone: phone.or(z.literal('')),
  whatsapp: phone.or(z.literal('')),
  hours: z
    .array(z.object({ day: z.number().int().min(0).max(6), open: time, close: time }))
    .max(7)
    .refine((hours) => new Set(hours.map((h) => h.day)).size === hours.length),
  collection: z.boolean(),
  delivery: z.boolean(),
  paused: z.boolean(),
  areas: z
    .array(z.object({ name: line, price: cents }))
    .max(40)
    .refine((areas) => new Set(areas.map((area) => area.name.toLowerCase())).size === areas.length),
})
export const product = z
  .object({
    name: line,
    description: note,
    category: line,
    price: cents,
    image: image.or(z.literal('')),
    available: z.boolean(),
    removals: z.array(line).max(20),
    extras: z.array(z.object({ name: line, price: cents })).max(20),
    portions: z.array(z.object({ name: line, price: cents })).max(20),
  })
  .refine((p) =>
    [p.removals, p.extras.map((x) => x.name), p.portions.map((x) => x.name)].every(
      (x) => new Set(x).size === x.length
    )
  )
export const customer = z.object({
  name: line,
  phone,
  email: z.string().email().max(254).or(z.literal('')).default(''),
})
export const checkout = z.object({
  customer,
  fulfilment: z.enum(['collection', 'delivery']),
  address: note.default(''),
  area: z.string().max(160).default(''),
  scheduled: z.string().datetime({ offset: true }).or(z.literal('')).default(''),
  items: z
    .array(
      z.object({
        product: id,
        quantity: z.number().int().min(1).max(30),
        portion: z.string().max(160),
        removals: z.array(line).max(20),
        extras: z.array(line).max(20),
        instructions: note,
      })
    )
    .min(1)
    .max(40),
})
export const request = z.object({
  customer,
  specifications: note.min(1),
  flavour: line.or(z.literal('')),
  size: line.or(z.literal('')),
  images: z.array(image).max(4),
  dietary: note,
  inscription: note,
  budget: cents,
  date: z.string().date(),
  fulfilment: z.enum(['collection', 'delivery']),
  details: note,
})
export const ratings = z.object(
  Object.fromEntries(
    ['food', 'service', 'time', 'accuracy', 'overall'].map((k) => [k, z.number().int().min(1).max(5)])
  )
)
export const labels = {
  received: 'Order received',
  awaiting: 'Awaiting acceptance',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready: 'Ready for collection',
  dispatched: 'Out for delivery',
  collected: 'Collected',
  delivered: 'Delivered',
  completed: 'Completed',
  declined: 'Declined',
  cancelled: 'Cancelled',
}
export function nextStatuses(order) {
  if (order.payment !== 'verified') return []
  return (
    {
      awaiting: ['accepted', 'declined', 'cancelled'],
      accepted: ['preparing', 'cancelled'],
      preparing: [order.fulfilment === 'delivery' ? 'dispatched' : 'ready', 'cancelled'],
      ready: ['collected', 'cancelled'],
      dispatched: ['delivered', 'cancelled'],
      collected: ['completed'],
      delivered: ['completed'],
    }[order.status] ?? []
  )
}
export function openAt(store, date = new Date()) {
  if (store.paused) return false
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Johannesburg',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  )
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday)
  const current = parts.hour + ':' + parts.minute
  return store.hours.some((h) =>
    h.close > h.open
      ? h.day === day && h.open <= current && current < h.close
      : (h.day === day && h.open <= current) || ((h.day + 1) % 7 === day && current < h.close)
  )
}
export function priceOrder(input, store, products, now = new Date()) {
  const date = input.scheduled ? new Date(input.scheduled) : now
  if (input.scheduled && (date <= now || date - now > 30 * 86400000))
    throw Error('Choose a time within the next 30 days.')
  if (!openAt(store, date)) throw Error('The store is closed or paused for that time.')
  if (!store[input.fulfilment]) throw Error('This fulfilment method is unavailable.')
  const area = store.areas.find((a) => a.name === input.area)
  if (input.fulfilment === 'delivery' && (!area || !input.address))
    throw Error('Choose a delivery area and provide an address.')
  const items = input.items.map((item) => {
    const p = products.find((candidate) => String(candidate._id) === item.product)
    if (!p?.available) throw Error('An item in your basket is unavailable.')
    const portion = p.portions.find((option) => option.name === item.portion)
    const extras = p.extras.filter((option) => item.extras.includes(option.name))
    if (
      (p.portions.length && !portion) ||
      (!p.portions.length && item.portion) ||
      extras.length !== item.extras.length ||
      new Set(item.removals).size !== item.removals.length ||
      item.removals.some((r) => !p.removals.includes(r))
    )
      throw Error('Check your product options.')
    const unit = p.price + (portion?.price ?? 0) + extras.reduce((sum, e) => sum + e.price, 0)
    return { ...item, name: p.name, extras, unit }
  })
  const fee = input.fulfilment === 'delivery' ? area.price : 0
  return { items, fee, total: fee + items.reduce((sum, item) => sum + item.quantity * item.unit, 0) }
}
export const token = () => randomBytes(32).toString('hex')
export const reference = () => 'DG-' + randomBytes(7).toString('hex').toUpperCase()
export const digest = (value) => createHash('sha256').update(value).digest('hex')
const encode = (value) =>
  encodeURIComponent(value)
    .replace(/[!'()*~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, '+')
export const canonical = (entries) => entries.map(([key, value]) => key + '=' + encode(value)).join('&')
export const signature = (body, passphrase) =>
  createHash('md5')
    .update(body + (passphrase ? '&passphrase=' + encode(passphrase) : ''))
    .digest('hex')
export const matches = (actual, expected) =>
  typeof actual === 'string' &&
  /^[a-f0-9]{32}$/.test(actual) &&
  timingSafeEqual(Buffer.from(actual), Buffer.from(expected))
export function encrypt(value, secret) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(digest(secret), 'hex'), iv)
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
  return [iv, cipher.getAuthTag(), ciphertext].map((v) => v.toString('base64url')).join('.')
}
export function decrypt(value, secret) {
  const [iv, tag, ciphertext] = value.split('.').map((v) => Buffer.from(v, 'base64url'))
  const cipher = createDecipheriv('aes-256-gcm', Buffer.from(digest(secret), 'hex'), iv)
  cipher.setAuthTag(tag)
  return JSON.parse(Buffer.concat([cipher.update(ciphertext), cipher.final()]).toString())
}
export function whatsapp(phone, text) {
  let number = phone.replace(/\D/g, '')
  if (number.startsWith('0')) number = '27' + number.slice(1)
  return number ? 'https://wa.me/' + number + '?text=' + encodeURIComponent(text) : ''
}
