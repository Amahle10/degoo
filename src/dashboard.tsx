import {
  ArrowUpRight,
  Bike,
  ChartNoAxesCombined,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  Settings,
  Star,
  Tags,
  Users,
  WalletCards,
} from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, NavLink, Navigate, useNavigate, useParams } from 'react-router-dom'
import { api, origin, session, upload, useLive, useResource } from './api'
import {
  dateTime,
  money,
  ratingLabels,
  statusLabels,
  type Choice,
  type DashboardData,
  type Order,
  type Product,
  type Quote,
  type Store,
} from './model'
import { OrderItems } from './storefront'
import { BackLink, CopyButton, ErrorNote, Field, Loading, Modal, Picture, Wordmark } from './ui'

const views = [
  { path: 'overview', title: 'Overview', icon: LayoutDashboard },
  { path: 'orders', title: 'Live orders', icon: ClipboardList },
  { path: 'menu', title: 'Menu management', icon: Package },
  { path: 'categories', title: 'Categories', icon: Tags },
  { path: 'quotes', title: 'Custom orders', icon: MessageCircle },
  { path: 'payments', title: 'Payments', icon: WalletCards },
  { path: 'customers', title: 'Customers', icon: Users },
  { path: 'deliveries', title: 'Deliveries', icon: Bike },
  { path: 'feedback', title: 'Customer feedback', icon: Star },
  { path: 'settings', title: 'Business settings', icon: Settings },
]
type Mutation = (path: string, method: string, data?: unknown) => Promise<boolean>
const fromRand = (input: FormDataEntryValue | null) => Math.round(Number(input) * 100)
const list = (text: string) =>
  text
    .split('\n')
    .map((v) => v.trim())
    .filter(Boolean)
const fromPrices = (text: string): Choice[] =>
  list(text).map((row) => {
    const pipe = row.lastIndexOf('|')
    if (pipe < 1 || !/^\s*\d+(?:\.\d{1,2})?\s*$/.test(row.slice(pipe + 1)))
      throw Error('Use one name and rand amount per line, for example Large | 15.00.')
    return { name: row.slice(0, pipe).trim(), price: Math.round(Number(row.slice(pipe + 1)) * 100) }
  })
