// WarmRelay API handlers. Inventory and request records live in tables created
// outside this stack; the only table created by this stack stores claims.
const { createHash, randomBytes, randomUUID } = require('node:crypto')
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb')
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  ScanCommand,
  TransactWriteCommand,
} = require('@aws-sdk/lib-dynamodb')

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
})

const TABLES = {
  inventory: process.env.INVENTORY_TABLE,
  requests: process.env.REQUESTS_TABLE,
  claims: process.env.CLAIMS_TABLE,
}
const URGENCY_WEIGHT = { low: 1, medium: 2, high: 3, critical: 4 }
const VALID_URGENCIES = new Set(Object.keys(URGENCY_WEIGHT))
const ACTIVE_REQUEST_STATUSES = new Set([
  'OPEN', 'PARTIALLY_FULFILLED', 'PENDING', 'ACTIVE', 'REQUESTED',
])

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message)
    this.statusCode = statusCode
  }
}

function response(statusCode, payload) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    body: JSON.stringify(payload),
  }
}

function readBody(event) {
  if (!event.body) throw new HttpError(400, 'A JSON request body is required.')
  let body
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body
    body = JSON.parse(raw)
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON.')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Request body must be a JSON object.')
  }
  return body
}

function requiredText(value, field, maxLength = 120) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw new HttpError(400, `${field} must be a non-empty string of at most ${maxLength} characters.`)
  }
  return value.trim()
}

function positiveInteger(value, field) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new HttpError(400, `${field} must be a positive whole number.`)
  }
  return value
}

function validateLocation(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'location must include latitude and longitude.')
  }
  const { latitude, longitude } = value
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
      || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new HttpError(400, 'location latitude/longitude are outside their valid ranges.')
  }
  const location = { latitude, longitude }
  if (value.label !== undefined) location.label = requiredText(value.label, 'location.label', 160)
  return location
}

function normalizeItemType(value) {
  return requiredText(value, 'itemType', 80).toLocaleLowerCase('en')
}

function validateUrgency(value) {
  if (typeof value !== 'string' || !VALID_URGENCIES.has(value.toLowerCase())) {
    throw new HttpError(400, 'urgency must be low, medium, high, or critical.')
  }
  return value.toLowerCase()
}

async function scanAll(tableName) {
  const items = []
  let ExclusiveStartKey
  do {
    const page = await client.send(new ScanCommand({ TableName: tableName, ExclusiveStartKey }))
    items.push(...(page.Items || []))
    ExclusiveStartKey = page.LastEvaluatedKey
  } while (ExclusiveStartKey)
  return items
}

async function getRecord(tableName, keyName, keyValue) {
  const result = await client.send(new GetCommand({
    TableName: tableName,
    Key: { [keyName]: keyValue },
    ConsistentRead: true,
  }))
  return result.Item
}

