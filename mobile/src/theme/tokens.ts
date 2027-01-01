export const colors = {
  background: '#F4F5FA', surface: '#FFFFFF', ink: '#10162D', muted: '#59647A',
  accent: '#4345BC', accentSoft: '#E9EBFF', border: '#E0E4EE',
  navy: '#0D1329', white: '#FFFFFF', danger: '#AE3243',
  // Green means done, nothing else.
  done: '#23877A', doneSoft: '#D9F4EF', doneInk: '#166356',
  // On the dark top section.
  glass: 'rgba(255,255,255,.09)', glassPressed: 'rgba(255,255,255,.2)', glassEdge: 'rgba(255,255,255,.18)', onDark: '#C9D0EA',
}
// 8-point grid; 4 and 12 are the half steps.
export const space = { xs: 8, sm: 16, md: 24, lg: 32, xl: 40 }

// The only text sizes in the signed-in app. Display is for one number per screen.
export const type = { caption: 13, body: 16, heading: 22, display: 44 } as const
