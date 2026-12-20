import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, ArrowRight, LogOut, Package, RefreshCw } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { endDemoSession } from '../auth/demoSession.js'
import { createInventory, createShelterRequest, getInventory, getMatches, getRequests } from '../services/warmrelayApi.js'
import './OperationsCenter.css'
import './CoordinatorManagement.css'

export default function CoordinatorLivePanel() {
  const navigate = useNavigate()
  const [apiState, setApiState] = useState({ status: 'loading', error: '', inventory: [], requests: [], matches: [] })
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const refresh = useCallback(() => {
    setApiState((current) => ({ ...current, status: 'loading', error: '' }))
    setReload((value) => value + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([getInventory({ signal: controller.signal }), getRequests({ signal: controller.signal }), getMatches({ signal: controller.signal })])
      .then(([inventory, requests, matches]) => setApiState({ status: 'live', error: '', inventory, requests, matches }))
      .catch((error) => {
        if (error.name !== 'AbortError') setApiState((current) => ({ ...current, status: 'error', error: error.message }))
      })
    return () => controller.abort()
  }, [reload])

  async function addInventory(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(true); setMessage('')
    try {
      await createInventory({ donorName: String(values.get('donorName')).trim(), itemType: values.get('itemType'), quantity: Number(values.get('quantity')), location: { latitude: Number(values.get('latitude')), longitude: Number(values.get('longitude')), label: String(values.get('donorName')).trim() } })
      form.reset()
      setMessage('Inventory added to the API.')
      refresh()
    } catch (error) { setMessage(error.message) } finally { setBusy(false) }
  }

  async function addRequest(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(true); setMessage('')
    try {
      await createShelterRequest({ shelterName: String(values.get('shelterName')).trim(), itemType: values.get('itemType'), requestedQuantity: Number(values.get('quantity')), urgency: values.get('urgency'), location: { latitude: Number(values.get('latitude')), longitude: Number(values.get('longitude')), label: String(values.get('shelterName')).trim() } })
      form.reset()
      setMessage('Shelter request added to the API.')
      refresh()
    } catch (error) { setMessage(error.message) } finally { setBusy(false) }
  }

  const live = apiState.status === 'live'
  const available = apiState.inventory.reduce((sum, item) => sum + (item.availableQuantity ?? item.quantity ?? 0), 0)
  const claimed = apiState.requests.reduce((sum, request) => sum + (request.claimedQuantity ?? 0), 0)
  const delivered = apiState.requests.reduce((sum, request) => sum + (request.deliveredQuantity ?? 0), 0)
  const inventoryById = new Map(apiState.inventory.map((item) => [item.itemId, item]))
  const requestById = new Map(apiState.requests.map((item) => [item.requestId, item]))

  function logout() {
    endDemoSession()
    navigate('/login', { replace: true })
  }

  return <section className="ops-page live-coordinator-page"><div className="ops-wrap">
    <header className="ops-topline"><div><span className="ops-eyebrow">COORDINATOR WORKSPACE</span><h1>WarmRelay <span>operations.</span></h1><p>Inventory, requests, matches, and delivery progress from the configured API.</p></div><div className="live-header-actions"><div className="live-api-badge"><span className={live ? 'live-api-dot' : 'live-api-dot live-api-off'}/>{live ? 'LIVE API DATA' : apiState.status === 'loading' ? 'CONNECTING' : 'API UNAVAILABLE'}</div><button className="ops-logout" type="button" onClick={logout}><LogOut size={15}/> Log out</button></div></header>
    {apiState.status === 'error' && <div className="live-api-error" role="alert"><AlertCircle size={18}/><span>{apiState.error}</span><button className="ops-button" onClick={refresh}>Retry</button></div>}
    {apiState.status === 'loading' && <div className="live-api-loading"><RefreshCw size={17}/> Loading API records…</div>}
    {message && <p className="ops-notice" role="status">{message}</p>}
    <div className="ops-metrics"><article className="metric-card"><span className="metric-icon"><Package size={18}/></span><span className="metric-label">AVAILABLE ITEMS</span><strong>{live ? available : '—'}</strong><small>{apiState.inventory.length} inventory records</small></article><article className="metric-card"><span className="metric-icon"><Package size={18}/></span><span className="metric-label">SHELTER REQUESTS</span><strong>{live ? apiState.requests.length : '—'}</strong><small>Live request records</small></article><article className="metric-card"><span className="metric-icon"><RefreshCw size={18}/></span><span className="metric-label">CLAIMED ITEMS</span><strong>{live ? claimed : '—'}</strong><small>Currently claimed, not delivered</small></article><article className="metric-card"><span className="metric-icon"><Package size={18}/></span><span className="metric-label">DELIVERED ITEMS</span><strong>{live ? delivered : '—'}</strong><small>From request delivery counters</small></article></div>
    {live && <section className="ops-panel coordinator-management"><div className="panel-heading"><div><span className="ops-eyebrow">LIVE API RECORDS</span><h2>Manage inventory and requests</h2></div><button className="ops-reset" onClick={refresh}><RefreshCw size={15}/> Refresh</button></div><div className="manager-forms"><form onSubmit={addInventory}><h3><Package size={16}/> Add inventory</h3><label>Collection point<input name="donorName" placeholder="Collection point name" required maxLength="120"/></label><div className="manager-fields"><label>Item<select name="itemType"><option value="blankets">Blankets</option><option value="coats">Coats</option><option value="winter kits">Winter kits</option></select></label><label>Quantity<input name="quantity" type="number" min="1" max="10000" defaultValue="10" required/></label></div><div className="manager-fields"><label>Latitude<input name="latitude" type="number" min="-90" max="90" step="any" required/></label><label>Longitude<input name="longitude" type="number" min="-180" max="180" step="any" required/></label></div><button className="ops-button ops-button-approve" type="submit" disabled={busy}>Add inventory</button></form><form onSubmit={addRequest}><h3><Package size={16}/> Add shelter request</h3><label>Shelter<input name="shelterName" placeholder="Shelter name" required maxLength="120"/></label><div className="manager-fields"><label>Item<select name="itemType"><option value="blankets">Blankets</option><option value="coats">Coats</option><option value="winter kits">Winter kits</option></select></label><label>Quantity<input name="quantity" type="number" min="1" max="10000" defaultValue="10" required/></label></div><div className="manager-fields"><label>Urgency<select name="urgency"><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option><option value="low">Low</option></select></label><span/></div><div className="manager-fields"><label>Latitude<input name="latitude" type="number" min="-90" max="90" step="any" required/></label><label>Longitude<input name="longitude" type="number" min="-180" max="180" step="any" required/></label></div><button className="ops-button ops-button-approve" type="submit" disabled={busy}>Add request</button></form></div>
      <div className="live-record-grid"><div><h3>Inventory</h3>{apiState.inventory.length ? apiState.inventory.map((item) => <div className="manager-request-row" key={item.itemId}><div><strong>{item.donorName || item.itemType}</strong><span>{item.itemType} · {item.availableQuantity ?? item.quantity} available</span></div><span className="pickup-id">{item.itemId}</span></div>) : <p className="role-empty">No inventory records.</p>}</div><div><h3>Shelter requests and delivery progress</h3>{apiState.requests.length ? apiState.requests.map((request) => <div className="manager-request-row" key={request.requestId}><div><strong>{request.shelterName || request.requestId}</strong><span>{request.itemType} · {request.claimedQuantity ?? 0} claimed · {request.deliveredQuantity ?? 0} delivered · {request.requestedQuantity ?? request.quantity} requested</span></div><span className="pickup-id">{request.status || 'OPEN'}</span></div>) : <p className="role-empty">No shelter requests.</p>}</div></div>
      <div className="live-matches"><h3>Current matches</h3>{apiState.matches.length ? apiState.matches.slice(0, 12).map((match) => <div className="live-match-row" key={`${match.itemId}-${match.requestId}`}><span>{inventoryById.get(match.itemId)?.donorName || match.itemId}</span><ArrowRight size={14}/><span>{requestById.get(match.requestId)?.shelterName || match.requestId}</span><strong>{match.suggestedQuantity} · {match.distanceKm} km</strong></div>) : <p className="role-empty">No current matches.</p>}<p className="claims-limit-note">Claim and delivery totals come from request counters. This API does not provide a claims-list endpoint.</p></div>
    </section>}
  </div></section>
}
