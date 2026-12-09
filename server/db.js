import { MongoClient } from 'mongodb'

export async function database(uri) {
  const client = await MongoClient.connect(uri)
  const db = client.db()
  await Promise.all([
    db.collection('stores').createIndex({ slug: 1 }, { unique: true }),
    db.collection('stores').createIndex({ email: 1 }, { unique: true }),
    db.collection('orders').createIndex({ ref: 1 }, { unique: true }),
    db.collection('orders').createIndex({ storeId: 1, createdAt: -1 }),
    db.collection('quotes').createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection('quotes').createIndex({ storeId: 1, createdAt: -1 }),
    db.collection('products').createIndex({ storeId: 1 }),
    db.collection('images').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ])
  return { db, client }
}
