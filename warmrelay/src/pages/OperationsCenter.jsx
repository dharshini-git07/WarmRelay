import { useState } from 'react'
import { Activity, AlertTriangle, ArrowRight, Check, CheckCircle2, Clock3, Hand, LogOut, MapPin, Package, RefreshCw, ShieldCheck, Snowflake, Users, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { endDemoSession } from '../auth/demoSession.js'
import { createDemoScenario, ReallocationEngine } from '../agent/reallocationEngine.js'
import './OperationsCenter.css'
import './CoordinatorManagement.css'
import '../auth/demoSession.css'

const stageIcons = { OBSERVE: Snowflake, INVESTIGATE: MapPin, REASON: Activity, PLAN: RefreshCw, 'HUMAN APPROVAL': Hand, EXECUTE: CheckCircle2, READY: Check }
const time = (timestamp) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(timestamp)

function StatusPill({ status }) {
  const labels = { 'awaiting-approval': 'Awaiting approval', 'no-alternative': 'No suitable replacement', approved: 'Approved', rejected: 'Rejected', active: 'Active', rerouted: 'Rerouted' }
  return <span className={`ops-status status-${status}`}>{labels[status] ?? status}</span>
}

function AllocationList({ allocations, inventory, volunteers, compact = false }) {
  const active = allocations.filter((allocation) => allocation.status === 'active' || (compact && allocation.status === 'proposed'))
  if (!active.length) return <p className="ops-empty">No active allocations.</p>
  return <div className={`allocation-list${compact ? ' allocation-compact' : ''}`}>{active.map((allocation) => {
    const point = inventory.find((item) => item.id === allocation.inventoryId)
    const volunteer = volunteers.find((person) => person.id === allocation.volunteerId)
    return <div className="allocation-row" key={allocation.id}><span className="allocation-pin"><MapPin size={16}/></span><div className="allocation-main"><strong>{point?.name ?? 'Collection point'}</strong><span>{volunteer?.name ?? 'Volunteer'} · {allocation.quantity} blankets</span></div><StatusPill status={allocation.status}/></div>
  })}</div>
}

function ProposalCard({ proposal, engine, onUpdate }) {
  const [error, setError] = useState('')
  const decide = (action) => {
    try {
      action === 'approve' ? engine.approve(proposal.id) : engine.reject(proposal.id)
      setError('')
      onUpdate(engine.snapshot())
    } catch (issue) { setError(issue.message) }
  }
  return <article className="proposal-card">
    <header className="proposal-header"><div><span className="ops-eyebrow">REALLOCATION PROPOSAL</span><h3>{proposal.shelter} <span>· {proposal.quantity} blankets</span></h3></div><StatusPill status={proposal.status}/></header>
    <p className="proposal-reason">{proposal.reasoning.explanation}</p>
    <div className="proposal-route"><div className="route-stop route-from"><span className="route-dot"/><div><small>DISRUPTED PICKUP</small><strong>{proposal.affected.inventoryName}</strong><span>{proposal.affected.volunteerName} · unavailable</span></div></div><ArrowRight size={18} className="route-arrow"/><div className={`route-stop ${proposal.replacement ? 'route-to' : 'route-missing'}`}><span className="route-dot"/><div><small>{proposal.replacement ? 'PROPOSED REPLACEMENT' : 'REPLACEMENT SEARCH'}</small><strong>{proposal.replacement?.inventoryName ?? 'No suitable point found'}</strong><span>{proposal.replacement ? `${proposal.replacement.volunteerName} · ${proposal.replacement.quantity} available` : `Need ${proposal.quantity}; no eligible stock and volunteer pair`}</span></div></div></div>
    <div className="proposal-facts"><span><ShieldCheck size={15}/> Deterministic rules</span><span><Package size={15}/> Quantity checked</span><span><MapPin size={15}/> {proposal.replacement ? `${proposal.replacement.distanceKm} km from shelter` : 'No safe route'}</span></div>
    {error && <p className="ops-error" role="alert">{error}</p>}
    {proposal.status === 'awaiting-approval' && <div className="proposal-actions"><button className="ops-button ops-button-approve" onClick={() => decide('approve')}><Check size={16}/> Approve reallocation</button><button className="ops-button ops-button-reject" onClick={() => decide('reject')}><X size={16}/> Reject</button></div>}
    {proposal.status === 'no-alternative' && <div className="no-alternative-note"><AlertTriangle size={17}/> The affected allocation stays unchanged. Add eligible stock or a volunteer, then run a new event.</div>}
  </article>
}

export default function OperationsCenter() {
  const navigate = useNavigate()
  const [scenario, setScenario] = useState('replacement')
  const [engine, setEngine] = useState(() => new ReallocationEngine(createDemoScenario('replacement')))
  const [state, setState] = useState(() => engine.snapshot())
  const [notice, setNotice] = useState('')
  const [manageNotice, setManageNotice] = useState('')
  const [eventCount, setEventCount] = useState(0)
  const activeAllocations = state.allocations.filter((item) => item.status === 'active')
  const activeBlankets = activeAllocations.reduce((sum, allocation) => sum + allocation.quantity, 0)
  const requested = state.requests.find((request) => request.id === 'req-hope')?.requestedQuantity ?? 0
  const requestedAcrossShelters = state.requests.reduce((sum, request) => sum + request.requestedQuantity, 0)
  const available = state.inventory.reduce((sum, point) => sum + point.availableQuantity, 0)
  const proposal = state.proposals.at(-1)

  function logout() {
    endDemoSession()
    navigate('/login', { replace: true })
  }

  function reset(nextScenario = scenario) {
    setScenario(nextScenario)
    const nextEngine = new ReallocationEngine(createDemoScenario(nextScenario))
    setEngine(nextEngine)
    setState(nextEngine.snapshot())
    setNotice('Scenario reset. Decisions cleared.')
    setEventCount(0)
  }

  async function trigger() {
    const nextId = `demo-${scenario}-${eventCount + 1}`
    try {
      const result = await engine.triggerVolunteerUnavailable(nextId)
      setEventCount((count) => count + 1)
      if (result.duplicate) setNotice(`Event ${nextId} was already processed; no duplicate workflow was created.`)
      else setNotice(result.proposal?.status === 'no-alternative' ? 'Event investigated. No safe replacement is available.' : result.proposal ? 'Event investigated. A proposal is ready for coordinator review.' : 'Event recorded; there is no active allocation to reroute.')
      setState(result.state)
    } catch (issue) { setNotice(`Workflow could not complete: ${issue.message}`) }
  }

  async function replayDuplicate() {
    const lastId = state.proposals.at(-1)?.eventId
    if (!lastId) return
    const result = await engine.triggerVolunteerUnavailable(lastId)
    setNotice(result.duplicate ? `Duplicate event ${lastId} ignored. Existing proposal and inventory were preserved.` : 'A workflow was started.')
    setState(result.state)
  }

  function addInventory(event) {
    event.preventDefault()
    const form = event.currentTarget
    try {
      const values = new FormData(form)
      const next = engine.addInventory({ name: values.get('pointName'), itemType: values.get('itemType'), quantity: Number(values.get('stockQuantity')) })
      setState(next)
      setManageNotice('Inventory added to this demo.')
      form.reset()
    } catch (issue) { setManageNotice(issue.message) }
  }

  function addRequest(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    try {
      const next = engine.addShelterRequest({ shelter: values.get('shelterName'), itemType: values.get('requestItem'), requestedQuantity: Number(values.get('requestQuantity')), urgency: values.get('requestUrgency') })
      setState(next)
      setManageNotice('Shelter request added to this demo.')
      form.reset()
    } catch (issue) { setManageNotice(issue.message) }
  }

  return <section className="ops-page">
    <div className="ops-wrap">
      <div className="ops-topline"><div><span className="ops-eyebrow">COORDINATOR WORKSPACE</span><h1>Relief, rerouted <span>with care.</span></h1><p>Monitor winter relief allocations and review safe alternatives when plans change.</p></div><div className="ops-session-controls"><div className="simulation-badge"><span className="simulation-dot"/> DEMO MODE </div> <button className="ops-logout" type="button" onClick={logout}><LogOut size={15}/> Log out</button></div></div>
      <div className="ops-banner"><div className="ops-banner-mark"><Snowflake size={18}/></div><div><strong>Hope Shelter · winter relief</strong><span>Volunteer availability disruption scenario</span></div><button className="ops-reset" onClick={() => reset()}><RefreshCw size={15}/> Reset scenario</button></div>
      <div className="ops-metrics"><article className="metric-card"><span className="metric-icon"><Package size={18}/></span><span className="metric-label">AVAILABLE BLANKETS</span><strong>{available}</strong><small>Across {state.inventory.length} collection points</small></article><article className="metric-card"><span className="metric-icon"><Hand size={18}/></span><span className="metric-label">SHELTER REQUESTS</span><strong>{state.requests.length}</strong><small>{requestedAcrossShelters} blankets requested · all shelters</small></article><article className="metric-card"><span className="metric-icon"><RefreshCw size={18}/></span><span className="metric-label">ACTIVE ALLOCATIONS</span><strong>{activeAllocations.length}</strong><small>{activeBlankets} blankets assigned</small></article><article className="metric-card"><span className="metric-icon"><Users size={18}/></span><span className="metric-label">AVAILABLE VOLUNTEERS</span><strong>{state.volunteers.filter((person) => person.available).length}</strong><small>Assigned pickup roster</small></article></div>

      <section className="ops-panel coordinator-management"><div className="panel-heading"><div><span className="ops-eyebrow">LOCAL DEMO MANAGEMENT</span><h2>Inventory and shelter requests</h2></div><span className="panel-step">SIMULATED</span></div><p className="manager-intro">Manage collection stock and shelter needs.</p><div className="manager-forms"><form onSubmit={addInventory}><h3><Package size={16}/> Add inventory</h3><label>Collection point<input name="pointName" placeholder="Collection point name" required maxLength="80"/></label><div className="manager-fields"><label>Item<select name="itemType"><option value="blankets">Blankets</option><option value="coats">Coats</option><option value="winter kits">Winter kits</option></select></label><label>Quantity<input name="stockQuantity" type="number" min="1" max="1000" defaultValue="10" required/></label></div><button className="ops-button ops-button-approve" type="submit">Add demo stock</button></form><form onSubmit={addRequest}><h3><Hand size={16}/> Add shelter request</h3><label>Shelter<input name="shelterName" defaultValue="Hope Shelter" required maxLength="80"/></label><div className="manager-fields"><label>Item<select name="requestItem"><option value="blankets">Blankets</option><option value="coats">Coats</option><option value="winter kits">Winter kits</option></select></label><label>Quantity<input name="requestQuantity" type="number" min="1" max="1000" defaultValue="10" required/></label></div><div className="manager-submit-row"><label>Urgency<select name="requestUrgency"><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option><option value="low">Low</option></select></label><button className="ops-button ops-button-approve" type="submit">Add demo request</button></div></form></div>{manageNotice && <p className="ops-notice" role="status">{manageNotice}</p>}<div className="manager-request-list">{state.requests.map((request) => { const count = state.allocations.filter((allocation) => allocation.requestId === request.id && allocation.status === 'active').reduce((sum, allocation) => sum + allocation.quantity, 0); return <div className="manager-request-row" key={request.id}><div><strong>{request.shelter}</strong><span>{request.requestedQuantity} {request.itemType} · {request.urgency} urgency</span></div><span className={count >= request.requestedQuantity ? 'coverage-good' : 'coverage-low'}>{count >= request.requestedQuantity ? 'ALLOCATED' : `${count} / ${request.requestedQuantity} ALLOCATED`}</span></div> })}</div></section>

      <div className="ops-main-grid">
        <section className="ops-panel event-panel"><div className="panel-heading"><div><span className="ops-eyebrow">CHANGE AWARENESS</span><h2>Simulate a disruption</h2></div><span className="panel-step">01 / EVENT</span></div><p className="panel-copy">Choose a volunteer disruption. The workflow checks the affected pickup and searches for a replacement.</p><div className="scenario-picker"><button className={scenario === 'replacement' ? 'scenario-option selected' : 'scenario-option'} onClick={() => reset('replacement')}><span className="scenario-check">{scenario === 'replacement' && <Check size={13}/>}</span><span><strong>Backup stock available</strong><small>West Point has 10 blankets and Priya is available.</small></span></button><button className={scenario === 'no-replacement' ? 'scenario-option selected' : 'scenario-option'} onClick={() => reset('no-replacement')}><span className="scenario-check">{scenario === 'no-replacement' && <Check size={13}/>}</span><span><strong>No suitable replacement</strong><small>West Point has only 5 blankets for an 8-blanket pickup.</small></span></button></div><button className="ops-button ops-button-trigger" onClick={trigger}><Snowflake size={17}/> Simulate volunteer unavailable <ArrowRight size={16}/></button>{notice && <p className="ops-notice" role="status">{notice}</p>}<button className="ops-text-button" onClick={replayDuplicate} disabled={!state.proposals.length}>Test duplicate event handling</button></section>

        <section className="ops-panel allocation-panel"><div className="panel-heading"><div><span className="ops-eyebrow">LIVE SIMULATION STATE</span><h2>Hope Shelter allocations</h2></div><span className="request-urgency">HIGH URGENCY</span></div><div className="request-summary"><div className="request-icon"><Hand size={19}/></div><div><strong>Hope Shelter</strong><span>Needs {requested} blankets · {activeBlankets} currently allocated</span></div><span className={activeBlankets >= requested ? 'coverage-good' : 'coverage-low'}>{activeBlankets >= requested ? 'COVERED' : 'SHORT'}</span></div><AllocationList allocations={state.allocations} inventory={state.inventory} volunteers={state.volunteers}/><div className="stock-summary"><span>Unallocated stock</span><strong>{available} blankets</strong></div></section>
      </div>

      {proposal && <div className="ops-review-grid"><section className="ops-panel review-panel"><div className="panel-heading"><div><span className="ops-eyebrow">DECISION REQUIRED</span><h2>Review the proposed change</h2></div><StatusPill status={proposal.status}/></div><ProposalCard proposal={proposal} engine={engine} onUpdate={setState}/></section><section className="ops-panel compare-panel"><div className="panel-heading"><div><span className="ops-eyebrow">ALLOCATION IMPACT</span><h2>Before and after</h2></div></div><div className="compare-column"><h3><span className="compare-marker before-marker"/>Before event</h3><AllocationList allocations={proposal.before} inventory={state.inventory} volunteers={state.volunteers} compact/></div><div className="compare-divider"><ArrowRight size={15}/></div><div className="compare-column"><h3><span className="compare-marker after-marker"/>Proposed plan</h3>{proposal.after ? <AllocationList allocations={proposal.after} inventory={state.inventory} volunteers={state.volunteers} compact/> : <div className="no-plan"><AlertTriangle size={17}/>No replacement plan can cover the affected 8 blankets. Existing allocation remains in place.</div>}</div>{proposal.status === 'approved' && <div className="executed-summary"><CheckCircle2 size={16}/> Approved allocation is reflected in the current records.</div>}{proposal.status === 'rejected' && <div className="rejected-summary"><X size={16}/> Proposal rejected. Current allocation state is unchanged.</div>}</section></div>}

      <section className="ops-panel timeline-panel"><div className="panel-heading"><div><span className="ops-eyebrow">AUDITABLE WORKFLOW</span><h2>Agent activity</h2></div><span className="panel-step">{state.activity.length} STEPS</span></div><div className="workflow-rail"><span>OBSERVE</span><i/><span>INVESTIGATE</span><i/><span>REASON</span><i/><span>PLAN</span><i/><span>HUMAN APPROVAL</span><i/><span>EXECUTE</span></div><div className="timeline-list">{[...state.activity].reverse().map((step) => { const Icon = stageIcons[step.stage] ?? Activity; return <article className={`timeline-item timeline-${step.status}`} key={step.id}><span className="timeline-icon"><Icon size={16}/></span><div className="timeline-text"><div><strong>{step.stage}</strong><span>{step.message}</span></div><time><Clock3 size={13}/>{time(step.timestamp)}</time></div>{step.status === 'blocked' && <AlertTriangle className="timeline-alert" size={16}/>}</article> })}</div></section>
      <p className="ops-footnote">Proposal matching uses deterministic rules.</p>
    </div>
  </section>
}
