const DEMO_SESSION_KEY = 'warmrelay-demo-session'
const DEMO_ROLES = ['coordinator', 'volunteer', 'shelter']

/** A tab-scoped role marker for local demo routing. It is not authentication. */
export function getDemoRole() {
  const role = window.sessionStorage.getItem(DEMO_SESSION_KEY)
  return DEMO_ROLES.includes(role) ? role : null
}

export function hasDemoSession(role) {
  const activeRole = getDemoRole()
  return role ? activeRole === role : activeRole !== null
}

export function startDemoSession(role) {
  if (!DEMO_ROLES.includes(role)) throw new Error('Choose a supported WarmRelay demo role.')
  window.sessionStorage.setItem(DEMO_SESSION_KEY, role)
}

export function endDemoSession() {
  window.sessionStorage.removeItem(DEMO_SESSION_KEY)
}

export const DEMO_ACCOUNTS = Object.freeze({
  coordinator: Object.freeze({ displayName: 'Demo Coordinator', role: 'Coordinator' }),
  volunteer: Object.freeze({ displayName: 'Demo Volunteer', role: 'Volunteer' }),
  shelter: Object.freeze({ displayName: 'Demo Shelter', role: 'Shelter' }),
})
