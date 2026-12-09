import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { database } from './db.js'
import { demoProducts, demoStore } from './demo.js'
import { digest, encrypt, reference, token } from './domain.js'

const { MONGODB_URI, DEMO_EMAIL, DEMO_PASSWORD, ENCRYPTION_SECRET } = process.env
if (
  !MONGODB_URI ||
  !DEMO_EMAIL ||
  !DEMO_PASSWORD ||
  DEMO_PASSWORD.length < 10 ||
  Buffer.byteLength(DEMO_PASSWORD) > 72 ||
  !ENCRYPTION_SECRET ||
  ENCRYPTION_SECRET.length < 32
)
  throw Error('Set MONGODB_URI, DEMO_EMAIL, DEMO_PASSWORD (10–72 bytes) and ENCRYPTION_SECRET before seeding.')
const { db, client } = await database(MONGODB_URI)
try {
  const stores = db.collection('stores')
  const existing = await stores.findOne({ slug: demoStore.slug })
  if (existing && !existing.demo) throw Error('The demo slug is already assigned to a business.')
  const store =
    existing ??
    (await stores.findOneAndUpdate(
      { slug: demoStore.slug },
      {
        $setOnInsert: {
          ...demoStore,
          email: DEMO_EMAIL.toLowerCase(),
          passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
        },
      },
      { upsert: true, returnDocument: 'after' }
    ))
  for (const product of demoProducts) {
    await db
      .collection('products')
      .updateOne(
        { storeId: store._id, name: product.name },
        { $setOnInsert: { ...product, storeId: store._id } },
        { upsert: true }
      )
  }
  const item = await db.collection('products').findOne({ storeId: store._id, name: demoProducts[0].name })
  for (const status of ['awaiting', 'preparing', 'completed']) {
    const tracking = token(),
      createdAt = new Date(Date.now() - (status === 'completed' ? 3600000 : 0))
    const history = [
      { status: 'received', at: createdAt },
      { status: 'awaiting', at: createdAt },
    ]
    if (status !== 'awaiting')
      history.push({ status: 'accepted', at: createdAt }, { status: 'preparing', at: createdAt })
    if (status === 'completed') {
      const at = new Date(+createdAt + 18 * 60000)
      history.push({ status: 'ready', at }, { status: 'collected', at }, { status: 'completed', at })
    }
    await db.collection('orders').updateOne(
      { storeId: store._id, demoSeed: status },
      {
        $setOnInsert: {
          storeId: store._id,
          kind: 'menu',
          demoSeed: status,
          status,
          ref: reference(),
          tokenHash: digest(tracking),
          privateToken: encrypt(tracking, ENCRYPTION_SECRET),
          createdAt,
          history,
          customer: { name: 'Demo customer', phone: '', email: '' },
          fulfilment: 'collection',
          payment: 'verified',
          providerRef: 'DEMO-SEED',
          verifiedAt: createdAt,
          total: item.price,
          fee: 0,
          items: [
            {
              product: String(item._id),
              name: item.name,
              quantity: 1,
              unit: item.price,
              portion: 'Regular',
              removals: ['Cheese'],
              extras: [],
              instructions: 'Sauce on the side',
            },
          ],
          ...(status !== 'awaiting' ? { eta: 20 } : {}),
          ...(status === 'completed'
            ? { feedback: { food: 5, service: 5, time: 4, accuracy: 5, overall: 5 } }
            : {}),
        },
      },
      { upsert: true }
    )
  }
  console.log('Seeded /store/the-kota-spot and demo orders.')
} finally {
  await client.close()
}
