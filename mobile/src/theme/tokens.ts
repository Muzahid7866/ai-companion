export const colors = {
  background: '#F4F5FA', surface: '#FFFFFF', ink: '#10162D', muted: '#59647A',
  accent: '#4345BC', accentSoft: '#E9EBFF', border: '#E0E4EE',
  navy: '#0D1329', white: '#FFFFFF', danger: '#AE3243', dangerSoft: '#FFE4E8',
  // Search fields and the chat switch, one step darker than the page.
  sunken: '#E6E8F1',
  // Green means done, nothing else.
  done: '#23877A', doneSoft: '#D9F4EF', doneInk: '#166356',
  // The lower edge that makes buttons look raised.
  accentEdge: '#2C2E94', softEdge: '#CDD1F7', dangerEdge: '#7F1F2D',
  // On the dark top section.
  glass: 'rgba(255,255,255,.09)', glassPressed: 'rgba(255,255,255,.2)', glassEdge: 'rgba(255,255,255,.18)', onDark: '#C9D0EA',
  // Over the mountain photo, so white text stays readable.
  photoShade: 'rgba(9,14,35,.52)',
  // Darker, for small white text over photos that can be bright.
  coverShade: 'rgba(9,14,35,.62)',
}
// 8-point grid; 4 and 12 are the half steps.
export const space = { xs: 8, sm: 16, md: 24, lg: 32, xl: 40 }

// The only text sizes in the signed-in app. Display is for one number per screen.
export const type = { caption: 13, body: 16, heading: 22, display: 44 } as const
