import { useState } from 'react'
import { ArrowRight, Check, Clock3, Hand, LogOut, MapPin, PackageCheck, Plus, Truck, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { endDemoSession } from '../auth/demoSession.js'
import '../auth/demoSession.css'
import './RoleDashboards.css'

function DemoShell({ role, title, subtitle, children }) {
  const navigate = useNavigate()
  function logout() {
    endDemoSession()
    navigate('/login', { replace: true })
  }
  return <section className="role-page"><div className="role-wrap"><header className="role-header"><div><span className="role-eyebrow">{role.toUpperCase()} WORKSPACE</span><h1>{title}</h1><p>{subtitle}</p></div><div className="role-session"><span className="role-demo-badge"><span/> DEMO MODE</span><button className="ops-logout" onClick={logout} type="button"><LogOut size={15}/> Log out</button></div></header>{children}</div></section>
}

function PickupStatus({ status }) {
  const labels = { assigned: 'Assigned', accepted: 'Accepted', pickedUp: 'Picked up', delivered: 'Delivered', declined: 'Declined' }
  return <span className={`role-status role-status-${status}`}>{labels[status]}</span>
}

export function VolunteerDashboard() {
  const [assignments, setAssignments] = useState([
    { id: 'PICKUP-DEMO-01', source: 'East Collection Point', destination: 'Hope Shelter', item: '8 blankets', status: 'assigned' },
    { id: 'PICKUP-DEMO-02', source: 'North Collection Point', destination: 'Hope Shelter', item: '12 blankets', status: 'assigned' },
  ])
  const [message, setMessage] = useState('')
  function update(id, status) {
    setAssignments((current) => current.map((item) => item.id === id ? { ...item, status } : item))
    setMessage('Assignment updated in this local demo.')
  }
  return <DemoShell role="Volunteer" title="Your pickups" subtitle="Review assignments and update each handoff." >
    <div className="role-summary-grid"><article className="role-summary-card"><span><PackageCheck size={18}/></span><small>ASSIGNED PICKUPS</small><strong>{assignments.filter((item) => !['declined', 'delivered'].includes(item.status)).length}</strong></article><article className="role-summary-card"><span><Truck size={18}/></span><small>DELIVERED</small><strong>{assignments.filter((item) => item.status === 'delivered').length}</strong></article></div>
    <section className="role-panel"><div className="role-panel-heading"><div><span className="role-eyebrow">DEMO ASSIGNMENTS</span><h2>Pickup schedule</h2></div><span className="role-panel-note">Sample data</span></div>{message && <p className="role-feedback" role="status">{message}</p>}<div className="pickup-list">{assignments.map((item) => <article className="pickup-card" key={item.id}><div className="pickup-card-top"><span className="pickup-id">{item.id}</span><PickupStatus status={item.status}/></div><div className="pickup-route"><div><span className="pickup-route-icon"><MapPin size={17}/></span><small>PICK UP</small><strong>{item.source}</strong></div><ArrowRight size={17}/><div><span className="pickup-route-icon"><Hand size={17}/></span><small>DELIVER TO</small><strong>{item.destination}</strong></div></div><div className="pickup-item"><PackageCheck size={16}/>{item.item}</div><div className="pickup-actions">{item.status === 'assigned' && <><button className="role-button role-button-primary" onClick={() => update(item.id, 'accepted')}><Check size={16}/> Accept assignment</button><button className="role-button role-button-muted" onClick={() => update(item.id, 'declined')}><X size={16}/> Decline</button></>}{item.status === 'accepted' && <button className="role-button role-button-primary" onClick={() => update(item.id, 'pickedUp')}><PackageCheck size={16}/> Mark pickup complete</button>}{item.status === 'pickedUp' && <button className="role-button role-button-primary" onClick={() => update(item.id, 'delivered')}><Check size={16}/> Confirm delivery</button>}{['delivered', 'declined'].includes(item.status) && <span className="pickup-closed"><Check size={15}/> This assignment is closed.</span>}</div></article>)}</div></section>
  </DemoShell>
}

export function ShelterDashboard() {
  const [requests, setRequests] = useState([
    { id: 'WR-DEMO-017', item: 'Blankets', quantity: 20, urgency: 'High', status: 'Allocated', details: '12 from North Collection Point · 8 from East Collection Point' },
    { id: 'WR-DEMO-018', item: 'Warm coats', quantity: 10, urgency: 'Medium', status: 'Awaiting allocation', details: 'No allocation yet' },
  ])
  const [notice, setNotice] = useState('')

  function submitRequest(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const item = String(form.get('item'))
    const quantity = Number(form.get('quantity'))
    const urgency = String(form.get('urgency'))
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
      setNotice('Enter a quantity from 1 to 1,000.')
      return
    }
    const id = `WR-DEMO-${String(19 + requests.length - 2).padStart(3, '0')}`
    setRequests((current) => [...current, { id, item, quantity, urgency, status: 'Submitted', details: 'Waiting for a local demo allocation' }])
    setNotice('Request added to this local demo. No shelter data was sent.')
    event.currentTarget.reset()
  }

  return <DemoShell role="Shelter" title="Shelter requests" subtitle="Submit needs and check their allocation status.">
    <section className="role-panel shelter-submit-panel"><div className="role-panel-heading"><div><span className="role-eyebrow">NEW REQUEST</span><h2>Request winter supplies</h2></div><span className="role-panel-note">Local demo</span></div><form className="shelter-request-form" onSubmit={submitRequest}><label>Item<select name="item" defaultValue="Blankets"><option>Blankets</option><option>Warm coats</option><option>Thermal layers</option><option>Winter kits</option></select></label><label>Quantity<input name="quantity" type="number" min="1" max="1000" defaultValue="10" required/></label><label>Urgency<select name="urgency" defaultValue="Medium"><option>Low</option><option>Medium</option><option>High</option><option>Critical</option></select></label><button className="role-button role-button-primary" type="submit"><Plus size={16}/> Submit request</button></form>{notice && <p className="role-feedback" role="status">{notice}</p>}</section>
    <section className="role-panel"><div className="role-panel-heading"><div><span className="role-eyebrow">REQUEST TRACKING</span><h2>Hope Shelter requests</h2></div><span className="role-panel-note">Demo records</span></div><div className="shelter-request-list">{requests.map((request) => <article className="shelter-request-card" key={request.id}><div className="shelter-request-main"><div className="shelter-request-icon"><Hand size={18}/></div><div><span className="pickup-id">{request.id}</span><h3>{request.quantity} {request.item.toLowerCase()}</h3><p>{request.urgency} urgency</p></div></div><span className={`role-status ${request.status === 'Allocated' ? 'role-status-delivered' : 'role-status-assigned'}`}>{request.status}</span><div className="shelter-request-details"><Clock3 size={15}/>{request.details}</div></article>)}</div></section>
  </DemoShell>
}
