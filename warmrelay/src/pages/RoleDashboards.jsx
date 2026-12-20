import { useEffect, useState } from 'react'
import { ArrowRight, Check, Clock3, Hand, LogOut, MapPin, PackageCheck, Plus, RefreshCw, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { endDemoSession } from '../auth/demoSession.js'
import { cancelClaim, confirmDelivery, createClaim, createShelterRequest, getInventory, getMatches, getRequests } from '../services/warmrelayApi.js'
import '../auth/demoSession.css'
import './RoleDashboards.css'

async function loadVolunteerData(signal) {
  const [matches, inventory, requests] = await Promise.all([getMatches({ signal }), getInventory({ signal }), getRequests({ signal })])
  return { matches, inventory, requests }
}

async function loadShelterData(signal) {
  const [requests, inventory, matches] = await Promise.all([getRequests({ signal }), getInventory({ signal }), getMatches({ signal })])
  return { requests, inventory, matches }
}

function DemoShell({ role, title, subtitle, apiStatus, children }) {
  const navigate = useNavigate()
  function logout() {
    endDemoSession()
    navigate('/login', { replace: true })
  }
  const apiLabel = { loading: 'API LOADING', live: 'LIVE API DATA', error: 'API UNAVAILABLE' }[apiStatus]
  return <section className="role-page"><div className="role-wrap"><header className="role-header"><div><span className="role-eyebrow">{role.toUpperCase()} WORKSPACE</span><h1>{title}</h1><p>{subtitle}</p></div><div className="role-session"><span className="role-demo-badge"><span/> DEMO ROLE</span><span className={`role-api-badge role-api-${apiStatus}`}>{apiLabel}</span><button className="ops-logout" onClick={logout} type="button"><LogOut size={15}/> Log out</button></div></header>{children}</div></section>
}

function LoadState({ status, error, retry }) {
  if (status === 'loading') return <div className="role-panel role-load"><RefreshCw size={17}/> Loading live WarmRelay data…</div>
  if (status === 'error') return <div className="role-panel role-load role-load-error"><p>{error}</p><button className="role-button role-button-primary" onClick={retry}>Retry API request</button></div>
  return null
}

function useApiData(loader) {
  const [result, setResult] = useState({ status: 'loading', data: null, error: '' })
  const [reloadKey, setReloadKey] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    loader(controller.signal).then((data) => setResult({ status: 'live', data, error: '' })).catch((error) => {
      if (error.name !== 'AbortError') setResult({ status: 'error', data: null, error: error.message })
    })
    return () => controller.abort()
  }, [loader, reloadKey])
  return { ...result, retry: () => { setResult({ status: 'loading', data: null, error: '' }); setReloadKey((value) => value + 1) } }
}

