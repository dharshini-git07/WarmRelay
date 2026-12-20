import { findReplacementOptions } from './matching.js'

const clone = (value) => structuredClone(value)

function assertValidState(state) {
  const requests = new Map(state.requests.map((request) => [request.id, request]))
  const points = new Map(state.inventory.map((point) => [point.id, point]))
  const allocatedByPoint = new Map()
  const allocatedByRequest = new Map()
  for (const point of state.inventory) {
    if (!Number.isInteger(point.quantity) || point.quantity < 0 || !Number.isInteger(point.availableQuantity) || point.availableQuantity < 0 || point.availableQuantity > point.quantity) {
      throw new Error(`Invalid stock quantity at ${point.name}.`)
    }
  }
  for (const allocation of state.allocations.filter((item) => item.status === 'active')) {
    if (!Number.isInteger(allocation.quantity) || allocation.quantity <= 0 || !points.has(allocation.inventoryId) || !requests.has(allocation.requestId)) throw new Error('An active allocation has invalid quantity or references.')
    allocatedByPoint.set(allocation.inventoryId, (allocatedByPoint.get(allocation.inventoryId) ?? 0) + allocation.quantity)
    allocatedByRequest.set(allocation.requestId, (allocatedByRequest.get(allocation.requestId) ?? 0) + allocation.quantity)
  }
  for (const point of state.inventory) {
    if ((allocatedByPoint.get(point.id) ?? 0) + point.availableQuantity > point.quantity) throw new Error(`Allocations exceed stock at ${point.name}.`)
  }
  for (const request of state.requests) {
    if (!Number.isInteger(request.requestedQuantity) || request.requestedQuantity < 0 || (allocatedByRequest.get(request.id) ?? 0) > request.requestedQuantity) throw new Error(`Allocations exceed the request at ${request.shelter}.`)
  }
}

export function createDemoScenario(scenario = 'replacement') {
  const reserveQuantity = scenario === 'no-replacement' ? 5 : 10
  const volunteers = [
    { id: 'vol-ana', name: 'Ana Rivera', available: true },
    { id: 'vol-malik', name: 'Malik Jones', available: true },
    { id: 'vol-priya', name: 'Priya Shah', available: true },
  ]
  return {
    mode: 'LOCAL SIMULATION', scenario,
    version: 0,
    requests: [{ id: 'req-hope', shelter: 'Hope Shelter', itemType: 'blankets', requestedQuantity: 20, urgency: 'high', location: { latitude: 19.076, longitude: 72.8777 } }],
    volunteers,
    inventory: [
      { id: 'point-north', name: 'North Collection Point', itemType: 'blankets', quantity: 12, availableQuantity: 0, volunteerId: 'vol-ana', location: { latitude: 19.105, longitude: 72.87 } },
      { id: 'point-east', name: 'East Collection Point', itemType: 'blankets', quantity: 8, availableQuantity: 0, volunteerId: 'vol-malik', location: { latitude: 19.07, longitude: 72.91 } },
      { id: 'point-west', name: 'West Collection Point', itemType: 'blankets', quantity: reserveQuantity, availableQuantity: reserveQuantity, volunteerId: 'vol-priya', location: { latitude: 19.04, longitude: 72.86 } },
    ],
    allocations: [
      { id: 'alloc-north', requestId: 'req-hope', inventoryId: 'point-north', volunteerId: 'vol-ana', quantity: 12, status: 'active' },
      { id: 'alloc-east', requestId: 'req-hope', inventoryId: 'point-east', volunteerId: 'vol-malik', quantity: 8, status: 'active' },
    ],
    processedEvents: [],
    proposals: [],
    activity: [{ id: 'initial', stage: 'READY', status: 'complete', message: 'Local demo loaded. Two collection points cover Hope Shelter’s 20-blanket request.', timestamp: Date.now() }],
  }
}

/**
 * Future Bedrock adapter contract. Implementations receive facts and return structured reasoning;
 * they never write records. The deterministic implementation below is the only active reasoner.
 * @typedef {{analyze: (context: object) => Promise<object> | object}} Reasoner
 */
export class DeterministicReasoner {
  analyze(context) {
    const options = findReplacementOptions(context)
    return {
      reasoner: 'deterministic-rules',
      decision: options.length ? 'replacement-found' : 'no-suitable-replacement',
      candidateCount: options.length,
      explanation: options.length
        ? `A matching collection point has ${options[0].quantity} available blankets and an available volunteer.`
        : `No other point has at least ${context.request.quantity} available blankets and an available volunteer.`,
    }
  }
}

