import { once } from 'node:events'
import bcrypt from 'bcryptjs'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { createApp } from '../server/app.js'
import { database } from '../server/db.js'
import { demoProducts, demoStore } from '../server/demo.js'
import { canonical, signature } from '../server/domain.js'

export const merchant = {
  merchant_id: '10000100',
  merchant_key: 'sandboxKey',
  passphrase: 'Sandbox test & phrase',
}
export const account = { email: 'owner@example.test', password: 'A very long test password' }
export const visitor = { name: 'Test customer', phone: '0821234567', email: 'buyer@example.test' }
export async function fixture({ web = 'http://localhost:5173', port = 0 } = {}) {
  const mongo = await MongoMemoryServer.create()
  const { db, client } = await database(mongo.getUri('degoo_test'))
  const result = await db
    .collection('stores')
    .insertOne({
      ...demoStore,
      whatsapp: '0812345678',
      email: account.email,
      passwordHash: await bcrypt.hash(account.password, 12),
    })
  await db.collection('products').insertMany(demoProducts.map((p) => ({ ...p, storeId: result.insertedId })))
  const config = {
    web,
    api: 'https://example.test',
    jwt: 'a test JWT secret that is long enough',
    encryption: 'test encryption key distinct from JWT',
    demoPayment: merchant,
  }
  const verification = { source: true, payment: true }
  const { server, io } = createApp(db, config, {
    source: async () => verification.source,
    payment: async () => verification.payment,
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  async function call(path, { method = 'GET', data, session, form } = {}) {
    const headers = {
      ...(session ? { authorization: 'Bearer ' + session } : {}),
      ...(data ? { 'content-type': 'application/json' } : {}),
      ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
    }
    const response = await fetch(url + '/api' + path, {
      method,
      headers,
      body: form || (data && JSON.stringify(data)),
    })
    return {
      status: response.status,
      body: response.headers.get('content-type')?.includes('json')
        ? await response.json()
        : await response.text(),
    }
  }
  async function itn(ref, total, overrides = {}, signed = true) {
    const body = canonical(
      Object.entries({
        m_payment_id: ref,
        pf_payment_id: 'SANDBOX-' + ref,
        merchant_id: merchant.merchant_id,
        amount_gross: (total / 100).toFixed(2),
        payment_status: 'COMPLETE',
        ...overrides,
      })
    )
    return call('/payfast/itn', {
      method: 'POST',
      form: body + '&signature=' + (signed ? signature(body, merchant.passphrase) : '0'.repeat(32)),
    })
  }
  async function close() {
    try {
      await io.close()
    } finally {
      await client.close()
      await mongo.stop()
    }
  }
  return { call, itn, close, db, url, verification }
}