export function VolunteerDashboard() {
  const api = useApiData(loadVolunteerData)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [activeClaim, setActiveClaim] = useState(null)

  async function claimMatch(match) {
    setBusy(match.itemId)
    setNotice('')
    try {
      const response = await createClaim({ itemId: match.itemId, requestId: match.requestId, volunteerName: 'Demo Volunteer', quantity: match.suggestedQuantity })
      setActiveClaim({ ...response.claim, claimToken: response.claimToken })
      api.retry()
      setNotice('Claim created in WarmRelay. Keep the token below until delivery is confirmed.')
    } catch (error) { setNotice(error.message) } finally { setBusy('') }
  }

  async function cancelActiveClaim() {
    if (!activeClaim) return
    setBusy(activeClaim.itemId)
    try {
      await cancelClaim({ claimId: activeClaim.claimId, claimToken: activeClaim.claimToken })
      setActiveClaim(null)
      setNotice('Claim cancelled. The API restored its available inventory.')
      api.retry()
    } catch (error) { setNotice(error.message) } finally { setBusy('') }
  }

  async function deliverActiveClaim() {
    if (!activeClaim) return
    setBusy(activeClaim.itemId)
    try {
      await confirmDelivery({ claimId: activeClaim.claimId, claimToken: activeClaim.claimToken })
      setActiveClaim({ ...activeClaim, status: 'DELIVERED' })
      setNotice('Delivery confirmed by WarmRelay.')
      api.retry()
    } catch (error) { setNotice(error.message) } finally { setBusy('') }
  }

  const matches = api.data?.matches ?? []
  const inventory = api.data?.inventory ?? []
  const requests = api.data?.requests ?? []
  const itemById = new Map(inventory.map((item) => [item.itemId, item]))
  const requestById = new Map(requests.map((item) => [item.requestId, item]))

  return <DemoShell role="Volunteer" title="Available pickups" subtitle="Claim a matched allocation and confirm delivery." apiStatus={api.status}>
    {api.status !== 'live' ? <LoadState status={api.status} error={api.error} retry={api.retry}/> : <>
      {notice && <p className="role-feedback" role="status">{notice}</p>}
      {activeClaim && <section className="role-panel active-claim"><div className="role-panel-heading"><div><span className="role-eyebrow">YOUR CLAIM</span><h2>{activeClaim.status === 'DELIVERED' ? 'Delivery complete' : 'Claim in progress'}</h2></div><span className={`role-status ${activeClaim.status === 'DELIVERED' ? 'role-status-delivered' : 'role-status-accepted'}`}>{activeClaim.status}</span></div><p>Claim {activeClaim.claimId} · {activeClaim.quantity} items</p>{activeClaim.status === 'CLAIMED' && <><label className="claim-token-label">One-time delivery token<code>{activeClaim.claimToken}</code></label><div className="pickup-actions"><button className="role-button role-button-primary" onClick={deliverActiveClaim} disabled={Boolean(busy)}><Check size={16}/> Confirm delivery</button><button className="role-button role-button-muted" onClick={cancelActiveClaim} disabled={Boolean(busy)}><X size={16}/> Cancel claim</button></div></>}</section>}
      <section className="role-panel"><div className="role-panel-heading"><div><span className="role-eyebrow">LIVE MATCHES</span><h2>Available allocations</h2></div><span className="role-panel-note">{matches.length} matches</span></div>{matches.length ? <div className="pickup-list">{matches.map((match) => { const item = itemById.get(match.itemId); const request = requestById.get(match.requestId); return <article className="pickup-card" key={`${match.itemId}-${match.requestId}`}><div className="pickup-card-top"><span className="pickup-id">{match.requestId}</span><span className="role-status role-status-assigned">{String(match.urgency || 'open').toUpperCase()}</span></div><div className="match-title"><strong>{item?.donorName || match.itemType}</strong><span>{request?.shelterName || 'Shelter request'} · {match.itemType}</span></div><div className="pickup-route"><div><span className="pickup-route-icon"><MapPin size={17}/></span><small>COLLECTION</small><strong>{item?.location?.label || item?.donorName || match.itemId}</strong></div><ArrowRight size={17}/><div><span className="pickup-route-icon"><Hand size={17}/></span><small>REQUESTED BY</small><strong>{request?.shelterName || match.requestId}</strong></div></div><div className="pickup-item"><PackageCheck size={16}/>{match.suggestedQuantity} {match.itemType} · {match.distanceKm} km</div><button className="role-button role-button-primary" onClick={() => claimMatch(match)} disabled={Boolean(busy) || (activeClaim?.status === 'CLAIMED') || match.suggestedQuantity < 1}>{busy === match.itemId ? 'Claiming…' : 'Claim allocation'}</button></article> })}</div> : <p className="role-empty">No live matches are available right now.</p>}</section>
    </>}
  </DemoShell>
}