export class ReallocationEngine {
  constructor(state = createDemoScenario(), reasoner = new DeterministicReasoner()) {
    assertValidState(state)
    this.state = state
    this.reasoner = reasoner
  }

  snapshot() { return clone(this.state) }

  addInventory({ name, itemType, quantity, volunteerId = 'vol-priya' }) {
    const cleanName = String(name ?? '').trim()
    const cleanType = String(itemType ?? '').trim().toLowerCase()
    if (!cleanName || cleanName.length > 80 || !cleanType || cleanType.length > 40 || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new Error('Enter a name, item type, and quantity from 1 to 1,000.')
    const volunteer = this.state.volunteers.find((person) => person.id === volunteerId && person.available)
    if (!volunteer) throw new Error('Choose an available demo volunteer for this collection point.')
    const nextState = clone(this.state)
    nextState.inventory.push({ id: `point-demo-${nextState.inventory.length + 1}`, name: cleanName, itemType: cleanType, quantity, availableQuantity: quantity, volunteerId, location: { ...nextState.requests[0].location } })
    nextState.version += 1
    assertValidState(nextState)
    this.state = nextState
    return this.snapshot()
  }

  addShelterRequest({ shelter, itemType, requestedQuantity, urgency = 'medium' }) {
    const cleanShelter = String(shelter ?? '').trim()
    const cleanType = String(itemType ?? '').trim().toLowerCase()
    if (!cleanShelter || cleanShelter.length > 80 || !cleanType || cleanType.length > 40 || !Number.isInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > 1000) throw new Error('Enter a shelter, item type, and quantity from 1 to 1,000.')
    if (!['low', 'medium', 'high', 'critical'].includes(urgency)) throw new Error('Choose a valid urgency.')
    const nextState = clone(this.state)
    nextState.requests.push({ id: `req-demo-${nextState.requests.length + 1}`, shelter: cleanShelter, itemType: cleanType, requestedQuantity, urgency, location: { ...nextState.requests[0].location } })
    nextState.version += 1
    assertValidState(nextState)
    this.state = nextState
    return this.snapshot()
  }

  #step(stage, message, status = 'complete') {
    this.state.activity = [...this.state.activity, { id: `${this.state.activity.length}-${stage}`, stage, status, message, timestamp: Date.now() }]
  }

  async triggerVolunteerUnavailable(eventId = `event-${Date.now()}`) {
    if (this.state.processedEvents.includes(eventId)) return { duplicate: true, proposal: null, state: this.snapshot() }
    const source = this.state.inventory.find((point) => point.id === 'point-east')
    const volunteer = this.state.volunteers.find((person) => person.id === source?.volunteerId)
    const allocation = this.state.allocations.find((item) => item.inventoryId === source?.id && item.status === 'active')
    const request = this.state.requests.find((item) => item.id === allocation?.requestId)
    if (!source || !volunteer || !allocation || !request) {
      this.state.processedEvents.push(eventId)
      this.#step('OBSERVE', 'A volunteer disruption arrived, but no active allocation is tied to that pickup.', 'blocked')
      return { duplicate: false, proposal: null, state: this.snapshot() }
    }
    this.state.processedEvents.push(eventId)
    this.#step('OBSERVE', `${volunteer.name} reported unavailable for ${source.name}.`)
    this.#step('INVESTIGATE', `Checked ${source?.name ?? 'source point'}, its active allocation, available volunteers, and ${request?.shelter ?? 'shelter'} request.`)
    volunteer.available = false
    this.#step('REASON', `${allocation.quantity} allocated blankets are affected; the shelter request remains at ${request.requestedQuantity}.`)
    const context = { inventory: this.state.inventory, volunteers: this.state.volunteers, request: { ...request, quantity: allocation.quantity }, excludedInventoryId: source.id }
    const reasoning = await this.reasoner.analyze(context)
    const candidates = findReplacementOptions(context)
    const proposal = {
      id: `proposal-${eventId}`,
      eventId,
      status: candidates.length ? 'awaiting-approval' : 'no-alternative',
      createdAtVersion: this.state.version,
      shelter: request.shelter,
      itemType: request.itemType,
      quantity: allocation.quantity,
      urgency: request.urgency,
      affected: { allocationId: allocation.id, inventoryId: source.id, inventoryName: source.name, volunteerId: volunteer.id, volunteerName: volunteer.name },
      replacement: candidates[0] ?? null,
      alternatives: candidates,
      reasoning,
      before: this.state.allocations.filter((item) => item.requestId === request.id && item.status === 'active').map((item) => ({ ...item, inventoryName: this.state.inventory.find((point) => point.id === item.inventoryId)?.name })),
      after: null,
    }
    if (proposal.replacement) {
      proposal.after = proposal.before.filter((item) => item.id !== allocation.id).concat({ id: 'proposed-replacement', inventoryId: proposal.replacement.inventoryId, inventoryName: proposal.replacement.inventoryName, volunteerId: proposal.replacement.volunteerId, quantity: proposal.quantity, status: 'proposed' })
      this.#step('PLAN', `Proposed moving ${proposal.quantity} blankets to ${proposal.replacement.inventoryName} with ${proposal.replacement.volunteerName}.`)
      this.#step('HUMAN APPROVAL', 'Proposal is waiting for coordinator review; no inventory has changed.', 'pending')
    } else {
      this.#step('PLAN', 'No complete replacement meets the quantity and volunteer availability checks.', 'blocked')
      this.#step('HUMAN APPROVAL', 'Approval is unavailable because no safe replacement can be proposed.', 'blocked')
    }
    this.state.proposals = [...this.state.proposals, proposal]
    return { duplicate: false, proposal: clone(proposal), state: this.snapshot() }
  }

