export type Choice = { name: string; price: number }
export type Hours = { day: number; open: string; close: string }
export type Store = {
  name: string
  slug: string
  category: string
  logo: string
  address: string
  phone: string
  whatsapp: string
  hours: Hours[]
  collection: boolean
  delivery: boolean
  paused: boolean
  areas: Choice[]
  categories: string[]
  demo: boolean
  open: boolean
  paymentReady?: boolean
}
export type Product = {
  _id: string
  name: string
  description: string
  category: string
  price: number
  image: string
  available: boolean
  removals: string[]
  extras: Choice[]
  portions: Choice[]
}
export type Item = {
  product: string
  quantity: number
  portion: string
  removals: string[]
  extras: string[]
  instructions: string
}
export type OrderItem = Omit<Item, 'extras'> & { name: string; unit: number; extras: Choice[] }
export type Customer = { name: string; phone: string; email: string }
export type Rating = { food: number; service: number; time: number; accuracy: number; overall: number }
export type PaymentForm = { action: string; fields: Record<string, string> }
export type Order = {
  _id: string
  ref: string
  status: string
  payment: string
  items: OrderItem[]
  total: number
  fee: number
  history: { status: string; at: string }[]
  eta?: number
  fulfilment: string
  createdAt: string
  scheduled?: string
  feedback?: Rating
  address: string
  area: string
  store: string
  slug: string
  collectionAddress: string
  customer: Customer
  next: string[]
  tracking: string
  whatsappBusiness: string
  whatsappCustomer: Record<string, string>
  providerRef?: string
  demoSeed?: string
  deliveryAssignment?: { courier: string; transport: string }
}
export type Quote = {
  _id: string
  customer: Customer
  specifications: string
  flavour: string
  size: string
  images: string[]
  dietary: string
  inscription: string
  budget: number
  date: string
  fulfilment: string
  details: string
  state: string
  offer?: { total: number; deposit: number; notes: string; revision: string }
  store: string
  link: string
  paid: number
}
export type DashboardData = {
  store: Store
  menu: Product[]
  orders: Order[]
  quotes: Quote[]
  stats: {
    revenue: number
    completed: number
    pending: number
    preparation: number | null
    satisfaction: number | null
  }
  payments: {
    ref: string
    payment: string
    total: number
    kind: string
    createdAt: string
    providerRef?: string
  }[]
}
export const statusLabels: Record<string, string> = {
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
  delay: 'Delay update',
}
export const ratingLabels = {
  food: 'Food quality',
  service: 'Service',
  time: 'Preparation time',
  accuracy: 'Order accuracy',
  overall: 'Overall satisfaction',
}
export const money = (cents: number) =>
  new Intl.NumberFormat('en-ZA', { style: 'currency', currency: 'ZAR' }).format(cents / 100)
export const dateTime = (value: string) =>
  new Date(value).toLocaleString('en-ZA', {
    timeZone: 'Africa/Johannesburg',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