export function ShelterDashboard() {
  const api = useApiData(loadShelterData)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [shelterName, setShelterName] = useState('Hope Shelter')

  async function submitRequest(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(true)
    setNotice('')
    try {
      await createShelterRequest({ shelterName: String(values.get('shelterName')).trim(), itemType: values.get('itemType'), requestedQuantity: Number(values.get('quantity')), urgency: values.get('urgency'), location: { latitude: Number(values.get('latitude')), longitude: Number(values.get('longitude')), label: String(values.get('shelterName')).trim() } })
      setShelterName(String(values.get('shelterName')).trim())
      setNotice('Request submitted to WarmRelay.')
      form.reset()
      api.retry()
    } catch (error) { setNotice(error.message) } finally { setBusy(false) }
  }

  const ownRequests = (api.data?.requests ?? []).filter((request) => request.shelterName?.trim().toLowerCase() === shelterName.trim().toLowerCase())
  const inventoryById = new Map((api.data?.inventory ?? []).map((item) => [item.itemId, item]))
  const requestMatches = api.data?.matches ?? []

  return <DemoShell role="Shelter" title="Shelter requests" subtitle="Submit a need and follow its allocation progress." apiStatus={api.status}>
    <section className="role-panel shelter-submit-panel"><div className="role-panel-heading"><div><span className="role-eyebrow">NEW REQUEST</span><h2>Request winter supplies</h2></div></div><form className="shelter-request-form shelter-live-form" onSubmit={submitRequest}><label>Shelter name<input name="shelterName" value={shelterName} onChange={(event) => setShelterName(event.target.value)} required maxLength="120"/></label><label>Item<select name="itemType"><option value="blankets">Blankets</option><option value="coats">Coats</option><option value="thermal layers">Thermal layers</option><option value="winter kits">Winter kits</option></select></label><label>Quantity<input name="quantity" type="number" min="1" max="10000" defaultValue="10" required/></label><label>Urgency<select name="urgency"><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option><option value="low">Low</option></select></label><label>Latitude<input name="latitude" type="number" step="any" min="-90" max="90" placeholder="Shelter latitude" required/></label><label>Longitude<input name="longitude" type="number" step="any" min="-180" max="180" placeholder="Shelter longitude" required/></label><button className="role-button role-button-primary" type="submit" disabled={busy || api.status !== 'live'}><Plus size={16}/>{busy ? 'Submitting…' : 'Submit live request'}</button></form>{notice && <p className="role-feedback" role="status">{notice}</p>}</section>
    {api.status !== 'live' ? <LoadState status={api.status} error={api.error} retry={api.retry}/> : <><section className="role-panel"><div className="role-panel-heading"><div><span className="role-eyebrow">AVAILABLE INVENTORY</span><h2>Items with stock</h2></div><span className="role-panel-note">Live records</span></div>{api.data.inventory.length ? <div className="shelter-inventory-list">{api.data.inventory.filter((item) => (item.availableQuantity ?? item.quantity ?? 0) > 0).map((item) => <div className="manager-request-row" key={item.itemId}><div><strong>{item.donorName || item.itemType}</strong><span>{item.itemType} · {item.availableQuantity ?? item.quantity} available</span></div><span className="pickup-id">{item.location?.label || 'Collection point'}</span></div>)}</div> : <p className="role-empty">No inventory records.</p>}</section><section className="role-panel"><div className="role-panel-heading"><div><span className="role-eyebrow">LIVE REQUESTS</span><h2>{shelterName || 'Shelter'} requests</h2></div><span className="role-panel-note">{ownRequests.length} requests</span></div>{ownRequests.length ? <div className="shelter-request-list">{ownRequests.map((request) => { const claimed = request.claimedQuantity ?? 0; const delivered = request.deliveredQuantity ?? 0; const matching = requestMatches.filter((match) => match.requestId === request.requestId); const allocations = (api.data?.inventory ?? []).filter((item) => item.itemType?.toLowerCase() === request.itemType?.toLowerCase() && (item.availableQuantity ?? item.quantity) > 0); return <article className="shelter-request-card" key={request.requestId}><div className="shelter-request-main"><div className="shelter-request-icon"><Hand size={18}/></div><div><span className="pickup-id">{request.requestId}</span><h3>{request.requestedQuantity} {request.itemType}</h3><p>{request.urgency || 'Standard'} urgency · {request.status || 'Open'}</p></div></div><span className={`role-status ${delivered >= request.requestedQuantity ? 'role-status-delivered' : 'role-status-assigned'}`}>{delivered >= request.requestedQuantity ? 'Delivered' : `${delivered} / ${request.requestedQuantity} delivered`}</span><div className="shelter-request-details"><Clock3 size={15}/>Claimed {claimed} · Delivered {delivered} · {matching.length} current matches</div>{matching.length > 0 && <div className="live-allocation-details">{matching.map((match) => { const item = inventoryById.get(match.itemId); return <span key={match.itemId}><PackageCheck size={14}/>{item?.donorName || match.itemType}: {match.suggestedQuantity} available</span> })}</div>}{matching.length === 0 && allocations.length > 0 && <div className="live-allocation-details"><span><PackageCheck size={14}/>{allocations.length} inventory sources have stock</span></div>}</article> })}</div> : <p className="role-empty">No live requests for this shelter name.</p>}</section></>}
  </DemoShell>
}