  approve(proposalId) {
    const proposal = this.state.proposals.find((item) => item.id === proposalId)
    if (!proposal || proposal.status !== 'awaiting-approval') throw new Error('This proposal is not awaiting approval.')
    if (proposal.createdAtVersion !== this.state.version) throw new Error('The simulation changed after this proposal was made. Trigger a fresh event before approving.')
    const oldAllocation = this.state.allocations.find((item) => item.id === proposal.affected.allocationId && item.status === 'active')
    const source = this.state.inventory.find((point) => point.id === proposal.affected.inventoryId)
    const replacement = this.state.inventory.find((point) => point.id === proposal.replacement.inventoryId)
    const replacementVolunteer = this.state.volunteers.find((person) => person.id === proposal.replacement.volunteerId)
    if (!oldAllocation || !source || !replacement || !replacementVolunteer?.available || replacement.availableQuantity < proposal.quantity) throw new Error('The proposal is no longer safe to execute. No changes were made.')
    if (this.#allocated(replacement.id) + proposal.quantity > replacement.quantity) throw new Error('Approval would over-allocate inventory. No changes were made.')
    const sourceAfter = source.availableQuantity + oldAllocation.quantity
    const replacementAfter = replacement.availableQuantity - proposal.quantity
    if (sourceAfter > source.quantity || replacementAfter < 0) throw new Error('Inventory validation failed. No changes were made.')
    const nextState = clone(this.state)
    nextState.inventory.find((point) => point.id === source.id).availableQuantity = sourceAfter
    nextState.inventory.find((point) => point.id === replacement.id).availableQuantity = replacementAfter
    nextState.allocations.find((item) => item.id === oldAllocation.id).status = 'rerouted'
    nextState.allocations.push({ id: `alloc-${proposal.id}`, requestId: 'req-hope', inventoryId: replacement.id, volunteerId: replacementVolunteer.id, quantity: proposal.quantity, status: 'active' })
    nextState.proposals.find((item) => item.id === proposal.id).status = 'approved'
    nextState.version += 1
    assertValidState(nextState)
    this.state = nextState
    this.#step('EXECUTE', `${proposal.quantity} blankets were safely reassigned to ${replacement.name}; the simulation inventory was updated.`)
    return this.snapshot()
  }

  reject(proposalId) {
    const proposal = this.state.proposals.find((item) => item.id === proposalId)
    if (!proposal || proposal.status !== 'awaiting-approval') throw new Error('This proposal is not awaiting a decision.')
    proposal.status = 'rejected'
    this.#step('HUMAN APPROVAL', 'Coordinator rejected the proposal. Inventory and allocations were left unchanged.', 'rejected')
    return this.snapshot()
  }

  #allocated(inventoryId) {
    return this.state.allocations.filter((item) => item.inventoryId === inventoryId && item.status === 'active').reduce((sum, item) => sum + item.quantity, 0)
  }
}
