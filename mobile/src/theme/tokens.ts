export const colors = {
  background: '#F5F6F8', surface: '#FFFFFF', ink: '#151B26', muted: '#566070',
  accent: '#2B4C9B', accentSoft: '#EBEFF5', border: '#DEE2E8',
  navy: '#111B2E', white: '#FFFFFF', danger: '#AE3243', dangerSoft: '#FFE4E8',
  // Search fields and the chat switch, one step darker than the page.
  sunken: '#E7EAEE',
  // A switch that is off.
  faint: '#B9C0CB',
  // Green means done, nothing else.
  done: '#23877A', doneSoft: '#D9F4EF', doneInk: '#166356',
  // The lower edge that makes buttons look raised.
  accentEdge: '#1D3672', softEdge: '#CFD7E3', dangerEdge: '#7F1F2D',
  // On the dark top section.
  glass: 'rgba(255,255,255,.09)', glassPressed: 'rgba(255,255,255,.2)', glassEdge: 'rgba(255,255,255,.18)', onDark: '#CBD3E0',
  // Over the mountain photo, so white text stays readable.
  photoShade: 'rgba(13,21,36,.6)',
  // Darker, for small white text over photos that can be bright.
  coverShade: 'rgba(13,21,36,.66)',
}
// 8-point grid; 4 and 12 are the half steps.
export const space = { xs: 8, sm: 16, md: 24, lg: 32, xl: 40 }

// The only text sizes in the signed-in app. Display is for one number per screen.
export const type = { caption: 13, body: 16, heading: 22, display: 44 } as const
