# degoo.

**Order local.**

Degoo is a digital commerce platform that enables independent food businesses to create online storefronts, accept payments and manage orders through a centralised platform.

Developed by **[Dultic](https://dultic.co.za)**.

---

## Overview

Degoo provides independent restaurants, takeaways, bakeries, caterers and home-based food businesses with the infrastructure to sell directly to their customers.

Each business receives a unique storefront URL that can be shared through WhatsApp, social media or QR codes. Customers can browse menus, customise products, place orders, make payments and track their orders without creating an account.

Degoo is not a food delivery marketplace. Businesses retain control over their branding, pricing, customer relationships and fulfilment arrangements.

## Features

### Business management

- Business registration and authentication.
- Unique, shareable storefront URLs.
- Custom business branding.
- Menu and product management.
- Configurable ingredients and product extras.
- Product availability management.
- Live order management.
- Payment verification.
- Order acceptance and preparation estimates.
- Custom order requests and private quotations.
- Collection and local delivery management.
- Customer feedback and satisfaction monitoring.
- Revenue and operational analytics.
- WhatsApp order communication.
- Configurable operating hours.

### Customer experience

- Account-free ordering.
- Business-specific menus and storefronts.
- Product customisation.
- Shopping basket and checkout.
- Online payments through PayFast.
- Collection and local delivery options.
- Special order instructions.
- Private order tracking.
- Real-time order status updates.
- Custom quotation requests.
- Post-order feedback.

## Architecture

Degoo operates as a multi-tenant web platform with isolated business data and shared application infrastructure.

| Component | Responsibility |
|---|---|
| Public website | Business acquisition and onboarding |
| Storefront | Business-specific customer ordering |
| Seller dashboard | Business operations and order management |
| Backend API | Authentication, orders, payments and business logic |
| Database | Persistent business and transaction records |
| Notification service | WhatsApp communication |

Each business receives a storefront at:

`/store/<slug>`

Customers access the relevant business directly through its storefront link.

All transactions use South African rand (ZAR), and operating hours use the `Africa/Johannesburg` time zone.

## Technology stack

| Technology | Purpose |
|---|---|
| React | Frontend |
| TypeScript | Type-safe application development |
| Vite | Frontend development and build tooling |
| Node.js | Backend runtime |
| Express | REST API |
| MongoDB | Database |
| Socket.IO | Real-time communication |
| PayFast | Online payment processing |
| WhatsApp | Customer and business communication |
| Cloudflare Pages | Frontend hosting |
| Render | Backend hosting |
| MongoDB Atlas | Managed database |

## Order lifecycle

1. Customer opens the business's storefront.
2. Customer selects and customises products.
3. Customer chooses collection or delivery.
4. Customer completes checkout.
5. Payment is verified by the backend.
6. The order becomes available in the business dashboard.
7. The business accepts the order and specifies a preparation estimate.
8. The order progresses through preparation and fulfilment.
9. The customer collects or receives the order.
10. The customer submits feedback.

Payment verification and business acceptance are treated as separate events.

## Getting started

### Prerequisites

- Node.js 24
- npm
- MongoDB or MongoDB Atlas
- PayFast sandbox credentials for payment integration testing

### 1. Install dependencies

```bash
npm ci
```

### 2. Configure the environment

Create an environment file using the provided template.

```bash
cp .env.example .env
```

Configure `MONGODB_URI` using a dedicated database and appropriately scoped database user.

Generate two independent application secrets by running the following command twice:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Assign the generated values to the corresponding environment variables in `.env.example`.

Keep the encryption key securely backed up. It protects merchant settings and private order links.

Never commit environment files or production credentials to the repository.

### 3. Seed demonstration data

Configure `DEMO_EMAIL` and `DEMO_PASSWORD` in the environment file.

```bash
npm run seed
```

This creates a fictional demonstration business called **The Kota Spot**.

The seed operation is repeatable and does not reset existing demo passwords or overwrite menu changes.

Demonstration records use the reference `DEMO-SEED`.

New businesses start with an empty menu and operating hours.

### 4. Start the development environment

```bash
npm run dev
```

Open the address configured in `WEB_URL`.

Default development URL:

`http://localhost:5173`

Select The Kota Spot from the landing page to explore the demonstration storefront.

Use the configured demo credentials to access the business dashboard.

## Payment integration

Degoo uses PayFast for online payment processing.

Configure sandbox merchant credentials through the business dashboard under Business Settings. The demonstration environment also supports optional `PAYFAST_*` environment variables.

Payment verification is performed server-side using PayFast Instant Transaction Notifications (ITN).

Validation includes:

- Notification signature.
- Notification source.
- Merchant identification.
- Transaction amount.
- Server-to-server verification.

Returning from the payment page does not automatically mark an order as paid.

The notification endpoint is:

```text
<API_URL>/api/payfast/itn
```

A complete sandbox transaction requires a publicly accessible HTTPS API URL and a stable frontend URL. Localhost cannot receive external PayFast notifications.

### Testing a transaction

1. Open the seeded storefront.
2. Select and customise a product.
3. Add the product to the basket.
4. Select collection or delivery.
5. Complete checkout and save the private tracking link.
6. Complete the PayFast sandbox payment.
7. Wait for server-side payment verification.
8. Verify that the order reaches **Awaiting acceptance**.
9. Open the order in the business dashboard.
10. Accept the order with a preparation estimate.
11. Complete the preparation and fulfilment stages.
12. Submit customer feedback through the tracking link.

Verify the provider transaction reference and customer feedback within the dashboard.

## WhatsApp integration

Degoo uses WhatsApp as a communication channel while maintaining orders and transaction records within its own backend.

The current implementation generates prefilled WhatsApp messages for manual sending.

Supported communication includes order notifications, confirmations and fulfilment updates.

Configure the business's WhatsApp number to enable the business notification link.

An optional WhatsApp Cloud API adapter is available in:

```text
server/whatsapp.js
```

Automated messaging requires:

- Meta phone-number ID.
- Access token.
- API version.
- Approved message templates where applicable.
- Recipient opt-in.

The adapter is not currently connected to an automated sending queue. Delivery confirmation requires Meta delivery webhook integration.

## Testing

### Unit and integration tests

```bash
npm test
```

The test suite includes unit checks and API transaction tests using a disposable MongoDB instance and a test double for PayFast's external verification.

The first integration test may download a MongoDB binary.

Set `MONGOMS_SYSTEM_BINARY` to use an existing MongoDB binary.

### Browser tests

```bash
npx playwright install chromium
npm run test:browser
```

Alternatively, configure `CHROME_PATH` to use an installed Chromium browser.

The browser smoke suite checks responsive behaviour.

### Production build

```bash
npm run build
```

This command type-checks and builds the frontend for production.

## Deployment

Degoo is designed to operate independently of the developer's local machine.

### MongoDB Atlas

- Provision a dedicated database and database user.
- Configure network access for the backend service.
- Store the connection string securely in Render.
- Configure database backups and restrict access.

For a persistent public demonstration, use a separate demo environment with privately shared credentials.

[MongoDB Atlas documentation](https://www.mongodb.com/docs/atlas/)

### Render — Backend

Create a Node.js Web Service or use the included `render.yaml` configuration.

| Setting | Value |
|---|---|
| Build command | `npm ci --omit=dev` |
| Start command | `npm start` |
| Health check | `/api/health` |

Configure the required environment variables, including:

- `MONGODB_URI`
- `API_URL`
- `WEB_URL`
- `TRUST_PROXY_HOPS`
- Application secrets

Set `API_URL` to the publicly accessible backend HTTPS origin and `WEB_URL` to the frontend HTTPS origin.

Configure the trusted proxy chain correctly and verify that Express identifies the PayFast notification source address.

Use a single backend instance for the current in-memory Socket.IO rooms and rate-limiting implementation.

[Render deployment documentation](https://render.com/docs/deploy-node-express-app)

### Cloudflare Pages — Frontend

| Setting | Value |
|---|---|
| Root directory | Repository root |
| Build command | `npm run build` |
| Output directory | `dist` |
| Node.js version | 24 |

Configure `VITE_API_URL` with the publicly accessible Render backend URL at build time.

The included redirect configuration supports direct navigation and refreshes on storefront and tracking routes.

[Vite deployment documentation](https://vite.dev/guide/static-deploy.html)

### PayFast — Payment processing

Configure the sandbox merchant ID, merchant key and passphrase through Business Settings or the optional demo environment variables.

Keep both frontend and backend services accessible throughout transaction testing.

[PayFast ITN documentation](https://developers.payfast.co.za/docs/itn-instant-transaction-notification/)

## Security and privacy

Degoo separates business data and protects sensitive administrative functionality.

- Protected business dashboards.
- Server-side payment verification.
- Scoped business records.
- Encrypted merchant settings.
- Private customer tracking and quotation links.
- Private quotation reference photographs.
- Environment-based credential management.

Private tracking and quotation links grant access to their holders and should be shared responsibly.

Product photographs and business logos are intentionally public.

Dashboard statistics are calculated from persisted orders and customer ratings.

## Current limitations

- Payment processing currently uses the PayFast sandbox.
- Live merchant settlement and automated refunds are not implemented.
- Declining or cancelling an order changes its fulfilment status but does not automatically refund the payment.
- WhatsApp communication currently requires manual message submission.
- Automated WhatsApp notifications require additional integration.
- Horizontal backend scaling requires shared Socket.IO infrastructure and distributed rate limiting.

## Demonstration assets

The Kota Spot is a fictional business created for development and demonstration purposes.

Its food photography was generated using OpenAI ImageGen.

| Asset | Description |
|---|---|
| `public/images/kota.webp` | South African kota sandwich |
| `public/images/slap-chips.webp` | Hand-cut slap chips |
| `public/images/ginger-beer.webp` | Artisanal ginger beer |

These assets are illustrative and do not represent actual merchant products.

## Roadmap

- Live payment processing and merchant settlement.
- Automated refunds.
- Automated WhatsApp notifications.
- Advanced sales analytics.
- Inventory management.
- Business subscription management.
- Expanded delivery management.
- Distributed backend infrastructure.

## About Dultic

Degoo is developed by Dultic, a product and platform studio focused on building practical digital infrastructure for businesses.

**Website:** [dultic.co.za](https://dultic.co.za)

---

**degoo. — Order local.**