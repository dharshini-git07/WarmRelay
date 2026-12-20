const DEFAULT_API_BASE_URL = 'https://7j0k5p7nl3.execute-api.ap-south-1.amazonaws.com'
export const API_BASE_URL = (import.meta.env.VITE_WARMRELAY_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/+$/, '')

async function request(path, { method = 'GET', body, signal } = {}) {
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('WarmRelay API could not be reached. Check the network and API CORS configuration.', { cause: error })
  }
  let payload = {}
  try { payload = await response.json() } catch { /* use the HTTP status below */ }
  if (!response.ok) throw new Error(payload.message || `WarmRelay API returned ${response.status}.`)
  return payload
}

export async function getInventory({ itemType, signal } = {}) {
  const query = itemType ? `?itemType=${encodeURIComponent(itemType)}` : ''
  const payload = await request(`/inventory${query}`, { signal })
  return payload.items ?? []
}

export async function createInventory(item) {
  return request('/inventory', { method: 'POST', body: item })
}

export async function getRequests({ signal } = {}) {
  const payload = await request('/requests', { signal })
  return payload.requests ?? []
}

export async function createShelterRequest(requestData) {
  return request('/requests', { method: 'POST', body: requestData })
}

export async function getMatches({ maxDistanceKm = 100, signal } = {}) {
  const payload = await request(`/matches?maxDistanceKm=${encodeURIComponent(maxDistanceKm)}`, { signal })
  return payload.matches ?? []
}

export async function createClaim(claim) {
  return request('/claims', { method: 'POST', body: claim })
}

export async function cancelClaim({ claimId, claimToken }) {
  return request('/claims/cancel', { method: 'POST', body: { claimId, claimToken } })
}

export async function confirmDelivery({ claimId, claimToken }) {
  return request('/deliveries/confirm', { method: 'POST', body: { claimId, claimToken } })
}
