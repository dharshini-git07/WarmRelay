import test from 'node:test'
import assert from 'node:assert/strict'
import { createDemoScenario, ReallocationEngine } from './reallocationEngine.js'

test('finds a structured replacement and only changes inventory after approval', async () => {
  const engine = new ReallocationEngine(createDemoScenario('replacement'))
  const result = await engine.triggerVolunteerUnavailable('event-primary')
  assert.equal(result.proposal.status, 'awaiting-approval')
  assert.equal(result.proposal.quantity, 8)
  assert.equal(result.proposal.replacement.inventoryName, 'West Collection Point')
  assert.equal(result.proposal.before.reduce((sum, item) => sum + item.quantity, 0), 20)
  assert.equal(result.proposal.after.reduce((sum, item) => sum + item.quantity, 0), 20)
  assert.equal(result.state.inventory.find((item) => item.id === 'point-west').availableQuantity, 10)

  const approved = engine.approve(result.proposal.id)
  assert.equal(approved.allocations.filter((item) => item.status === 'active').reduce((sum, item) => sum + item.quantity, 0), 20)
  assert.equal(approved.inventory.find((item) => item.id === 'point-east').availableQuantity, 8)
  assert.equal(approved.inventory.find((item) => item.id === 'point-west').availableQuantity, 2)
  assert.equal(approved.proposals[0].status, 'approved')
})

test('rejecting a proposal leaves inventory and active allocations unchanged', async () => {
  const engine = new ReallocationEngine(createDemoScenario())
  const { proposal } = await engine.triggerVolunteerUnavailable('event-reject')
  const before = engine.snapshot()
  const rejected = engine.reject(proposal.id)
  assert.equal(rejected.proposals[0].status, 'rejected')
  assert.deepEqual(rejected.inventory, before.inventory)
  assert.deepEqual(rejected.allocations, before.allocations)
})

test('insufficient replacement stock produces a blocked proposal with no approval path', async () => {
  const engine = new ReallocationEngine(createDemoScenario('no-replacement'))
  const { proposal, state } = await engine.triggerVolunteerUnavailable('event-short-stock')
  assert.equal(proposal.status, 'no-alternative')
  assert.equal(proposal.replacement, null)
  assert.equal(proposal.reasoning.decision, 'no-suitable-replacement')
  assert.equal(state.inventory.find((item) => item.id === 'point-west').availableQuantity, 5)
  assert.throws(() => engine.approve(proposal.id), /not awaiting approval/)
})

test('duplicate event IDs do not add another workflow or alter state', async () => {
  const engine = new ReallocationEngine(createDemoScenario())
  await engine.triggerVolunteerUnavailable('event-once')
  const before = engine.snapshot()
  const result = await engine.triggerVolunteerUnavailable('event-once')
  assert.equal(result.duplicate, true)
  assert.deepEqual(result.state, before)
})

test('approval rejects stale inventory plans without partially applying them', async () => {
  const engine = new ReallocationEngine(createDemoScenario())
  const { proposal } = await engine.triggerVolunteerUnavailable('event-stale')
  const mutable = engine.state.inventory.find((item) => item.id === 'point-west')
  mutable.availableQuantity = 0
  const before = engine.snapshot()
  assert.throws(() => engine.approve(proposal.id), /no longer safe/)
  assert.deepEqual(engine.state.allocations, before.allocations)
  assert.equal(engine.state.inventory.find((item) => item.id === 'point-east').availableQuantity, 0)
})

test('rejects malformed starting inventory and over-allocated requests', () => {
  const invalid = createDemoScenario()
  invalid.inventory.find((item) => item.id === 'point-west').availableQuantity = 11
  assert.throws(() => new ReallocationEngine(invalid), /Invalid stock quantity/)

  const overAllocated = createDemoScenario()
  overAllocated.requests[0].requestedQuantity = 19
  assert.throws(() => new ReallocationEngine(overAllocated), /Allocations exceed the request/)
})

test('coordinator can add validated local stock and shelter requests', () => {
  const engine = new ReallocationEngine(createDemoScenario())
  const withStock = engine.addInventory({ name: 'South Collection Point', itemType: 'blankets', quantity: 15 })
  assert.equal(withStock.inventory.at(-1).availableQuantity, 15)
  const withRequest = engine.addShelterRequest({ shelter: 'Harbor Shelter', itemType: 'coats', requestedQuantity: 6, urgency: 'high' })
  assert.equal(withRequest.requests.at(-1).shelter, 'Harbor Shelter')
  assert.throws(() => engine.addInventory({ name: '', itemType: 'blankets', quantity: 3 }), /Enter a name/)
  assert.throws(() => engine.addShelterRequest({ shelter: 'Harbor', itemType: 'coats', requestedQuantity: 1001 }), /Enter a shelter/)
})
