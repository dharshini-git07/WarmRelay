/** Deterministic replacement matching rules, kept independent of React and AWS. */
const urgencyRank = { critical: 4, high: 3, medium: 2, low: 1 }

function distanceKm(a, b) {
  const rad = (value) => (value * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLon = rad(b.longitude - a.longitude)
  const lat1 = rad(a.latitude)
  const lat2 = rad(b.latitude)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

/** Filter by item/available quantity/available volunteer; prioritize urgency, then proximity. */
export function findReplacementOptions({ inventory, volunteers, request, excludedInventoryId }) {
  const byId = new Map(volunteers.map((person) => [person.id, person]))
  return inventory
    .filter((point) => point.id !== excludedInventoryId && point.itemType === request.itemType && point.availableQuantity >= request.quantity)
    .map((point) => ({ point, volunteer: byId.get(point.volunteerId) }))
    .filter(({ volunteer }) => volunteer?.available)
    .map(({ point, volunteer }) => ({
      inventoryId: point.id,
      inventoryName: point.name,
      volunteerId: volunteer.id,
      volunteerName: volunteer.name,
      quantity: request.quantity,
      distanceKm: Math.round(distanceKm(point.location, request.location) * 10) / 10,
      urgency: request.urgency,
    }))
    .sort((a, b) => (urgencyRank[b.urgency] - urgencyRank[a.urgency]) || (a.distanceKm - b.distanceKm))
}