function haversineKm(first, second) {
  const radians = (degrees) => degrees * Math.PI / 180
  const latitudeDelta = radians(second.latitude - first.latitude)
  const longitudeDelta = radians(second.longitude - first.longitude)
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(first.latitude)) * Math.cos(radians(second.latitude))
    * Math.sin(longitudeDelta / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

async function getInventory(event) {
  let items = await scanAll(TABLES.inventory)
  const itemType = event.queryStringParameters?.itemType?.trim().toLocaleLowerCase('en')
  if (itemType) items = items.filter((item) => item.itemType?.toLocaleLowerCase('en') === itemType)
  return response(200, { items })
}

async function createInventory(event) {
  const body = readBody(event)
  const itemType = normalizeItemType(body.itemType)
  const quantity = positiveInteger(body.quantity, 'quantity')
  const location = validateLocation(body.location)
  const item = {
    itemId: randomUUID(),
    itemType,
    quantity,
    availableQuantity: quantity,
    location,
    donorName: requiredText(body.donorName, 'donorName'),
    status: 'AVAILABLE',
    createdAt: new Date().toISOString(),
  }
  await client.send(new PutCommand({
    TableName: TABLES.inventory,
    Item: item,
    ConditionExpression: 'attribute_not_exists(itemId)',
  }))
  return response(201, { item })
}

async function getRequests() {
  const items = (await scanAll(TABLES.requests)).map(normalizeRequest)
  return response(200, { requests: items })
}

// Older request rows use `quantity` and may not have claim/delivery counters.
// Spread first so every existing field, including status, remains unchanged.
function normalizeRequest(request) {
  return {
    ...request,
    requestedQuantity: request.requestedQuantity === undefined
      ? request.quantity
      : request.requestedQuantity,
    claimedQuantity: request.claimedQuantity === undefined ? 0 : request.claimedQuantity,
    deliveredQuantity: request.deliveredQuantity === undefined ? 0 : request.deliveredQuantity,
  }
}

function isActiveRequest(request) {
  if (request.status === undefined) return true
  if (typeof request.status !== 'string') return false
  const normalizedStatus = request.status.trim().toUpperCase().replace(/[ -]+/g, '_')
  return ACTIVE_REQUEST_STATUSES.has(normalizedStatus)
}

function requestStatusCondition(request) {
  return request.status === undefined
    ? 'attribute_not_exists(#status)'
    : '#status = :observedStatus'
}

function requestCounterCondition(request, field, expressionValue) {
  return request[field] === undefined
    ? `attribute_not_exists(${field})`
    : `${field} = ${expressionValue}`
}

function requestStateConditions(sourceRequest, request, includeQuantity = false) {
  const conditions = [
    requestStatusCondition(sourceRequest),
    requestCounterCondition(sourceRequest, 'claimedQuantity', ':oldClaimed'),
    requestCounterCondition(sourceRequest, 'deliveredQuantity', ':oldDelivered'),
  ]
  const values = {
    ...(sourceRequest.status === undefined ? {} : { ':observedStatus': sourceRequest.status }),
    ...(sourceRequest.claimedQuantity === undefined ? {} : { ':oldClaimed': request.claimedQuantity }),
    ...(sourceRequest.deliveredQuantity === undefined ? {} : { ':oldDelivered': request.deliveredQuantity }),
  }
  if (includeQuantity) {
    if (sourceRequest.requestedQuantity === undefined) {
      conditions.push('attribute_not_exists(requestedQuantity)', 'quantity = :legacyQuantity')
      values[':legacyQuantity'] = request.requestedQuantity
    } else {
      conditions.push('requestedQuantity = :requested')
      values[':requested'] = request.requestedQuantity
    }
  }
  return { condition: conditions.join(' AND '), values }
}

async function createRequest(event) {
  const body = readBody(event)
  const urgency = validateUrgency(body.urgency)
  const item = {
    requestId: randomUUID(),
    shelterName: requiredText(body.shelterName, 'shelterName'),
    itemType: normalizeItemType(body.itemType),
    requestedQuantity: positiveInteger(body.requestedQuantity, 'requestedQuantity'),
    urgency,
    location: validateLocation(body.location),
    claimedQuantity: 0,
    deliveredQuantity: 0,
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  }
  await client.send(new PutCommand({
    TableName: TABLES.requests,
    Item: item,
    ConditionExpression: 'attribute_not_exists(requestId)',
  }))
  return response(201, { request: item })
}

async function getMatches(event) {
  const [inventory, requests] = await Promise.all([
    scanAll(TABLES.inventory),
    scanAll(TABLES.requests),
  ])
  const maxDistanceKm = event.queryStringParameters?.maxDistanceKm === undefined
    ? 100
    : Number(event.queryStringParameters.maxDistanceKm)
  if (!Number.isFinite(maxDistanceKm) || maxDistanceKm < 0 || maxDistanceKm > 20000) {
    throw new HttpError(400, 'maxDistanceKm must be between 0 and 20000.')
  }
  const matches = []
  for (const sourceRequest of requests) {
    const request = normalizeRequest(sourceRequest)
    if (!isActiveRequest(request) || !request.location
        || typeof request.itemType !== 'string' || !Number.isFinite(request.requestedQuantity)) continue
    const needed = request.requestedQuantity
      - (request.claimedQuantity || 0) - (request.deliveredQuantity || 0)
    if (needed <= 0) continue
    for (const item of inventory) {
      if (!item.location || item.itemType?.toLocaleLowerCase('en')
          !== request.itemType?.toLocaleLowerCase('en')) continue
      const available = item.availableQuantity ?? item.quantity
      if (!Number.isFinite(available) || available <= 0) continue
      const distanceKm = haversineKm(item.location, request.location)
      if (distanceKm > maxDistanceKm) continue
      const quantity = Math.min(available, needed)
      const urgency = URGENCY_WEIGHT[request.urgency] || URGENCY_WEIGHT.low
      matches.push({
        itemId: item.itemId,
        requestId: request.requestId,
        itemType: item.itemType,
        availableQuantity: available,
        neededQuantity: needed,
        suggestedQuantity: quantity,
        urgency: request.urgency,
        distanceKm: Number(distanceKm.toFixed(1)),
        // Higher urgency ranks first; then closer handoffs and better quantity fit.
        score: Number((urgency * 100 + Math.max(0, 100 - distanceKm)
          + (quantity / Math.max(needed, 1)) * 10).toFixed(1)),
      })
    }
  }
  matches.sort((a, b) => b.score - a.score)
  return response(200, { matches })
}

async function createClaim(event) {
  const body = readBody(event)
  const itemId = requiredText(body.itemId, 'itemId', 80)
  const requestId = requiredText(body.requestId, 'requestId', 80)
  const volunteerName = requiredText(body.volunteerName, 'volunteerName')
  const quantity = positiveInteger(body.quantity, 'quantity')
  const [item, sourceRequest] = await Promise.all([
    getRecord(TABLES.inventory, 'itemId', itemId),
    getRecord(TABLES.requests, 'requestId', requestId),
  ])
  if (!item) throw new HttpError(404, 'Inventory item was not found.')
  if (!sourceRequest) throw new HttpError(404, 'Shelter request was not found.')
  const request = normalizeRequest(sourceRequest)
  if (item.itemType?.toLocaleLowerCase('en') !== request.itemType?.toLocaleLowerCase('en')) {
    throw new HttpError(400, 'Inventory and request item types must match.')
  }
  const available = item.availableQuantity ?? item.quantity
  const hasAvailableQuantity = Number.isSafeInteger(item.availableQuantity)
  const inventoryCondition = hasAvailableQuantity
    ? 'availableQuantity = :observed AND availableQuantity >= :quantity'
    : 'attribute_not_exists(availableQuantity) AND quantity = :observed AND quantity >= :quantity'
  const claimed = request.claimedQuantity || 0
  const delivered = request.deliveredQuantity || 0
  const requested = request.requestedQuantity
  if (!Number.isSafeInteger(available) || !Number.isSafeInteger(claimed)
      || !Number.isSafeInteger(delivered) || !Number.isSafeInteger(requested)) {
    throw new HttpError(409, 'Inventory or request record is missing valid quantity fields.')
  }
  if (!isActiveRequest(request)) {
    throw new HttpError(409, 'This shelter request is no longer accepting claims.')
  }
  if (quantity > available || claimed + delivered + quantity > requested) {
    throw new HttpError(409, 'The requested claim quantity is no longer available.')
  }

  const claimId = randomUUID()
  const claimToken = randomBytes(32).toString('hex')
  const claim = {
    claimId,
    itemId,
    requestId,
    volunteerName,
    quantity,
    status: 'CLAIMED',
    tokenHash: createHash('sha256').update(claimToken).digest('hex'),
    previousRequestStatusPresent: sourceRequest.status !== undefined,
    previousRequestStatus: sourceRequest.status,
    createdAt: new Date().toISOString(),
  }
  const statusCondition = requestStatusCondition(sourceRequest)
  const claimedCondition = requestCounterCondition(sourceRequest, 'claimedQuantity', ':oldClaimed')
  const deliveredCondition = requestCounterCondition(sourceRequest, 'deliveredQuantity', ':delivered')
  const requestConditionValues = {
    ...(sourceRequest.status === undefined ? {} : { ':observedStatus': sourceRequest.status }),
    ...(sourceRequest.claimedQuantity === undefined ? {} : { ':oldClaimed': claimed }),
    ...(sourceRequest.deliveredQuantity === undefined ? {} : { ':delivered': delivered }),
    ...(sourceRequest.requestedQuantity === undefined ? {} : { ':requested': requested }),
    ...(sourceRequest.requestedQuantity === undefined ? { ':legacyQuantity': requested } : {}),
  }
  // The quantity predicate reads either the legacy quantity attribute or the
  // newer requestedQuantity attribute without rewriting either one.
  const quantityConditionWithValue = sourceRequest.requestedQuantity === undefined
    ? 'attribute_not_exists(requestedQuantity) AND quantity = :legacyQuantity'
    : 'requestedQuantity = :requested'
  await client.send(new TransactWriteCommand({
    TransactItems: [
      {
        Update: {
          TableName: TABLES.inventory,
          Key: { itemId },
          UpdateExpression: hasAvailableQuantity
            ? 'SET availableQuantity = availableQuantity - :quantity'
            : 'SET availableQuantity = quantity - :quantity',
          ConditionExpression: inventoryCondition,
          ExpressionAttributeValues: { ':quantity': quantity, ':observed': available },
        },
      },
      {
        Update: {
          TableName: TABLES.requests,
          Key: { requestId },
          UpdateExpression: 'SET claimedQuantity = :newClaimed, deliveredQuantity = if_not_exists(deliveredQuantity, :zero)',
          ConditionExpression: `${statusCondition} AND ${claimedCondition} AND ${deliveredCondition} AND ${quantityConditionWithValue} AND :newTotal <= :requested`,
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ...requestConditionValues,
            ':newClaimed': claimed + quantity,
            ':requested': requested,
            ':newTotal': claimed + delivered + quantity,
            ':zero': 0,
          },
        },
      },
      {
        Put: {
          TableName: TABLES.claims,
          Item: claim,
          ConditionExpression: 'attribute_not_exists(claimId)',
        },
      },
    ],
  }))
  const { tokenHash, previousRequestStatusPresent, previousRequestStatus, ...publicClaim } = claim
  return response(201, { claim: publicClaim, claimToken })
}

