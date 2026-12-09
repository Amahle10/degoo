# Degoo

Degoo is a product by Dultic. Each food business gets a storefront at `/store/<slug>`, a protected dashboard and private, account-free customer tracking. Checkout uses South African rand and opening hours use Africa/Johannesburg time.

## Local setup

1. Install Node.js 24 and start MongoDB locally or provision a MongoDB Atlas database. Use a dedicated database and scoped database user.
2. Run `npm ci` and copy `.env.example` to `.env`. Set `MONGODB_URI` and generate two independent secrets with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`, once per secret. Keep the encryption key backed up. It protects merchant settings and order links.
3. For the fictional demo, set `DEMO_EMAIL` and `DEMO_PASSWORD` and run `npm run seed`. The seed is repeatable and does not reset an existing demo account's password or overwrite menu changes. Use the demo account only in a restricted demo environment.
4. Run `npm run dev`. Visit the address in `WEB_URL` (default `http://localhost:5173`) and open The Kota Spot from the landing page. Dashboard credentials come from your seed environment. Demo records use the reference `DEMO-SEED`. New stores start with an empty menu and operating hours.
5. Configure PayFast sandbox credentials under Business settings. The demo can also use the optional `PAYFAST_*` environment variables. A real sandbox test requires publicly reachable HTTPS `API_URL` and stable browser `WEB_URL` values. A localhost callback cannot receive a PayFast ITN.

## Verify a sandbox transaction

In the seeded storefront, customise a kota and add it to the basket. Pick collection or a configured delivery area and check out. Save the tracking link and continue to PayFast. Complete payment using the sandbox. The private tracking page remains pending until the API validates the ITN signature, source, merchant, amount and server-to-server validation response. Check the tracking history for **Awaiting acceptance** and the dashboard for the provider reference. Accept with a preparation estimate, advance through preparation and collection/delivery, and complete the order. Submit the five ratings through the tracking link and check Customer feedback in the dashboard.

The WhatsApp links open prefilled messages for manual sending. Configure the owner's WhatsApp number to show the business notification link. The optional template adapter in `server/whatsapp.js` requires a Meta phone-number ID, access token, API version, approved templates and recipient opt-in. It is not connected to an automatic sending queue. Use Meta delivery webhooks before displaying delivery confirmation.

## Deploy

- **MongoDB Atlas** — provision the database and user and configure network access for the Render service. Store the connection string in Render. Configure backups and restrict access. For a lasting public demo, seed a separate environment with a privately shared demo password. [Atlas documentation](https://www.mongodb.com/docs/atlas/)
- **Render** — create a Node Web Service or use `render.yaml`. Set the build command to `npm ci --omit=dev`, the start command to `npm start` and the health path to `/api/health`. Set `API_URL` to the externally reachable API HTTPS origin and `WEB_URL` to the Pages HTTPS origin. Configure `TRUST_PROXY_HOPS` to match the actual trusted proxy chain. Confirm that Express sees the PayFast source address on a real callback. Keep this service on one instance for in-memory Socket.IO rooms and rate limits. [Render Express deployment](https://render.com/docs/deploy-node-express-app)
- **Cloudflare Pages** — build with `npm run build`, publish `dist`, select Node 24 and set `VITE_API_URL` to the Render HTTPS origin at build time. Use the repository root. The included redirects let shared storefront and tracking routes survive refresh. [Vite static deployment](https://vite.dev/guide/static-deploy.html)
- **PayFast sandbox** — supply the sandbox merchant ID, key and passphrase in Business settings or use the optional demo environment variables. The notification endpoint is `<API_URL>/api/payfast/itn`. Keep Render and Pages online while checking the full transaction. [PayFast ITN documentation](https://developers.payfast.co.za/docs/itn-instant-transaction-notification/)

`npm run build` type-checks and builds the frontend. `npm test` runs unit checks and the API transaction suite, which uses a disposable MongoDB instance and a test double for PayFast's external verification. The first integration test run may download a MongoDB binary. Set `MONGOMS_SYSTEM_BINARY` to use an installed binary. Run `npm run test:browser` for the responsive browser smoke suite. Set `CHROME_PATH` for an installed Chromium browser or run `npx playwright install chromium` first.

Sandbox payments do not handle live settlement or refunds. Declining or cancelling changes the fulfilment status only. Private tracking and quotation links grant access to the holder. Quote reference photos remain private to the business dashboard. Product photos and logos are intentionally public. Dashboard statistics are calculated from persisted orders and ratings, with demo records included only on the seeded account.

## Demo photography

The built-in ImageGen tool generated the demo food photography. The prompts and resulting assets are recorded here.

- `public/images/kota.webp` — “Photorealistic editorial advertising photography for a South African independent takeaway commerce landing page, square composition. Hero subject enormous delicious South African kota sandwich made from a thick hollowed quarter loaf, piled crispy chips, grilled beef, melted cheese, crisp lettuce, sauce, one hand entering from right holding it in unprinted brown paper. Close crop, warm golden sunlight, deep earthy green tabletop/backdrop, analog editorial texture, restaurant magazine, no graphics, no text, no watermark.”
- `public/images/slap-chips.webp` and `public/images/ginger-beer.webp` — “A single photographic diptych for a South African takeaway menu. Large landscape canvas split into two exactly equal halves with a straight vertical edge at the middle. Left half: a pile of hand-cut South African slap chips in a plain paper tray. Right half: a clear glass of cloudy artisanal ginger beer with ice and a plain unlabelled bottle. Separate complete centered product compositions for cropping, dark green tabletop behind both, stylish warm natural lighting from the left, realistic food magazine photography, no text, no artwork, no logos.”
# degoo
# degoo
