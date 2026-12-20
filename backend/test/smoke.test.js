const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { test } = require('node:test')
const { DynamoDBDocumentClient, GetCommand, ScanCommand, TransactWriteCommand } = require('@aws-sdk/lib-dynamodb')

process.env.INVENTORY_TABLE = 'WarmRelayInventory'
process.env.REQUESTS_TABLE = 'WarmRelayRequests'
process.env.CLAIMS_TABLE = 'WarmRelayClaims'

const { handler } = require('../src/index.js')
const clientPrototype = Object.getPrototypeOf(DynamoDBDocumentClient.prototype)

test('legacy REQ001 is normalized, matched, and safely claimed/cancelled/delivered', async (context) => {
  const legacyRequest = {
    requestId: 'REQ001',
    shelterName: 'Northside Shelter',
    itemType: 'blanket',
    quantity: 3,
    urgency: 'high',
    status: 'PENDING',
    location: { latitude: 19.076, longitude: 72.878 },
    existingNote: 'keep this attribute',
  }
  const inventory = {
    itemId: 'INV001',
    itemType: 'blanket',
    quantity: 7,
    location: { latitude: 19.08, longitude: 72.88 },
  }
  let currentRequest = legacyRequest
  const storedClaim = { claimId: 'claim-test', status: 'CLAIMED' }
  const transactions = []

  context.mock.method(clientPrototype, 'send', async (command) => {
    if (command instanceof ScanCommand) {
      return { Items: command.input.TableName === 'WarmRelayRequests' ? [legacyRequest] : [inventory] }
    }
    if (command instanceof GetCommand) {
      const { TableName, Key } = command.input
      if (TableName === 'WarmRelayInventory') return { Item: inventory }
      if (TableName === 'WarmRelayRequests') return { Item: currentRequest }
      if (TableName === 'WarmRelayClaims') return { Item: storedClaim }
    }
    if (command instanceof TransactWriteCommand) {
      transactions.push(command.input)
      const claimPut = command.input.TransactItems.find((operation) => operation.Put?.TableName === 'WarmRelayClaims')
      if (claimPut) {
        Object.assign(storedClaim, claimPut.Put.Item)
        currentRequest = {
          ...currentRequest,
          claimedQuantity: claimPut.Put.Item.quantity,
          deliveredQuantity: 0,
        }
      }
      return {}
    }
    throw new Error(`Unexpected DynamoDB command: ${command.constructor.name}`)
  })

  const requestResponse = await handler({ routeKey: 'GET /requests' })
  const normalizedRequest = JSON.parse(requestResponse.body).requests[0]
  assert.equal(normalizedRequest.requestedQuantity, 3)
  assert.equal(normalizedRequest.claimedQuantity, 0)
  assert.equal(normalizedRequest.deliveredQuantity, 0)
  assert.equal(normalizedRequest.status, 'PENDING')
  assert.equal(normalizedRequest.existingNote, 'keep this attribute')

  const matchesResponse = await handler({ routeKey: 'GET /matches' })
  const match = JSON.parse(matchesResponse.body).matches.find((entry) => entry.requestId === 'REQ001')
  assert.ok(match, 'legacy request should produce a smart match')
  assert.equal(match.neededQuantity, 3)

  const createResponse = await handler({
    routeKey: 'POST /claims',
    body: JSON.stringify({ itemId: 'INV001', requestId: 'REQ001', volunteerName: 'Test volunteer', quantity: 2 }),
  })
  assert.equal(createResponse.statusCode, 201, createResponse.body)
  const claimResult = JSON.parse(createResponse.body)
  const createTransaction = transactions[0].TransactItems
  const requestReservation = createTransaction.find((operation) => operation.Update?.TableName === 'WarmRelayRequests').Update
  assert.match(requestReservation.ConditionExpression, /attribute_not_exists\(requestedQuantity\)/)
  assert.match(requestReservation.ConditionExpression, /quantity = :legacyQuantity/)
  assert.match(requestReservation.ConditionExpression, /attribute_not_exists\(claimedQuantity\)/)
  assert.match(requestReservation.ConditionExpression, /attribute_not_exists\(deliveredQuantity\)/)
  assert.equal(requestReservation.ExpressionAttributeValues[':observedStatus'], 'PENDING')
  assert.doesNotMatch(requestReservation.UpdateExpression, /#status/)
  const claimItem = createTransaction.find((operation) => operation.Put?.TableName === 'WarmRelayClaims').Put.Item
  assert.equal(claimItem.previousRequestStatus, 'PENDING')
  assert.equal(claimItem.tokenHash, createHash('sha256').update(claimResult.claimToken).digest('hex'))
  assert.equal(claimResult.claim.claimToken, undefined)

  const cancelResponse = await handler({
    routeKey: 'POST /claims/cancel',
    body: JSON.stringify({ claimId: claimResult.claim.claimId, claimToken: claimResult.claimToken }),
  })
  assert.equal(cancelResponse.statusCode, 200)
  const cancelRequestUpdate = transactions[1].TransactItems
    .find((operation) => operation.Update?.TableName === 'WarmRelayRequests').Update
  assert.equal(cancelRequestUpdate.ExpressionAttributeValues[':restoredStatus'], 'PENDING')
  assert.match(cancelRequestUpdate.ConditionExpression, /#status = :observedStatus/)
  assert.match(transactions[1].TransactItems[0].Update.UpdateExpression, /^ADD availableQuantity/)
  assert.match(transactions[1].TransactItems[2].Update.ConditionExpression, /#status = :claimed/)

  const deliveryResponse = await handler({
    routeKey: 'POST /deliveries/confirm',
    body: JSON.stringify({ claimId: claimResult.claim.claimId, claimToken: claimResult.claimToken }),
  })
  assert.equal(deliveryResponse.statusCode, 200)
  const deliveryRequestUpdate = transactions[2].TransactItems
    .find((operation) => operation.Update?.TableName === 'WarmRelayRequests').Update
  assert.match(deliveryRequestUpdate.ConditionExpression, /quantity = :legacyQuantity/)
  assert.match(deliveryRequestUpdate.ConditionExpression, /claimedQuantity = :oldClaimed/)
  assert.match(transactions[2].TransactItems[1].Update.ConditionExpression, /#status = :claimed/)
})