function validateClaimToken(body, claim) {
  const token = requiredText(body.claimToken, 'claimToken', 128)
  const providedHash = createHash('sha256').update(token).digest('hex')
  if (providedHash !== claim.tokenHash) throw new HttpError(403, 'Invalid claim token.')
}

async function cancelClaim(event) {
  const body = readBody(event)
  const claimId = requiredText(body.claimId, 'claimId', 80)
  const claim = await getRecord(TABLES.claims, 'claimId', claimId)
  if (!claim) throw new HttpError(404, 'Claim was not found.')
  validateClaimToken(body, claim)
  if (claim.status !== 'CLAIMED') throw new HttpError(409, 'Only an active claim can be cancelled.')
  const sourceRequest = await getRecord(TABLES.requests, 'requestId', claim.requestId)
  if (!sourceRequest) throw new HttpError(409, 'The claim request record is missing.')
  const request = normalizeRequest(sourceRequest)
  const oldClaimed = request.claimedQuantity
  const oldDelivered = request.deliveredQuantity
  if (!Number.isSafeInteger(oldClaimed) || !Number.isSafeInteger(oldDelivered)
      || oldClaimed < claim.quantity) {
    throw new HttpError(409, 'Request claim quantities are inconsistent.')
  }
  const requestConditions = requestStateConditions(sourceRequest, request)
  let restoredStatus = 'OPEN'
  if (oldDelivered > 0) restoredStatus = 'PARTIALLY_FULFILLED'
  else if (claim.previousRequestStatusPresent === true) restoredStatus = claim.previousRequestStatus
  else if (claim.previousRequestStatusPresent === false) restoredStatus = undefined

  const cancelledAt = new Date().toISOString()
  const requestUpdate = restoredStatus === undefined
    ? 'SET claimedQuantity = :newClaimed REMOVE #status'
    : 'SET claimedQuantity = :newClaimed, #status = :restoredStatus'
  await client.send(new TransactWriteCommand({
    TransactItems: [
      {
        Update: {
          TableName: TABLES.inventory,
          Key: { itemId: claim.itemId },
          UpdateExpression: 'ADD availableQuantity :quantity',
          ConditionExpression: 'attribute_exists(itemId)',
          ExpressionAttributeValues: { ':quantity': claim.quantity },
        },
      },
      {
        Update: {
          TableName: TABLES.requests,
          Key: { requestId: claim.requestId },
          UpdateExpression: requestUpdate,
          ConditionExpression: requestConditions.condition,
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ...requestConditions.values,
            ':newClaimed': oldClaimed - claim.quantity,
            ...(restoredStatus === undefined ? {} : { ':restoredStatus': restoredStatus }),
          },
        },
      },
      {
        Update: {
          TableName: TABLES.claims,
          Key: { claimId },
          UpdateExpression: 'SET #status = :cancelled, cancelledAt = :cancelledAt',
          ConditionExpression: '#status = :claimed AND tokenHash = :tokenHash',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':claimed': 'CLAIMED', ':cancelled': 'CANCELLED',
            ':cancelledAt': cancelledAt, ':tokenHash': claim.tokenHash,
          },
        },
      },
    ],
  }))
  return response(200, { claimId, status: 'CANCELLED', cancelledAt })
}