const priceText = (items: Choice[]) => items.map((i) => i.name + ' | ' + (i.price / 100).toFixed(2)).join('\n')
const adminLink = (slug: string) => window.location.origin + '/store/' + slug
export function AuthPage({ register = false }: { register?: boolean }) {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await api<{ session: string }>('/auth/' + (register ? 'register' : 'login'), {
        method: 'POST',
        data: Object.fromEntries(new FormData(e.currentTarget)),
      })
      sessionStorage.setItem('degoo-session', result.session)
      navigate('/dashboard/' + (register ? 'settings' : 'overview'))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="auth-page">
      <div className="auth-brand">
        <Wordmark />
        <h2>Order local.</h2>
        <p>Give your customers a direct way to order from you.</p>
      </div>
      <div className="auth-content">
        <Link className="back-link" to="/">
          ← Degoo home
        </Link>
        <h1>{register ? 'Create your store' : 'Business login'}</h1>
        <form key={String(register)} className="stack" onSubmit={submit}>
          {register && (
            <>
              <Field label="Business name">
                <input name="name" required maxLength={160} />
              </Field>
              <Field label="Business category">
                <select name="category">
                  {['Restaurant', 'Takeaway', 'Bakery', 'Catering', 'Home kitchen', 'Other food business'].map(
                    (c) => (
                      <option key={c}>{c}</option>
                    )
                  )}
                </select>
              </Field>
              <Field label="Store URL slug (optional)">
                <input
                  name="slug"
                  placeholder="your-business-name"
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  maxLength={64}
                />
              </Field>
            </>
          )}
          <Field label="Email">
            <input name="email" type="email" required autoComplete="email" />
          </Field>
          <Field label={register ? 'Password (at least 10 characters)' : 'Password'}>
            <input
              name="password"
              type="password"
              required
              minLength={10}
              maxLength={72}
              autoComplete={register ? 'new-password' : 'current-password'}
            />
          </Field>
          <ErrorNote message={error} />
          <button className="button primary" disabled={busy}>
            {busy ? 'Please wait…' : register ? 'Create your store' : 'Log in'} <ArrowUpRight size={18} />
          </button>
        </form>
        <p>
          {register ? 'Already have a store? ' : 'New to Degoo? '}
          <Link to={register ? '/login' : '/register'}>{register ? 'Log in' : 'Create a store'}</Link>
        </p>
      </div>
    </main>
  )
}
export function Dashboard() {
  return session() ? <DashboardView /> : <Navigate to="/login" replace />
}
function DashboardView() {
  const { section = 'overview' } = useParams()
  const navigate = useNavigate()
  const { data, error, reload } = useResource<DashboardData>('/manage', true)
  const [message, setMessage] = useState('')
  const [issue, setIssue] = useState('')
  const [nav, setNav] = useState(false)
  const [busy, setBusy] = useState(false)
  useLive('orders', reload)
  const mutate: Mutation = async (path, method, body) => {
    setBusy(true)
    setIssue('')
    setMessage('')
    try {
      await api('/manage' + path, { method, data: body, auth: true })
      setMessage('Saved.')
      reload()
      return true
    } catch (e) {
      setIssue((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const view = views.find((v) => v.path === section)
  if (!view) return <Navigate to="/dashboard/overview" replace />
  if (!data)
    return error ? (
      <main className="shell page-pad stack">
        <BackLink />
        <ErrorNote message={error} />
        <button className="button secondary" onClick={reload}>
          Retry
        </button>
      </main>
    ) : (
      <main className="shell page-pad">
        <BackLink />
        <Loading />
      </main>
    )
  return (
    <main className="dashboard">
      <aside className={nav ? 'sidebar expanded' : 'sidebar'}>
        <div className="sidebar-header">
          <Wordmark />
          <button
            className="icon-button mobile-menu"
            aria-expanded={nav}
            aria-label="Toggle dashboard navigation"
            onClick={() => setNav(!nav)}
          >
            <Menu />
          </button>
        </div>
        <nav aria-label="Dashboard navigation">
          {views.map(({ path, title, icon: Icon }) => (
            <NavLink
              key={path}
              to={'/dashboard/' + path}
              onClick={() => {
                setIssue('')
                setMessage('')
                setNav(false)
              }}
            >
              <Icon size={18} />
              {title}
            </NavLink>
          ))}
        </nav>
        <button
          className="logout"
          onClick={() => {
            sessionStorage.removeItem('degoo-session')
            navigate('/login')
          }}
        >
          <LogOut size={17} /> Log out
        </button>
      </aside>
      <div className="dash-content">
        <div className="dash-top">
          <span>
            {data.store.name}
            {data.store.demo && <small className="tag">Demo business</small>}
          </span>
          <Link
            className="button secondary small"
            to={'/store/' + data.store.slug}
            state={{ dashboardSection: section }}
          >
            View storefront <ExternalLink size={15} />
          </Link>
        </div>
        <section className="dash-body">
          <h1>{view.title}</h1>
          {error && <ErrorNote message={error} />}
          <ErrorNote message={issue} />
          {message && (
            <p role="status" className="notice">
              {message}
            </p>
          )}
          {section === 'overview' && <Overview data={data} mutate={mutate} busy={busy} />}
          {section === 'orders' && <OrderBoard orders={data.orders} mutate={mutate} busy={busy} />}
          {section === 'menu' && <ManageMenu data={data} mutate={mutate} busy={busy} />}
          {section === 'categories' && <Categories store={data.store} mutate={mutate} busy={busy} />}
          {section === 'quotes' && <Quotes quotes={data.quotes} mutate={mutate} busy={busy} />}
          {section === 'payments' && <Payments data={data} />}
          {section === 'customers' && <Customers orders={data.orders} quotes={data.quotes} />}
          {section === 'deliveries' && <Deliveries orders={data.orders} mutate={mutate} busy={busy} />}
          {section === 'feedback' && <Feedback orders={data.orders} />}
          {section === 'settings' && (
            <BusinessSettings key={data.store.slug} store={data.store} mutate={mutate} busy={busy} />
          )}
        </section>
      </div>
    </main>
  )
}
function Overview({ data, mutate, busy }: { data: DashboardData; mutate: Mutation; busy: boolean }) {
  const { stats, store } = data
  const metrics = [
    [store.demo ? 'Sandbox and demo revenue' : 'Verified sandbox revenue', money(stats.revenue)],
    ['Completed orders', String(stats.completed)],
    ['Pending orders', String(stats.pending)],
    ['Avg. preparation', stats.preparation === null ? '—' : stats.preparation + ' min'],
    ['Customer satisfaction', stats.satisfaction === null ? '—' : stats.satisfaction + ' / 5'],
  ]
  return (
    <div className="stack">
      <div className="metric-grid">
        {metrics.map(([label, value]) => (
          <article className="panel" key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </article>
        ))}
      </div>
      <section className="panel stack">
        <div className="flex-row">
          <div>
            <h2>Incoming orders</h2>
            <p>{store.paused ? 'Your store is paused.' : 'Your store follows its configured opening hours.'}</p>
          </div>
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => mutate('/pause', 'PATCH', { paused: !store.paused })}
          >
            {store.paused ? 'Resume orders' : 'Pause orders'}
          </button>
        </div>
      </section>
      <section className="panel stack">
        <h2>Share your storefront</h2>
        <ShareStore slug={store.slug} />
      </section>
      <Link className="button primary fit" to="/dashboard/orders">
        <ChartNoAxesCombined size={18} /> Open order board
      </Link>
    </div>
  )
}
function ShareStore({ slug }: { slug: string }) {
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const url = adminLink(slug)
  async function download() {
    setBusy(true)
    setIssue('')
    try {
      const QR = await import('qrcode')
      const a = document.createElement('a')
      a.href = await QR.toDataURL(url, { width: 512, margin: 4 })
      a.download = slug + '-qr.png'
      a.click()
    } catch (e) {
      setIssue((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <CopyButton value={url} />
      <button type="button" className="button secondary fit" onClick={download} disabled={busy}>
        Download QR code
      </button>
      <ErrorNote message={issue} />
    </>
  )
}
function OrderBoard({ orders, mutate, busy }: { orders: Order[]; mutate: Mutation; busy: boolean }) {
  const [filter, setFilter] = useState('active')
  const visible = orders.filter(
    (o) =>
      filter === 'all' ||
      (filter === 'active'
        ? o.payment === 'verified' && !['completed', 'declined', 'cancelled'].includes(o.status)
        : filter === 'pending'
          ? o.payment === 'pending'
          : ['completed', 'declined', 'cancelled'].includes(o.status))
  )
  const groups =
    filter === 'active'
      ? ([
          ['Incoming', ['awaiting']],
          ['In progress', ['accepted', 'preparing']],
          ['Fulfilment', ['ready', 'dispatched', 'collected', 'delivered']],
        ] as const)
      : ([['Orders', []]] as const)
  return (
    <div className="stack">
      <div className="pills">
        {[
          ['active', 'Live'],
          ['pending', 'Awaiting payment'],
          ['closed', 'Closed'],
          ['all', 'All orders'],
        ].map(([key, label]) => (
          <button
            className={filter === key ? 'active' : ''}
            aria-pressed={filter === key}
            key={key}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={filter === 'active' ? 'order-board' : 'stack'}>
        {groups.map(([label, statuses]) => {
          const matching = visible.filter(
            (o) => statuses.length === 0 || (statuses as readonly string[]).includes(o.status)
          )
          return (
            <section className="order-column stack" key={label}>
              <h2>
                {label} <small>{matching.length}</small>
              </h2>
              {matching.length === 0 && <p className="muted">No orders here.</p>}
              {matching.map((o) => (
                <OrderCard order={o} key={o._id} mutate={mutate} busy={busy} />
              ))}
            </section>
          )
        })}
      </div>
    </div>
  )
}
function OrderCard({ order, mutate, busy }: { order: Order; mutate: Mutation; busy: boolean }) {
  const [eta, setEta] = useState(20)
  const [confirm, setConfirm] = useState('')
  return (
    <article className="panel stack order-card">
      <div className="flex-row">
        <strong>{order.ref}</strong>
        <span className="tag">{statusLabels[order.status]}</span>
      </div>
      <div>
        <h3>{order.customer.name}</h3>
        <small>{order.demoSeed ? 'Seeded demo order' : dateTime(order.createdAt)}</small>
      </div>
      <OrderItems order={order} />
      <p>
        {money(order.total)} · {order.fulfilment}
      </p>
      <small>
        {order.demoSeed
          ? 'Seeded payment'
          : order.payment === 'verified'
            ? 'Verified sandbox payment'
            : 'Awaiting sandbox payment'}
        {order.providerRef && ' · ' + order.providerRef}
      </small>
      {order.scheduled && <p>Scheduled {dateTime(order.scheduled)}</p>}
      {order.address && (
        <p>
          {order.area} · {order.address}
        </p>
      )}
      {order.eta && <p>Preparation estimate · {order.eta} min</p>}
      <p>{[order.customer.phone, order.customer.email].filter(Boolean).join(' · ')}</p>
      <div className="action-row">
        <a href={order.tracking} target="_blank" rel="noreferrer">
          Tracking link
        </a>
        {order.whatsappBusiness && (
          <a href={order.whatsappBusiness} target="_blank" rel="noreferrer">
            Business WhatsApp
          </a>
        )}
        {Object.entries(order.whatsappCustomer).map(
          ([status, href]) =>
            href && (
              <a key={status} href={href} target="_blank" rel="noreferrer">
                WhatsApp · {statusLabels[status]}
              </a>
            )
        )}
      </div>
      {order.next.includes('accepted') && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void mutate('/orders/' + order._id, 'PATCH', { status: 'accepted', eta })
          }}
        >
          <Field label="Estimated preparation (minutes)">
            <input
              type="number"
              required
              min="1"
              max="1440"
              value={eta}
              onChange={(e) => setEta(Number(e.target.value))}
            />
          </Field>
          <button className="button primary" disabled={busy}>
            Accept order
          </button>
        </form>
      )}
      <div className="action-row">
        {order.next
          .filter((s) => s !== 'accepted')
          .map((status) => (
            <button
              key={status}
              className="button secondary small"
              disabled={busy}
              onClick={() => {
                if (status === 'cancelled' || status === 'declined') setConfirm(status)
                else void mutate('/orders/' + order._id, 'PATCH', { status })
              }}
            >
              {statusLabels[status]}
            </button>
          ))}
      </div>
      {confirm && (
        <Modal title={confirm === 'declined' ? 'Decline order?' : 'Cancel order?'} close={() => setConfirm('')}>
          <p>Contact the customer about the sandbox payment after updating the order.</p>
          <button
            className="button primary"
            disabled={busy}
            onClick={async () => {
              if (await mutate('/orders/' + order._id, 'PATCH', { status: confirm })) setConfirm('')
            }}
          >
            Confirm {confirm === 'declined' ? 'decline' : 'cancellation'}
          </button>
        </Modal>
      )}
    </article>
  )
}
function Categories({ store, mutate, busy }: { store: Store; mutate: Mutation; busy: boolean }) {
  return (
    <form
      className="panel stack"
      key={store.categories.join('|')}
      onSubmit={(e) => {
        e.preventDefault()
        void mutate('/categories', 'PUT', {
          categories: list(String(new FormData(e.currentTarget).get('categories'))),
        })
      }}
    >
      <Field label="Category names, one per line in menu order">
        <textarea name="categories" rows={8} defaultValue={store.categories.join('\n')} />
      </Field>
      <button className="button primary fit" disabled={busy}>
        Save categories
      </button>
    </form>
  )
}
function ManageMenu({ data, mutate, busy }: { data: DashboardData; mutate: Mutation; busy: boolean }) {
  const [selected, setSelected] = useState<Product | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  return (
    <div className="stack">
      <div className="action-row">
        <button
          className="button primary"
          disabled={!data.store.categories.length}
          onClick={() => setSelected('new')}
        >
          Add product
        </button>
        {!data.store.categories.length && <Link to="/dashboard/categories">Create a menu category first</Link>}
      </div>
      {data.menu.length === 0 && <p>Your menu is empty.</p>}
      <div className="manage-grid">
        {data.menu.map((p) => (
          <article key={p._id} className="panel stack">
            <Picture src={p.image} alt="" className="manage-photo" />
            <div>
              <h3>{p.name}</h3>
              <p>
                {p.category} · {money(p.price)}
              </p>
            </div>
            <div className="action-row">
              <button className="button secondary small" onClick={() => setSelected(p)}>
                Edit
              </button>
              <button
                className="button secondary small"
                disabled={busy}
                onClick={() => mutate('/products/' + p._id, 'PUT', { ...p, available: !p.available })}
              >
                {p.available ? 'Mark unavailable' : 'Make available'}
              </button>
              <button className="text-button" onClick={() => setDeleting(p)}>
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      {deleting && (
        <Modal title={'Delete ' + deleting.name + '?'} close={() => setDeleting(null)}>
          <button
            className="button primary"
            disabled={busy}
            onClick={async () => {
              if (await mutate('/products/' + deleting._id, 'DELETE')) setDeleting(null)
            }}
          >
            Delete product
          </button>
        </Modal>
      )}
      {selected && (
        <ProductEditor
          product={selected === 'new' ? undefined : selected}
          categories={data.store.categories}
          close={() => setSelected(null)}
          mutate={mutate}
        />
      )}
    </div>
  )
}
function ProductEditor({
  product,
  categories,
  close,
  mutate,
}: {
  product?: Product
  categories: string[]
  close: () => void
  mutate: Mutation
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const data = new FormData(e.currentTarget)
      const file = data.get('image')
      const image =
        file instanceof File && file.size
          ? await upload('/manage/image', file, true)
          : data.has('removeImage')
            ? ''
            : product?.image || ''
      const body = {
        name: data.get('name'),
        category: data.get('category'),
        description: data.get('description'),
        price: fromRand(data.get('price')),
        image,
        available: data.has('available'),
        removals: list(String(data.get('removals'))),
        extras: fromPrices(String(data.get('extras'))),
        portions: fromPrices(String(data.get('portions'))),
      }
      if (await mutate('/products' + (product ? '/' + product._id : ''), product ? 'PUT' : 'POST', body))
        close()
      else setError('Could not save this product. Check the values and category.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={product ? 'Edit product' : 'Add product'} close={close}>
      <form className="stack" onSubmit={submit}>
        <Field label="Name">
          <input name="name" required defaultValue={product?.name} maxLength={160} />
        </Field>
        <Field label="Category">
          <select name="category" defaultValue={product?.category}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Description">
          <textarea name="description" maxLength={1000} defaultValue={product?.description} />
        </Field>
        <Field label="Base price (R)">
          <input
            name="price"
            type="number"
            min="0"
            max="100000"
            step=".01"
            required
            defaultValue={product ? product.price / 100 : ''}
          />
        </Field>
        <Field label="Product image">
          <input type="file" name="image" accept="image/png,image/jpeg,image/webp" />
        </Field>
        {product?.image && (
          <label className="check">
            <input type="checkbox" name="removeImage" /> Remove current image
          </label>
        )}
        <Field label="Removable ingredients, one per line">
          <textarea name="removals" defaultValue={product?.removals.join('\n')} />
        </Field>
        <Field label="Extras, one per line (name | price in R)">
          <textarea
            name="extras"
            placeholder="Extra cheese | 7.00"
            defaultValue={priceText(product?.extras || [])}
          />
        </Field>
        <Field label="Portions, one per line (name | additional price in R)">
          <textarea
            name="portions"
            placeholder="Regular | 0.00"
            defaultValue={priceText(product?.portions || [])}
          />
        </Field>
        <label className="check">
          <input name="available" type="checkbox" defaultChecked={product?.available ?? true} /> Available for
          ordering
        </label>
        <ErrorNote message={error} />
        <button className="button primary" disabled={busy}>
          Save product
        </button>
      </form>
    </Modal>
  )
}
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
function BusinessSettings({ store, mutate, busy }: { store: Store; mutate: Mutation; busy: boolean }) {
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setUploading(true)
    try {
      const data = new FormData(e.currentTarget)
      const hours = days.flatMap((_, day) =>
        data.has('day' + day) ? [{ day, open: data.get('open' + day), close: data.get('close' + day) }] : []
      )
      const file = data.get('logo')
      const logo =
        file instanceof File && file.size
          ? await upload('/manage/image', file, true)
          : data.has('removeLogo')
            ? ''
            : store.logo
      await mutate('/settings', 'PATCH', {
        ...store,
        ...Object.fromEntries(
          ['name', 'slug', 'category', 'address', 'phone', 'whatsapp'].map((k) => [k, data.get(k)])
        ),
        logo,
        hours,
        collection: data.has('collection'),
        delivery: data.has('delivery'),
        areas: fromPrices(String(data.get('areas'))),
      })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setUploading(false)
    }
  }
  return (
    <div className="stack">
      <form className="panel stack" onSubmit={submit}>
        <h2>Storefront details</h2>
        <div className="form-grid">
          <Field label="Business name">
            <input name="name" required defaultValue={store.name} maxLength={160} />
          </Field>
          <Field label="Store URL slug">
            <input
              name="slug"
              required
              readOnly={store.demo}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              maxLength={64}
              defaultValue={store.slug}
            />
          </Field>
        </div>
        <Field label="Business category">
          <input name="category" required defaultValue={store.category} maxLength={160} />
        </Field>
        <Field label="Logo">
          <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" />
        </Field>
        {store.logo && (
          <label className="check">
            <input type="checkbox" name="removeLogo" /> Remove current logo
          </label>
        )}
        <div className="form-grid">
          <Field label="Contact number">
            <input name="phone" type="tel" defaultValue={store.phone} />
          </Field>
          <Field label="WhatsApp number">
            <input name="whatsapp" type="tel" defaultValue={store.whatsapp} />
          </Field>
        </div>
        <Field label="Business address">
          <input name="address" defaultValue={store.address} maxLength={160} />
        </Field>
        <fieldset>
          <legend>Operating hours (South African time)</legend>
          <p>Tick the days you open. Matching start and end times mean 24 hours.</p>
          {days.map((name, day) => {
            const configured = store.hours.find((h) => h.day === day)
            return (
              <div className="hour-row" key={day}>
                <label className="check">
                  <input type="checkbox" name={'day' + day} defaultChecked={!!configured} />
                  {name}
                </label>
                <input
                  aria-label={name + ' opening time'}
                  type="time"
                  name={'open' + day}
                  defaultValue={configured?.open || '09:00'}
                  required
                />
                <input
                  aria-label={name + ' closing time'}
                  type="time"
                  name={'close' + day}
                  defaultValue={configured?.close || '17:00'}
                  required
                />
              </div>
            )
          })}
        </fieldset>
        <label className="check">
          <input type="checkbox" name="collection" defaultChecked={store.collection} /> Offer collection
        </label>
        <label className="check">
          <input type="checkbox" name="delivery" defaultChecked={store.delivery} /> Offer local delivery
        </label>
        <Field label="Delivery areas, one per line (area | fee in R)">
          <textarea name="areas" defaultValue={priceText(store.areas)} placeholder="Soweto | 25.00" />
        </Field>
        <ErrorNote message={error} />
        <button className="button primary fit" disabled={busy || uploading}>
          Save business settings
        </button>
      </form>
      <section className="panel stack">
        <h2>Share your storefront</h2>
        <ShareStore slug={store.slug} />
      </section>
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget
          if (await mutate('/payment', 'PUT', Object.fromEntries(new FormData(form)))) form.reset()
        }}
      >
        <h2>PayFast sandbox</h2>
        <p>
          {store.paymentReady
            ? 'Sandbox credentials are configured.'
            : 'Add sandbox merchant credentials to enable checkout.'}
        </p>
        <div className="form-grid">
          <Field label="Merchant ID">
            <input name="merchant_id" required inputMode="numeric" />
          </Field>
          <Field label="Merchant key">
            <input type="password" autoComplete="off" name="merchant_key" required />
          </Field>
        </div>
        <Field label="Sandbox passphrase">
          <input name="passphrase" type="password" autoComplete="off" required />
        </Field>
        <button className="button primary fit" disabled={busy}>
          Save payment configuration
        </button>
      </form>
    </div>
  )
}
function Quotes({ quotes, mutate, busy }: { quotes: Quote[]; mutate: Mutation; busy: boolean }) {
  return (
    <div className="stack">
      {!quotes.length && <p>No quotation requests yet.</p>}
      {quotes.map((q) => (
        <article className="panel stack" key={q._id}>
          <div className="flex-row">
            <h2>{q.customer.name}</h2>
            <span className="tag">{q.state}</span>
          </div>
          <p>{q.specifications}</p>
          <p>{[q.flavour, q.size, q.dietary, q.inscription].filter(Boolean).join(' · ')}</p>
          <p>
            Required {q.date} · Budget {money(q.budget)} · {q.fulfilment} {q.details}
          </p>
          <p>{[q.customer.phone, q.customer.email].filter(Boolean).join(' · ')}</p>
          {q.images.length > 0 && (
            <div className="action-row">
              {q.images.map((image, index) => (
                <QuoteImage key={image} id={image.split('/').at(-1) || ''} index={index} />
              ))}
            </div>
          )}
          {q.offer && (
            <>
              <p>
                Quote {money(q.offer.total)} · Deposit {money(q.offer.deposit)} · Outstanding{' '}
                {money(q.offer.total - q.paid)}
              </p>
              <CopyButton value={q.link} label="Copy quotation link" />
            </>
          )}
          {q.state !== 'accepted' && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                void mutate('/quotes/' + q._id, 'PUT', {
                  total: fromRand(data.get('total')),
                  deposit: fromRand(data.get('deposit')),
                  notes: data.get('notes'),
                })
              }}
            >
              <div className="form-grid">
                <Field label="Total (R)">
                  <input
                    name="total"
                    type="number"
                    step=".01"
                    min="5"
                    max="100000"
                    required
                    defaultValue={q.offer ? q.offer.total / 100 : undefined}
                  />
                </Field>
                <Field label="Deposit (R)">
                  <input
                    name="deposit"
                    type="number"
                    step=".01"
                    min="0"
                    max="100000"
                    defaultValue={(q.offer?.deposit || 0) / 100}
                  />
                </Field>
              </div>
              <Field label="Quotation notes">
                <textarea name="notes" maxLength={1000} defaultValue={q.offer?.notes} />
              </Field>
              <button className="button primary fit" disabled={busy}>
                Save quotation
              </button>
            </form>
          )}
        </article>
      ))}
    </div>
  )
}
function QuoteImage({ id, index }: { id: string; index: number }) {
  const [message, setMessage] = useState('')
  return (
    <>
      <button
        className="button secondary small"
        onClick={async () => {
          const opened = window.open('about:blank', '_blank')
          if (opened) opened.opener = null
          try {
            const response = await fetch(origin + '/api/manage/quote-image/' + id, {
              headers: { Authorization: 'Bearer ' + session() },
            })
            if (!response.ok) throw Error('Unable to open the reference image.')
            const url = URL.createObjectURL(await response.blob())
            if (opened) opened.location.href = url
            else {
              const a = document.createElement('a')
              a.href = url
              a.download = 'reference-' + (index + 1) + '.webp'
              a.click()
            }
            window.setTimeout(() => URL.revokeObjectURL(url), 60000)
          } catch (e) {
            opened?.close()
            setMessage((e as Error).message)
          }
        }}
      >
        Reference image {index + 1}
      </button>
      <ErrorNote message={message} />
    </>
  )
}
function DataTable({ headers, rows, empty }: { headers: string[]; rows: ReactNode[][]; empty: string }) {
  return rows.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p>{empty}</p>
  )
}
function Payments({ data }: { data: DashboardData }) {
  return (
    <div className="stack">
      <p className="notice">PayFast sandbox activity. Seeded records have the reference DEMO-SEED.</p>
      <DataTable
        headers={['Order', 'Date', 'Type', 'Status', 'Amount', 'PayFast reference']}
        rows={data.payments.map((o) => [
          o.ref,
          dateTime(o.createdAt),
          o.kind,
          o.payment,
          money(o.total),
          o.providerRef || '—',
        ])}
        empty="No payments yet."
      />
    </div>
  )
}
function Customers({ orders, quotes }: { orders: Order[]; quotes: Quote[] }) {
  const customers = new Map<string, { name: string; email: string; phone: string; orders: number }>()
  for (const item of [...orders, ...quotes]) {
    const key = item.customer.phone.replace(/\D/g, '') || item.customer.name
    const old = customers.get(key)
    customers.set(key, { ...item.customer, orders: (old?.orders || 0) + ('ref' in item ? 1 : 0) })
  }
  return (
    <DataTable
      headers={['Name', 'Phone', 'Email', 'Orders']}
      rows={[...customers.values()].map((c) => [c.name, c.phone, c.email, c.orders])}
      empty="No customer records yet."
    />
  )
}
function Deliveries({ orders, mutate, busy }: { orders: Order[]; mutate: Mutation; busy: boolean }) {
  const deliveries = orders.filter((o) => o.fulfilment === 'delivery' && o.payment === 'verified')
  const [assignment, setAssignment] = useState<Order | null>(null)
  const active = ['awaiting', 'accepted', 'preparing', 'dispatched']
  return (
    <div className="stack">
      <DataTable
        headers={['Order', 'Customer', 'Address', 'Status', 'Courier', 'Map']}
        rows={deliveries.map((o) => [
          o.ref,
          o.customer.name,
          [o.address, o.area].filter(Boolean).join(', '),
          statusLabels[o.status],
          <div className="stack">
            <span>
              {o.deliveryAssignment
                ? [o.deliveryAssignment.courier, o.deliveryAssignment.transport].filter(Boolean).join(' · ')
                : 'Unassigned'}
            </span>
            {active.includes(o.status) && (
              <button className="text-button" onClick={() => setAssignment(o)}>
                Assign courier
              </button>
            )}
          </div>,
          <a
            target="_blank"
            rel="noreferrer"
            href={
              'https://www.google.com/maps/dir/?api=1&destination=' +
              encodeURIComponent(o.address + ', ' + o.area + ', South Africa')
            }
          >
            Directions
          </a>,
        ])}
        empty="No verified delivery orders yet."
      />
      {assignment && (
        <Modal title={'Assign delivery · ' + assignment.ref} close={() => setAssignment(null)}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if (
                await mutate(
                  '/deliveries/' + assignment._id,
                  'PATCH',
                  Object.fromEntries(new FormData(e.currentTarget))
                )
              )
                setAssignment(null)
            }}
          >
            <Field label="Courier name">
              <input name="courier" maxLength={160} defaultValue={assignment.deliveryAssignment?.courier} />
            </Field>
            <Field label="Transport">
              <select name="transport" defaultValue={assignment.deliveryAssignment?.transport || 'bicycle'}>
                <option value="bicycle">Bicycle</option>
                <option value="motorcycle">Motorcycle</option>
                <option value="vehicle">Vehicle</option>
                <option value="walking">Walking</option>
              </select>
            </Field>
            <button className="button primary" disabled={busy}>
              Save assignment
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
function Feedback({ orders }: { orders: Order[] }) {
  return (
    <DataTable
      headers={['Order', ...Object.values(ratingLabels)]}
      rows={orders.flatMap((o) =>
        o.feedback
          ? [
              [
                o.ref,
                ...(Object.keys(ratingLabels) as (keyof typeof ratingLabels)[]).map(
                  (key) => o.feedback?.[key] + ' / 5'
                ),
              ],
            ]
          : []
      )}
      empty="No feedback yet."
    />
  )
}
