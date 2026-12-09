import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { MongoClient } from 'mongodb'
import bcrypt from 'bcryptjs'

const run = promisify(execFile)

test('The demo seed creates a usable owner and is repeatable', { timeout: 180000 }, async (t) => {
  const mongo = await MongoMemoryServer.create()
  t.after(() => mongo.stop())
  const uri = mongo.getUri('degoo_seed_test')
  const client = await MongoClient.connect(uri)
  t.after(() => client.close())
  const db = client.db()
  const env = {
    ...process.env,
    MONGODB_URI: uri,
    DEMO_EMAIL: 'demo@example.test',
    DEMO_PASSWORD: 'private seed test password',
    ENCRYPTION_SECRET: 'independent test secret over thirty-two characters',
  }
  await run(process.execPath, ['server/seed.js'], { env })
  await run(process.execPath, ['server/seed.js'], { env })
  const store = await db.collection('stores').findOne({ slug: 'the-kota-spot', demo: true })
  assert.equal(store.email, env.DEMO_EMAIL)
  assert.ok(await bcrypt.compare(env.DEMO_PASSWORD, store.passwordHash))
  assert.equal(await db.collection('products').countDocuments({ storeId: store._id }), 4)
  assert.equal(
    await db.collection('orders').countDocuments({ storeId: store._id, providerRef: 'DEMO-SEED' }),
    3
  )
})