async function confirmDelivery(event) {
  const body = readBody(event)
  const claimId = requiredText(body.claimId, 'claimId', 80)
  const claim = await getRecord(TABLES.claims, 'claimId', claimId)
  if (!claim) throw new HttpError(404, 'Claim was not found.')
  validateClaimToken(body, claim)
  if (claim.status !== 'CLAIMED') throw new HttpError(409, 'Only an active claim can be delivered.')
  const sourceRequest = await getRecord(TABLES.requests, 'requestId', claim.requestId)
  if (!sourceRequest) throw new HttpError(409, 'The claim request record is missing.')
  const request = normalizeRequest(sourceRequest)
  const oldClaimed = request.claimedQuantity
  const oldDelivered = request.deliveredQuantity
  const requestedQuantity = request.requestedQuantity
  if (!Number.isSafeInteger(oldClaimed) || !Number.isSafeInteger(oldDelivered)
      || !Number.isSafeInteger(requestedQuantity) || oldClaimed < claim.quantity
      || oldDelivered + claim.quantity > requestedQuantity) {
    throw new HttpError(409, 'Request quantities are inconsistent; delivery cannot be confirmed.')
  }
  if (!isActiveRequest(request)) throw new HttpError(409, 'This shelter request is no longer active.')
  const newDelivered = oldDelivered + claim.quantity
  const newClaimed = oldClaimed - claim.quantity
  const status = newDelivered >= requestedQuantity ? 'FULFILLED' : 'PARTIALLY_FULFILLED'
  const deliveredAt = new Date().toISOString()
  const requestConditions = requestStateConditions(sourceRequest, request, true)

  await client.send(new TransactWriteCommand({
    TransactItems: [
      {
        Update: {
          TableName: TABLES.requests,
          Key: { requestId: claim.requestId },
          UpdateExpression: 'SET claimedQuantity = :newClaimed, deliveredQuantity = :newDelivered, #status = :status',
          ConditionExpression: requestConditions.condition,
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ...requestConditions.values,
            ':newClaimed': newClaimed, ':newDelivered': newDelivered,
            ':status': status,
          },
        },
      },
      {
        Update: {
          TableName: TABLES.claims,
          Key: { claimId },
          UpdateExpression: 'SET #status = :delivered, deliveredAt = :deliveredAt',
          ConditionExpression: '#status = :claimed AND tokenHash = :tokenHash',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':claimed': 'CLAIMED', ':delivered': 'DELIVERED',
            ':deliveredAt': deliveredAt, ':tokenHash': claim.tokenHash,
          },
        },
      },
    ],
  }))
  return response(200, { claimId, requestId: claim.requestId, status: 'DELIVERED', deliveredAt })
}

const routes = {
  'GET /inventory': getInventory,
  'POST /inventory': createInventory,
  'GET /requests': getRequests,
  'POST /requests': createRequest,
  'GET /matches': getMatches,
  'POST /claims': createClaim,
  'POST /claims/cancel': cancelClaim,
  'POST /deliveries/confirm': confirmDelivery,
}

exports.handler = async (event) => {
  try {
    const route = event.routeKey || `${event.requestContext?.http?.method} ${event.rawPath}`
    const handle = routes[route]
    if (!handle) return response(404, { message: 'Route not found.' })
    return await handle(event)
  } catch (error) {
    if (error instanceof HttpError) return response(error.statusCode, { message: error.message })
    if (error?.name === 'ConditionalCheckFailedException'
        || error?.name === 'TransactionCanceledException') {
      return response(409, { message: 'The records changed or are no longer available. Refresh and try again.' })
    }
    console.error('WarmRelay request failed', { name: error?.name, message: error?.message })
    return response(500, { message: 'An unexpected server error occurred.' })
  }
}
