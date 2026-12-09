import 'dotenv/config'
import { createApp } from './app.js'
import { database } from './db.js'

const env = process.env
if (
  !env.MONGODB_URI ||
  !env.JWT_SECRET ||
  !env.ENCRYPTION_SECRET ||
  env.JWT_SECRET.length < 32 ||
  env.ENCRYPTION_SECRET.length < 32
) {
  throw Error(
    'Set MONGODB_URI and independent JWT_SECRET and ENCRYPTION_SECRET values of at least 32 characters.'
  )
}
const web = new URL(env.WEB_URL || 'http://localhost:5173').origin
const api = new URL(env.API_URL || 'http://localhost:4000').origin
const { db, client } = await database(env.MONGODB_URI)
const demoPayment =
  env.PAYFAST_MERCHANT_ID && env.PAYFAST_MERCHANT_KEY && env.PAYFAST_PASSPHRASE
    ? {
        merchant_id: env.PAYFAST_MERCHANT_ID,
        merchant_key: env.PAYFAST_MERCHANT_KEY,
        passphrase: env.PAYFAST_PASSPHRASE,
      }
    : null
const { server, io } = createApp(db, {
  web,
  api,
  jwt: env.JWT_SECRET,
  encryption: env.ENCRYPTION_SECRET,
  proxy: Number(env.TRUST_PROXY_HOPS) || 0,
  demoPayment,
})
server.listen(Number(env.PORT) || 4000, () => console.log('Degoo API ready'))
process.once('SIGTERM', () => io.close(() => client.close()))
