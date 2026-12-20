import { ArrowDownRight, ArrowRight, ArrowUpRight, Check, ChevronRight, Clock3, HeartHandshake, MapPin, Menu, PackageCheck, Route, ShieldCheck, Snowflake, Sparkles, Truck, Users, X } from 'lucide-react'
import { useState } from 'react'
import { BrowserRouter, Link, Navigate, Route as AppRoute, Routes, useLocation, useNavigate } from 'react-router-dom'
import { hasDemoSession, startDemoSession } from './auth/demoSession.js'
import OperationsCenter from './pages/OperationsCenter.jsx'
import { ShelterDashboard, VolunteerDashboard } from './pages/RoleDashboards.jsx'
import './App.css'

const steps = [
  { icon: PackageCheck, number: '01', title: 'Collection points', role: 'collection-point', text: 'List coats, blankets, and winter essentials ready to give.', tag: 'LIST SUPPLIES' },
  { icon: HeartHandshake, number: '02', title: 'Shelters', role: 'shelter', text: 'Share current needs so donations match real requests.', tag: 'SHARE NEEDS' },
  { icon: Truck, number: '03', title: 'Volunteers', role: 'volunteer', text: 'Pick up supplies and deliver them to the right shelter.', tag: 'MAKE DELIVERIES' },
]

const features = [
  { icon: Sparkles, title: 'Smart matching', text: 'Match available donations to shelter needs.' },
  { icon: ShieldCheck, title: 'Pickup claims', text: 'Assign a volunteer to each collection.' },
  { icon: Route, title: 'Smart reallocation', text: 'Find another source when plans change.' },
  { icon: MapPin, title: 'Delivery tracking', text: 'Follow supplies to the shelter.' },
]
function Brand({ light = false }) {
  return <Link className={`brand${light ? ' brand-light' : ''}`} to="/" aria-label="WarmRelay home"><span className="brand-mark"><HeartHandshake size={20} strokeWidth={2.2} /></span><span>Warm<span className="brand-accent">Relay</span></span></Link>
}

function SectionLabel({ children }) { return <div className="section-label"><span />{children}</div> }

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  return <header className="navbar"><div className="nav-inner wrap"><Brand /><nav className={menuOpen ? 'nav-links open' : 'nav-links'} aria-label="Main navigation"><Link to="/" onClick={() => setMenuOpen(false)}>Home</Link><a href="/#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a><a href="/#about" onClick={() => setMenuOpen(false)}>About</a><Link to="/coordinator/reallocation" onClick={() => setMenuOpen(false)}>Demo login</Link></nav><div className="nav-actions"><Link className="login-link" to="/login">Log in</Link><Link className="button button-nav" to="/join">Get started <ArrowUpRight size={16} /></Link></div><button className="menu-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={21} /> : <Menu size={21} />}</button></div></header>
}

function Hero() {
  return <section className="hero" id="home"><div className="wrap hero-grid"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-icon"><Snowflake size={14} /></span> GOOD THINGS, MOVING TOGETHER</div><h1>Pass Warmth.<br />Keep It <span>Moving.</span></h1><p className="hero-description">Coordinate winter donations, shelter requests, and volunteer deliveries in one clear workflow.</p><div className="hero-actions"><Link className="button button-primary" to="/join">Join the network <ArrowRight size={17} /></Link><a className="button button-outline" href="/#how-it-works">See how it works <ArrowDownRight size={17} /></a></div><div className="hero-reassurance"><span className="reassurance-icon"><Check size={14} /></span> A community powered by care, not complexity.</div></div><figure className="hero-visual"><img src="https://images.squarespace-cdn.com/content/v1/6490a43b65728852ce3e7db5/f6570da7-c658-4775-8e91-c97294c620f8/IMG_6636.jpg" alt="A community member choosing a donated winter coat from a neighborhood collection rack" className="hero-image"/><div className="image-wash"/><div className="visual-note"><span className="note-icon"><HeartHandshake size={19} /></span><div><strong>Every handoff matters</strong><span>From a neighbor, to a neighbor.</span></div></div><a className="image-credit" href="https://www.gplxc.org/mutual-aid" target="_blank" rel="noreferrer">Community coat distribution · GPLXC</a></figure></div><div className="hero-bottom wrap"><span>ONE WARMER WINTER, WORKING TOGETHER</span><div className="hero-bottom-line"/><a href="/#how-it-works">MEET THE WARMRELAY NETWORK <ChevronRight size={14} /></a></div></section>
}

