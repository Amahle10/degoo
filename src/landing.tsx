import {
  Bike,
  ClipboardList,
  Menu,
  MessageCircle,
  QrCode,
  ShoppingBag,
  Store,
  WalletCards,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Wordmark } from './ui'
import './landing.css'

const capabilities = [
  {
    icon: Store,
    title: 'Your own storefront',
    text: 'A branded ordering page with a link and QR code you can share anywhere.',
  },
  {
    icon: ShoppingBag,
    title: 'Orders in one place',
    text: 'Customers pick, customise and pay online. You manage every order from one screen.',
  },
  {
    icon: WalletCards,
    title: 'Secure online payments',
    text: 'PayFast handles checkout while Degoo keeps payment and order statuses in sync.',
  },
  {
    icon: MessageCircle,
    title: 'Updates on WhatsApp',
    text: 'Send order confirmations, preparation times and tracking links in one tap.',
  },
  {
    icon: Bike,
    title: 'Local delivery',
    text: 'Set your own areas and fees. Customers choose delivery or collection.',
  },
  {
    icon: ClipboardList,
    title: 'Custom quotations',
    text: 'Collect details for bespoke orders and send a private quote with a deposit option.',
  },
]

const steps = [
  { title: 'Create your store', text: 'Add your branding, menu, prices and opening hours.' },
  { title: 'Share your link', text: 'Send it on WhatsApp, put it in your bio or print the QR code.' },
  { title: 'Take orders', text: 'Accept orders, set preparation times and keep customers updated.' },
]

export function Landing() {
  const [menu, setMenu] = useState(false)
  const close = () => setMenu(false)

  return (
    <div className="ld">
      <header className="ld-header">
        <div className="ld-wrap ld-header-inner">
          <Wordmark />
          <button
            className="ld-menu-btn"
            type="button"
            aria-label={menu ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menu}
            aria-controls="ld-nav"
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X size={22} /> : <Menu size={22} />}
          </button>
          <div id="ld-nav" className={menu ? 'ld-nav open' : 'ld-nav'}>
            <nav aria-label="Main navigation">
              <a href="#features" onClick={close}>
                Features
              </a>
              <a href="#how-it-works" onClick={close}>
                How it works
              </a>
              <Link to="/store/the-kota-spot" onClick={close}>
                Demo store
              </Link>
            </nav>
            <div className="ld-nav-actions">
              <Link className="ld-link" to="/login" onClick={close}>
                Log in
              </Link>
              <Link className="ld-btn ld-btn-sun ld-btn-sm" to="/register" onClick={close}>
                Get started
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main>
        <section className="ld-hero">
          <div className="ld-wrap ld-hero-grid">
            <div className="ld-hero-copy">
              <div className="ld-lede-tag">
                <p>
                  <span className="ld-dot" /> Built for local food businesses
                </p>
                <div className="ld-ride" aria-hidden="true">
                  <div className="ld-bike">
                    <span className="ld-puff" />
                    <span className="ld-puff" />
                    <span className="ld-puff" />
                    <span className="ld-puff" />
                    <svg
                      viewBox="0 0 72 44"
                      width="72"
                      height="44"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect className="ld-delivery-box" x="6" y="10" width="16" height="12" rx="2" />
                      <path d="M6 23 H24 M14 32 L25 21 L34 32 H14 M25 21 H50 L34 32 M56 32 L49 17 L52 14 H57 M22 20 H29" />
                      <g className="ld-rider">
                        <circle cx="42" cy="6.5" r="4" fill="currentColor" stroke="none" />
                        <path d="M30 20 Q33 14 38 12 L44 17 L52 14" strokeWidth="3" />
                        <path d="M30 20 L36 25 L32 31 H36" strokeWidth="3" />
                        <path d="M30 20 L27 27 L30 34 H34" strokeWidth="2.2" opacity="0.8" />
                      </g>
                      <g className="ld-wheel">
                        <circle cx="14" cy="32" r="9" />
                        <path d="M14 23 V41 M5 32 H23" strokeWidth="1.6" />
                      </g>
                      <g className="ld-wheel">
                        <circle cx="56" cy="32" r="9" />
                        <path d="M56 23 V41 M47 32 H65" strokeWidth="1.6" />
                      </g>
                    </svg>
                  </div>
                </div>
              </div>
              <h1>Your food, one link away.</h1>
              <p className="ld-lede">
                Give your food business its own online storefront. Take orders, accept payments and serve your
                neighbourhood from a single link.
              </p>
              <div className="ld-actions">
                <Link className="ld-btn ld-btn-sun" to="/register">
                  Create your store
                </Link>
                <Link className="ld-btn ld-btn-ghost" to="/store/the-kota-spot">
                  View the demo
                </Link>
              </div>
              <p className="ld-note">
                <QrCode size={18} aria-hidden="true" /> Share it on WhatsApp, social media or a printed QR code.
              </p>
            </div>

            <div className="ld-hero-visual">
              <img
                className="ld-photo"
                src="/images/kota.webp"
                alt="A South African kota loaded with chips, beef and cheese"
              />
              <Link className="ld-slip" to="/store/the-kota-spot" aria-label="Open the Kota Spot demo store">
                <div className="ld-slip-head">
                  <strong>The Kota Spot</strong>
                  <span>Sample order</span>
                </div>
                <ul>
                  <li>
                    <span>1 × The Big Kota</span>
                    <span>Paid</span>
                  </li>
                  <li>
                    <span>Collection</span>
                    <span>Ready in 15 min</span>
                  </li>
                  <li>
                    <span>WhatsApp update</span>
                    <span>Ready to send</span>
                  </li>
                </ul>
                <span className="ld-slip-foot">Explore the demo menu</span>
              </Link>
            </div>
          </div>
        </section>

        <p className="ld-wrap ld-audience">
          Made for restaurants, takeaways, bakeries, caterers and home kitchens.
        </p>

        <section className="ld-wrap ld-section" id="features">
          <div className="ld-intro">
            <h2>Everything you need to take orders online.</h2>
            <p>
              From the first menu tap to the last delivery, run your orders from your own storefront and
              dashboard.
            </p>
          </div>
          <ul className="ld-features">
            {capabilities.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <Icon size={26} strokeWidth={1.7} aria-hidden="true" />
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="ld-how" id="how-it-works">
          <div className="ld-wrap ld-section">
            <h2>From kitchen to customer in three steps.</h2>
            <ol className="ld-steps">
              {steps.map(({ title, text }) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="ld-wrap ld-cta">
          <div>
            <h2>Order local.</h2>
            <p>Set up your store and give your neighbourhood a direct way to order.</p>
          </div>
          <Link className="ld-btn ld-btn-sun" to="/register">
            Create your store
          </Link>
        </section>
      </main>

      <footer className="ld-footer">
        <div className="ld-wrap ld-footer-inner">
          <Wordmark />
          <span>Degoo is a product by Dultic.</span>
          <Link to="/login">Business login</Link>
        </div>
      </footer>
    </div>
  )
}
