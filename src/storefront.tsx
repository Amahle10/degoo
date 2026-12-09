import { ArrowRight, Clock3, MapPin, Minus, Plus, Search, ShoppingBag } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, pay, upload, useLive, useResource } from './api'
import {
  dateTime,
  money,
  ratingLabels,
  statusLabels,
  type Customer,
  type Item,
  type Order,
  type PaymentForm,
  type Product,
  type Quote,
  type Rating,
  type Store,
} from './model'
import { BackLink, CopyButton, ErrorNote, Field, Loading, Modal, Picture } from './ui'

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
function Powered() {
  return (
    <footer className="powered">
      <Link to="/">
        Powered by <strong>degoo.</strong>
      </Link>
    </footer>
  )
}
function customerFrom(form: FormData): Customer {
  return {
    name: String(form.get('name')),
    phone: String(form.get('phone')),
    email: String(form.get('email') || ''),
  }
}
function CustomerFields() {
  return (
    <>
      <Field label="Name">
        <input name="name" autoComplete="name" required maxLength={160} />
      </Field>
      <div className="form-grid">
        <Field label="Phone number">
          <input name="phone" type="tel" autoComplete="tel" required maxLength={20} />
        </Field>
        <Field label="Email (optional)">
          <input name="email" type="email" autoComplete="email" />
        </Field>
      </div>
    </>
  )
}
function unit(product: Product, item: Item) {
  return (
    product.price +
    (product.portions.find((v) => v.name === item.portion)?.price || 0) +
    product.extras.filter((v) => item.extras.includes(v.name)).reduce((a, b) => a + b.price, 0)
  )
}
function EditItem({ product, close, add }: { product: Product; close: () => void; add: (item: Item) => void }) {
  const [item, setItem] = useState<Item>({
    product: product._id,
    quantity: 1,
    portion: product.portions[0]?.name || '',
    removals: [],
    extras: [],
    instructions: '',
  })
  function toggle(key: 'extras' | 'removals', value: string) {
    setItem((previous) => ({
      ...previous,
      [key]: previous[key].includes(value)
        ? previous[key].filter((v) => v !== value)
        : [...previous[key], value],
    }))
  }
  return (
    <Modal title={product.name} close={close}>
      <div className="stack">
        <p>{product.description}</p>
        {product.portions.length > 0 && (
          <Field label="Portion size">
            <select value={item.portion} onChange={(e) => setItem({ ...item, portion: e.target.value })}>
              {product.portions.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                  {p.price ? ' (+' + money(p.price) + ')' : ''}
                </option>
              ))}
            </select>
          </Field>
        )}
        {product.removals.length > 0 && (
          <fieldset>
            <legend>Remove ingredients</legend>
            {product.removals.map((name) => (
              <label className="check" key={name}>
                <input
                  type="checkbox"
                  checked={item.removals.includes(name)}
                  onChange={() => toggle('removals', name)}
                />
                {name}
              </label>
            ))}
          </fieldset>
        )}
        {product.extras.length > 0 && (
          <fieldset>
            <legend>Add ingredients and extras</legend>
            {product.extras.map((extra) => (
              <label className="check" key={extra.name}>
                <input
                  type="checkbox"
                  checked={item.extras.includes(extra.name)}
                  onChange={() => toggle('extras', extra.name)}
                />
                {extra.name} {extra.price ? '+' + money(extra.price) : '· Free'}
              </label>
            ))}
          </fieldset>
        )}
        <Field label="Special instructions">
          <textarea
            value={item.instructions}
            maxLength={1000}
            onChange={(e) => setItem({ ...item, instructions: e.target.value })}
          />
        </Field>
        <div className="flex-row">
          <div className="quantity">
            <button
              className="icon-button"
              type="button"
              aria-label="Decrease quantity"
              disabled={item.quantity === 1}
              onClick={() => setItem({ ...item, quantity: item.quantity - 1 })}
            >
              <Minus size={17} />
            </button>
            <strong>{item.quantity}</strong>
            <button
              className="icon-button"
              type="button"
              aria-label="Increase quantity"
              disabled={item.quantity === 30}
              onClick={() => setItem({ ...item, quantity: item.quantity + 1 })}
            >
              <Plus size={17} />
            </button>
          </div>
          <button className="button primary" onClick={() => add(item)}>
            Add to basket · {money(unit(product, item) * item.quantity)}
          </button>
        </div>
      </div>
    </Modal>
  )
}
export function Storefront() {
  const { slug = '' } = useParams()
  return <StoreView key={slug} slug={slug} />
}
function StoreView({ slug }: { slug: string }) {
  const { state } = useLocation()
  const section = state?.dashboardSection
  const dashboard = typeof section === 'string' && /^[a-z-]+$/.test(section)
  const returnLink = dashboard ? (
    <BackLink to={'/dashboard/' + section}>Back to dashboard</BackLink>
  ) : (
    <BackLink />
  )
  const { data, error, reload } = useResource<{ store: Store; products: Product[]; paymentReady: boolean }>(
    '/stores/' + encodeURIComponent(slug)
  )
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [edit, setEdit] = useState<Product | null>(null)
  const [basket, setBasket] = useState<Item[]>([])
  const [show, setShow] = useState<'basket' | 'quote' | null>(null)
  if (error && !data)
    return (
      <main className="shell page-pad stack">
        {returnLink}
        <ErrorNote message={error} />
        <button className="button secondary" onClick={reload}>
          Try again
        </button>
      </main>
    )
  if (!data)
    return (
      <main className="shell page-pad">
        {returnLink}
        <Loading />
      </main>
    )
  const { store, products, paymentReady } = data
  const menu = products.filter(
    (p) =>
      (!category || p.category === category) &&
      [p.name, p.description, p.category].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  )
  const total = basket.reduce((sum, item) => {
    const p = products.find((p) => p._id === item.product)
    return sum + (p ? unit(p, item) * item.quantity : 0)
  }, 0)
  return (
    <>
      <main className="store-page">
        <nav className="shell storefront-nav" aria-label="Store navigation">
          {returnLink}
        </nav>
        <div className="store-banner">
          <div className="shell">
            <div className="store identity">
              <div className="store-avatar">
                {store.logo ? (
                  <Picture src={store.logo} alt="" />
                ) : (
                  store.name
                    .split(' ')
                    .slice(0, 2)
                    .map((v) => v[0])
                    .join('')
                )}
              </div>
              <div>
                {store.demo && <span className="kicker">DEMONSTRATION STOREFRONT</span>}
                <h1>{store.name}</h1>
                <div className="store-meta">
                  <span>
                    <Clock3 size={16} />{' '}
                    {store.paused ? 'Orders paused' : store.open ? 'Open now' : 'Closed now'}
                  </span>
                  {store.address && (
                    <span>
                      <MapPin size={16} /> {store.address}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button className="button lime" onClick={() => setShow('basket')}>
              <ShoppingBag size={19} /> Basket ({basket.reduce((sum, i) => sum + i.quantity, 0)})
            </button>
          </div>
        </div>
        <div className="shell page-pad">
          <div className="section-intro storefront-intro">
            <div>
              <h2>Menu</h2>
              <p>
                {[store.collection && 'Collection', store.delivery && 'Local delivery']
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <button className="button secondary" onClick={() => setShow('quote')}>
              Request a quotation <ArrowRight size={17} />
            </button>
          </div>
          <details className="hours">
            <summary>Opening hours</summary>
            {store.hours.length === 0 ? (
              <p>Hours have not been set.</p>
            ) : (
              <ul>
                {[...store.hours]
                  .sort((a, b) => a.day - b.day)
                  .map((h) => (
                    <li key={h.day}>
                      {days[h.day]} · {h.open === h.close ? '24 hours' : h.open + '–' + h.close}
                    </li>
                  ))}
              </ul>
            )}
          </details>
          <label className="search">
            <Search size={19} />
            <input
              placeholder="Search the menu"
              aria-label="Search the menu"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="pills" aria-label="Menu categories">
            {['', ...store.categories].map((c) => (
              <button
                className={category === c ? 'active' : ''}
                aria-pressed={category === c}
                key={c}
                onClick={() => setCategory(c)}
              >
                {c || 'All items'}
              </button>
            ))}
          </div>
          {menu.length === 0 && <p>No menu items match your selection.</p>}
          <div className="product-grid">
            {menu.map((p) => (
              <article className="product-card" key={p._id}>
                <Picture src={p.image} alt={p.name} className="product-image" />
                <div>
                  <span className="kicker">{p.category}</span>
                  <h3>{p.name}</h3>
                  <p>{p.description}</p>
                  <div className="flex-row">
                    <strong>{money(p.price)}</strong>
                    <button
                      className="button secondary small"
                      onClick={() => setEdit(p)}
                      disabled={!p.available}
                    >
                      {p.available ? 'Customise' : 'Unavailable'} {p.available && <Plus size={16} />}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </main>
      <Powered />
      {edit && (
        <EditItem
          product={edit}
          close={() => setEdit(null)}
          add={(item) => {
            setBasket([...basket, item])
            setEdit(null)
          }}
        />
      )}
      {show === 'basket' && (
        <Basket
          store={store}
          basket={basket}
          products={products}
          total={total}
          paymentReady={paymentReady}
          remove={(index) => setBasket(basket.filter((_, i) => i !== index))}
          close={() => setShow(null)}
        />
      )}
      {show === 'quote' && <QuoteRequest store={store} close={() => setShow(null)} />}
    </>
  )
}
function Basket({
  store,
  basket,
  products,
  total,
  paymentReady,
  remove,
  close,
}: {
  store: Store
  basket: Item[]
  products: Product[]
  total: number
  paymentReady: boolean
  remove: (i: number) => void
  close: () => void
}) {
  const [method, setMethod] = useState(store.collection ? 'collection' : 'delivery')
  const [area, setArea] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [created, setCreated] = useState<{ tracking: string; ref: string; form: PaymentForm } | null>(null)
  const fee = method === 'delivery' ? store.areas.find((a) => a.name === area)?.price || 0 : 0
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    setSubmitting(true)
    setError('')
    try {
      const local = String(data.get('scheduled') || '')
      const result = await api<{ tracking: string; ref: string; form: PaymentForm }>(
        '/stores/' + store.slug + '/checkout',
        {
          method: 'POST',
          data: {
            items: basket,
            customer: customerFrom(data),
            fulfilment: method,
            address: method === 'delivery' ? String(data.get('address')) : '',
            area: method === 'delivery' ? area : '',
            scheduled: local ? new Date(local + ':00+02:00').toISOString() : '',
          },
        }
      )
      setCreated(result)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <Modal title={created ? 'Continue to PayFast' : 'Your basket'} close={close}>
      {created ? (
        <div className="stack">
          <p>
            Order {created.ref} is awaiting sandbox payment. Save your private tracking link before continuing.
          </p>
          <div className="flex-row">
            <span>Confirmed order total</span>
            <strong>{money(Math.round(Number(created.form.fields.amount) * 100))}</strong>
          </div>
          <CopyButton value={window.location.origin + '/track/' + created.tracking} />
          <button className="button primary" onClick={() => pay(created.form)}>
            Continue to PayFast sandbox <ArrowRight size={18} />
          </button>
          <div className="action-row">
            <Link to={'/track/' + created.tracking}>Open order tracking</Link>
            <button type="button" className="button secondary small" onClick={close}>
              Back to menu
            </button>
          </div>
        </div>
      ) : basket.length === 0 ? (
        <p>Your basket is empty.</p>
      ) : (
        <form className="stack" onSubmit={submit}>
          <div className="basket-items">
            {basket.map((item, i) => {
              const p = products.find((p) => p._id === item.product)
              return (
                <div className="flex-row" key={i}>
                  <span>
                    <strong>
                      {item.quantity} × {p?.name || 'Unavailable item'}
                    </strong>
                    <small>
                      {[item.portion, ...item.removals.map((x) => 'No ' + x), ...item.extras, item.instructions]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  <button className="text-button" type="button" onClick={() => remove(i)}>
                    Remove
                  </button>
                </div>
              )
            })}
          </div>
          <CustomerFields />
          <Field label="Fulfilment">
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              {store.collection && <option value="collection">Collection</option>}
              {store.delivery && <option value="delivery">Delivery</option>}
            </select>
          </Field>
          {method === 'delivery' && (
            <>
              <Field label="Delivery area">
                <select required value={area} onChange={(e) => setArea(e.target.value)}>
                  <option value="">Select an area</option>
                  {store.areas.map((area) => (
                    <option key={area.name} value={area.name}>
                      {area.name} · {money(area.price)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Delivery address">
                <textarea required name="address" maxLength={1000} />
              </Field>
            </>
          )}
          <Field label="Schedule for later (South African time, optional)">
            <input type="datetime-local" name="scheduled" />
          </Field>
          <div className="flex-row">
            <span>Estimated total{fee > 0 && ' including ' + money(fee) + ' delivery'}</span>
            <strong>{money(total + fee)}</strong>
          </div>
          <p className="notice">
            {paymentReady
              ? 'PayFast sandbox checkout uses test payments.'
              : 'Sandbox checkout is unavailable until the business configures PayFast.'}
          </p>
          <ErrorNote message={error} />
          <button
            className="button primary"
            disabled={submitting || !paymentReady || store.paused || (!store.collection && !store.delivery)}
          >
            {submitting ? 'Checking basket…' : 'Review and pay'} <ArrowRight size={18} />
          </button>
        </form>
      )}
    </Modal>
  )
}
function QuoteRequest({ store, close }: { store: Store; close: () => void }) {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const data = new FormData(e.currentTarget)
    try {
      const files = data.getAll('images').filter((v): v is File => v instanceof File && v.size > 0)
      if (files.length > 4) throw Error('Choose up to four reference images.')
      const images = await Promise.all(
        files.map((file) => upload('/stores/' + store.slug + '/quote-image', file))
      )
      const fields = [
        'specifications',
        'flavour',
        'size',
        'dietary',
        'inscription',
        'date',
        'fulfilment',
        'details',
      ]
      const result = await api<{ token: string }>('/stores/' + store.slug + '/quotes', {
        method: 'POST',
        data: {
          ...Object.fromEntries(fields.map((k) => [k, String(data.get(k) || '')])),
          customer: customerFrom(data),
          budget: Math.round(Number(data.get('budget')) * 100),
          images,
        },
      })
      navigate('/quote/' + result.token)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="Request a quotation" close={close}>
      <form className="stack" onSubmit={submit}>
        <CustomerFields />
        <Field label="Product specifications">
          <textarea name="specifications" required maxLength={1000} />
        </Field>
        <div className="form-grid">
          <Field label="Flavour">
            <input name="flavour" maxLength={160} />
          </Field>
          <Field label="Size">
            <input name="size" maxLength={160} />
          </Field>
        </div>
        <Field label="Dietary requirements">
          <textarea name="dietary" maxLength={1000} />
        </Field>
        <Field label="Personalised inscription">
          <input name="inscription" maxLength={1000} />
        </Field>
        <Field label="Reference images (up to four)">
          <input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple />
        </Field>
        <div className="form-grid">
          <Field label="Budget (R)">
            <input type="number" min="0" max="100000" step="0.01" name="budget" />
          </Field>
          <Field label="Required date">
            <input type="date" name="date" required />
          </Field>
        </div>
        <Field label="Fulfilment">
          <select name="fulfilment">
            {store.collection && <option value="collection">Collection</option>}
            {store.delivery && <option value="delivery">Delivery</option>}
          </select>
        </Field>
        <Field label="Collection or delivery details">
          <textarea name="details" maxLength={1000} />
        </Field>
        <ErrorNote message={error} />
        <button className="button primary" disabled={busy || (!store.collection && !store.delivery)}>
          {busy ? 'Submitting…' : 'Send quotation request'}
        </button>
      </form>
    </Modal>
  )
}
export function Tracking() {
  const { token = '' } = useParams()
  const { data, error, reload } = useResource<Order>('/track/' + encodeURIComponent(token))
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  useLive('order', reload, token)
  async function feedback(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setIssue('')
    const form = new FormData(e.currentTarget)
    const values = Object.fromEntries(Object.keys(ratingLabels).map((k) => [k, Number(form.get(k))])) as Rating
    try {
      await api('/track/' + token + '/feedback', { method: 'POST', data: values })
      reload()
    } catch (e) {
      setIssue((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (!data)
    return (
      <main className="narrow page-pad stack">
        <BackLink />
        {error ? <ErrorNote message={error} /> : <Loading />}
      </main>
    )
  return (
    <>
      <main className="narrow page-pad stack">
        <BackLink to={'/store/' + data.slug}>Back to {data.store}</BackLink>
        <section className="panel stack">
          <span className="kicker">PRIVATE ORDER TRACKING</span>
          <h1>{statusLabels[data.status]}</h1>
          <p>
            {data.ref} · {data.fulfilment} · {money(data.total)}
          </p>
          <p className="notice">
            {data.demoSeed
              ? 'Seeded demonstration order'
              : data.payment === 'verified'
                ? 'PayFast sandbox payment verified'
                : 'Awaiting verified PayFast sandbox payment'}
          </p>
          {data.eta && <p>Estimated preparation time · {data.eta} minutes</p>}
          {data.scheduled && <p>Scheduled for {dateTime(data.scheduled)}</p>}
          <p>{data.fulfilment === 'delivery' ? data.address : data.collectionAddress}</p>
          <OrderItems order={data} />
          <ol className="timeline">
            {data.history.map((entry, index) => (
              <li key={index}>
                <strong>{statusLabels[entry.status]}</strong>
                <small>{dateTime(entry.at)}</small>
              </li>
            ))}
          </ol>
        </section>
        {data.status === 'completed' && (
          <section className="panel stack">
            <h2>How was your order?</h2>
            {data.feedback ? (
              <p>Thank you for sharing your feedback.</p>
            ) : (
              <form className="stack" onSubmit={feedback}>
                {Object.entries(ratingLabels).map(([key, label]) => (
                  <Field key={key} label={label}>
                    <select name={key} defaultValue="" required>
                      <option value="" disabled>
                        Select a rating
                      </option>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option value={n} key={n}>
                          {n} / 5
                        </option>
                      ))}
                    </select>
                  </Field>
                ))}
                <ErrorNote message={issue} />
                <button className="button primary" disabled={busy}>
                  Submit feedback
                </button>
              </form>
            )}
          </section>
        )}
      </main>
      <Powered />
    </>
  )
}
export function OrderItems({ order }: { order: Order }) {
  return (
    <ul className="order-items">
      {order.items.map((item, i) => (
        <li key={i}>
          <strong>
            {item.quantity} × {item.name}
          </strong>
          <small>
            {[
              item.portion,
              ...item.removals.map((x) => 'No ' + x),
              ...item.extras.map((e) => 'Add ' + e.name + ' (' + money(e.price) + ')'),
              item.instructions,
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </li>
      ))}
    </ul>
  )
}
export function QuotePage() {
  const { token = '' } = useParams()
  const { data, error, reload } = useResource<Quote & { slug: string }>('/quote/' + encodeURIComponent(token))
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  async function act(action: 'accept' | 'pay') {
    setBusy(true)
    setIssue('')
    try {
      const result = await api<{ form?: PaymentForm }>('/quote/' + token + '/' + action, {
        method: 'POST',
        data: action === 'accept' ? { revision: data?.offer?.revision } : {},
      })
      if (result.form) pay(result.form)
      else reload()
    } catch (e) {
      setIssue((e as Error).message)
      reload()
    } finally {
      setBusy(false)
    }
  }
  if (!data)
    return (
      <main className="narrow page-pad stack">
        <BackLink />
        {error ? <ErrorNote message={error} /> : <Loading />}
      </main>
    )
  const offer = data.offer
  return (
    <>
      <main className="narrow page-pad stack">
        <BackLink to={'/store/' + data.slug}>Back to {data.store}</BackLink>
        <section className="panel stack">
          <span className="kicker">{data.store}</span>
          <h1>Private quotation</h1>
          <p>{data.specifications}</p>
          <p>Required by {data.date}</p>
          <CopyButton label="Copy private link" value={window.location.href} />
          {!offer ? (
            <p className="notice">Request received. Save this link to check for your quotation.</p>
          ) : (
            <>
              <p>
                Quoted total · <strong>{money(offer.total)}</strong>
              </p>
              {offer.notes && <p>{offer.notes}</p>}
              {offer.deposit > 0 && <p>Deposit · {money(offer.deposit)}</p>}
              {data.state === 'offered' && (
                <button disabled={busy} className="button primary" onClick={() => act('accept')}>
                  Accept quotation
                </button>
              )}
              {data.state === 'accepted' && (
                <>
                  <p>Verified sandbox payments · {money(data.paid)}</p>
                  <p>Outstanding balance · {money(offer.total - data.paid)}</p>
                  {offer.total > data.paid && (
                    <button disabled={busy} className="button primary" onClick={() => act('pay')}>
                      {data.paid ? 'Pay balance' : offer.deposit ? 'Pay deposit' : 'Pay quote'} via PayFast
                      sandbox
                    </button>
                  )}
                </>
              )}
              <button className="button secondary" disabled={busy} onClick={reload}>
                Refresh payment status
              </button>
            </>
          )}
          <ErrorNote message={issue} />
        </section>
      </main>
      <Powered />
    </>
  )
}