function HowItWorks() {
  return <section className="section how-section" id="how-it-works"><div className="wrap"><div className="section-heading"><div><SectionLabel>ONE SHARED EFFORT</SectionLabel><h2>Three parts. <span>One warmer winter.</span></h2></div><p>Make the work of getting help to the right place feel a little more human—and a lot more connected.</p></div><div className="steps-grid">{steps.map(({ icon: Icon, number, title, role, text, tag }) => <article className="step-card" key={number}><div className="step-top"><span className="step-icon"><Icon size={21} /></span><span className="step-number">{number}</span></div><div className="step-tag">{tag}</div><h3>{title}</h3><p>{text}</p><Link to={`/join?role=${role}`} className="card-link" aria-label={`Join as ${title}`}><ArrowUpRight size={17}/></Link></article>)}</div></div></section>
}

function About() {
  return <section className="section about-section" id="about"><div className="wrap about-grid"><div className="about-copy"><SectionLabel>BUILT FOR THE HANDOFF</SectionLabel><h2>Good intentions deserve <span>a clear way forward.</span></h2><p>Winter relief depends on many caring people working in different places. WarmRelay makes it easier to see what’s available, what’s needed, and how to bring the two together.</p><a className="text-link" href="/#how-it-works">See how the network works <ArrowRight size={17}/></a></div><div className="features-grid">{features.map(({ icon: Icon, title, text }, index) => <article className="feature-item" key={title}><div className="feature-top"><span className="feature-icon"><Icon size={19}/></span><span className="feature-index">0{index + 1}</span></div><h3>{title}</h3><p>{text}</p></article>)}</div><div className="about-note"><Clock3 size={16}/><span>Clear updates help everyone know what’s happening next.</span></div></div></section>
}

function CTA() {
  return <section className="cta-section" id="get-started"><div className="wrap"><div className="cta-card"><div className="cta-decoration cta-decoration-one"/><div className="cta-decoration cta-decoration-two"/><div className="cta-content"><span className="cta-kicker"><Users size={15}/> THERE’S ROOM FOR YOU</span><h2>Warmth moves<br className="mobile-break"/> when we do.</h2><p>Bring your collection point, shelter, or helping hands. Let’s make every delivery count.</p><Link className="button button-cream" to="/join">Join the network <ArrowRight size={17}/></Link><span className="cta-footnote">Start a conversation. No commitment required.</span></div><div className="cta-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="art-center"><HeartHandshake size={42}/></div><span className="orbit-icon orbit-a"><PackageCheck size={20}/></span><span className="orbit-icon orbit-b"><MapPin size={20}/></span><span className="orbit-icon orbit-c"><Truck size={20}/></span><span className="orbit-icon orbit-d"><Users size={20}/></span></div></div></div></section>
}

function Footer() {
  return <footer className="footer"><div className="wrap footer-main"><div className="footer-brand"><Brand light/><p>Good things, moving together.<br/>A warmer winter starts with all of us.</p></div><div className="footer-links"><div><span className="footer-heading">EXPLORE</span><a href="/">Home</a><a href="/#how-it-works">How it works</a><a href="/#about">About WarmRelay</a></div><div><span className="footer-heading">SAY HELLO</span><a href="mailto:hello@warmrelay.org">Get in touch</a><a href="/login">Log in</a></div><div className="footer-callout"><span className="callout-mark">✳</span><p>Small gestures.<br/><strong>Warm hearts.</strong></p></div></div></div><div className="wrap footer-bottom"><span>© {new Date().getFullYear()} WarmRelay. Made with care.</span><span className="footer-bottom-note">For the good that keeps on going <HeartHandshake size={14}/></span></div></footer>
}

