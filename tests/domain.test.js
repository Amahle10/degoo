import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canonical, decrypt, encrypt, nextStatuses, openAt } from '../server/domain.js'

test('Canonical signatures, encryption, overnight hours and fulfilment transitions', () => {
  assert.equal(canonical([['item_name', "A café & Joe's"]]), 'item_name=A+caf%C3%A9+%26+Joe%27s')
  const secured = encrypt({ value: 'test' }, 'Test key')
  assert.deepEqual(decrypt(secured, 'Test key'), { value: 'test' })
  const hours = [{ day: 1, open: '17:00', close: '02:00' }]
  assert.equal(openAt({ hours }, new Date('2026-12-07T22:30Z')), true)
  assert.equal(openAt({ hours }, new Date('2026-12-08T09:00Z')), false)
  assert.deepEqual(nextStatuses({ payment: 'pending', status: 'awaiting' }), [])
  assert.deepEqual(nextStatuses({ payment: 'verified', status: 'preparing', fulfilment: 'delivery' }), [
    'dispatched',
    'cancelled',
  ])
})