function JoinPage() {
  const [role, setRole] = useState(() => {
    const requestedRole = new URLSearchParams(window.location.search).get('role')
    return ['collection-point', 'shelter', 'volunteer'].includes(requestedRole) ? requestedRole : ''
  })
  const [emailDraft, setEmailDraft] = useState('')

  function prepareRequest(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    const email = String(form.get('email')).trim()
    const organization = String(form.get('organization') || '').trim()
    const message = String(form.get('message') || '').trim()
    const subject = encodeURIComponent(`WarmRelay network request — ${role}`)
    const body = encodeURIComponent(`Name: ${name}\nEmail: ${email}\nRole: ${role}\nOrganization: ${organization || 'Not provided'}\n\nMessage:\n${message || 'I would like to learn more about joining WarmRelay.'}`)
    setEmailDraft(`mailto:hello@warmrelay.org?subject=${subject}&body=${body}`)
  }

  return <section className="form-page"><div className="form-wrap"><Link className="form-back" to="/">← Back to WarmRelay</Link><div className="form-card"><div className="form-eyebrow">JOIN THE WARMRELAY NETWORK</div><h1>Let’s get warmth moving.</h1><p className="form-intro">Tell us how you’d like to help. We’ll prepare an email request you can review and send.</p><form onSubmit={prepareRequest} onChange={() => setEmailDraft('')}><label htmlFor="join-name">Your name</label><input id="join-name" name="name" autoComplete="name" required minLength={2} maxLength={100} /><label htmlFor="join-email">Email address</label><input id="join-email" name="email" type="email" autoComplete="email" required maxLength={254} /><label htmlFor="join-role">How would you like to take part?</label><select id="join-role" name="role" value={role} onChange={(event) => { setRole(event.target.value); setEmailDraft('') }} required><option value="" disabled>Select a role</option><option value="collection-point">Collection point</option><option value="shelter">Shelter</option><option value="volunteer">Volunteer</option></select><label htmlFor="join-organization">Organization <span>(optional)</span></label><input id="join-organization" name="organization" autoComplete="organization" maxLength={120} /><label htmlFor="join-message">Anything you’d like us to know? <span>(optional)</span></label><textarea id="join-message" name="message" rows="3" maxLength={1000} /><button className="button button-primary form-submit" type="submit">Prepare email request <ArrowRight size={17}/></button></form>{emailDraft && <div className="form-feedback" role="status" aria-live="polite"><p>Your request is ready. WarmRelay will not receive it until you send the email. If no email app opens, contact <a href="mailto:hello@warmrelay.org">hello@warmrelay.org</a>.</p><a className="button button-outline" href={emailDraft}>Open email draft <ArrowUpRight size={16}/></a></div>}<p className="form-note">This page does not submit or store your information.</p></div></div></section>
}

function LoginPage() {
  const navigate = useNavigate()
  const roleRoutes = { coordinator: '/coordinator/reallocation', volunteer: '/volunteer/dashboard', shelter: '/shelter/dashboard' }
  const roleCards = [
    { id: 'coordinator', title: 'Coordinator', summary: 'Review allocations and approve reallocation proposals.' },
    { id: 'volunteer', title: 'Volunteer', summary: 'Manage pickups and update delivery status.' },
    { id: 'shelter', title: 'Shelter', summary: 'Submit supply requests and view allocations.' },
  ]

  function enterDemoMode(role) {
    startDemoSession(role)
    navigate(roleRoutes[role], { replace: true })
  }

  return <section className="form-page login-page"><div className="form-wrap"><Link className="form-back" to="/">← Back to WarmRelay</Link><div className="form-card"><div className="form-eyebrow">WARMRELAY DEMO ACCESS</div><h1>Choose a demo role</h1><p className="form-intro">Explore a role dashboard. No email or password is needed.</p><div className="demo-role-list">{roleCards.map((role) => <article className="demo-role-card" key={role.id}><div><strong>{role.title}</strong><span>{role.summary}</span></div><button className="demo-role-button" type="button" onClick={() => enterDemoMode(role.id)}>Enter {role.title} Demo <ArrowRight size={15}/></button></article>)}</div><p className="demo-disclosure"><strong>Demo only.</strong> These local sessions do not verify identity or connect to a backend.</p><p className="form-note">Real authentication is not connected. <Link to="/join">Request network access</Link>.</p></div></div></section>
}

function RoleProtectedRoute({ role, children }) {
  const location = useLocation()
  if (!hasDemoSession(role)) return <Navigate to="/login" replace state={{ from: location }}/>
  return children
}
function LandingPage() { return <><Hero/><HowItWorks/><About/><CTA/></> }

function NotFoundPage() {
  return <section className="form-page"><div className="form-card not-found-card"><div className="form-eyebrow">PAGE NOT FOUND</div><h1>Let’s find the right way.</h1><p className="form-intro">That page isn’t part of WarmRelay yet.</p><Link className="button button-primary" to="/">Back to home <ArrowRight size={17}/></Link></div></section>
}

function App() {
  return <BrowserRouter><Navbar/><main><Routes><AppRoute path="/" element={<LandingPage/>}/><AppRoute path="/join" element={<JoinPage/>}/><AppRoute path="/login" element={<LoginPage/>}/><AppRoute path="/coordinator/reallocation" element={<RoleProtectedRoute role="coordinator"><OperationsCenter/></RoleProtectedRoute>}/><AppRoute path="/volunteer/dashboard" element={<RoleProtectedRoute role="volunteer"><VolunteerDashboard/></RoleProtectedRoute>}/><AppRoute path="/shelter/dashboard" element={<RoleProtectedRoute role="shelter"><ShelterDashboard/></RoleProtectedRoute>}/><AppRoute path="*" element={<NotFoundPage/>}/></Routes></main><Footer/></BrowserRouter>
}

export default App
