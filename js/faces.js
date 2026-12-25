// Visages dessinés, à choisir quand il n'y a pas de photo.
const SKIN = ['#e9bd99', '#d9a27c', '#c98f66', '#a96f49', '#7c4d33'];
const F = (skin, hair, top, bg, o = {}) => ({ skin: SKIN[skin], hair, top, bg, ...o });
export const FACES = [
  F(2, '#1f1512', '#2d6a5b', '#1f4450', { beard: 1 }), F(1, '#3a2219', '#3d5a80', '#2a3f5c', { long: 1 }),
  F(0, '', '#8a5678', '#33395a', { veil: '#8a5678' }), F(3, '#17100e', '#b5562f', '#3d3350', { glass: 1 }),
  F(1, '#2a1a14', '#45628a', '#264653'), F(2, '#201512', '#a8434f', '#2b3550', { long: 1, glass: 1 }),
  F(2, '', '#2f7f79', '#2a3a55', { veil: '#2f7f79', glass: 1 }), F(0, '#8b8d92', '#4a5568', '#24424f', { beard: 1, glass: 1 }),
  F(4, '#120c0a', '#c98a2b', '#2c4048'), F(4, '#120c0a', '#6a5bb0', '#3a3148', { long: 1 }),
  F(3, '', '#c0803a', '#2a3b4f', { veil: '#c0803a' }), F(0, '#7a4a25', '#556b4a', '#303c55', { beard: 1 }),
];
export function faceSvg(i) {
  const o = FACES[i];
  if (!o) return '';
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path fill="${o.bg}" d="M-100-100H200V200H-100Z"/>
${o.veil ? `<path d="M22 100V46C22 20 36 10 50 10S78 20 78 46V100Z" fill="${o.veil}"/>` : o.long ? `<path d="M25 78V44C25 22 36 12 50 12S75 22 75 44V78Z" fill="${o.hair}"/>` : ''}
<path d="M14 104C16 82 32 76 50 76S84 82 86 104Z" fill="${o.top}"/><path d="M42 62H58V78C54 84 46 84 42 78Z" fill="${o.skin}"/><ellipse cx="50" cy="48" rx="18.5" ry="22" fill="${o.skin}"/>
${o.beard ? `<path d="M31.5 50C32 68 42 73 50 73S68 68 68.5 50C66 58 60 58 50 58S34 58 31.5 50Z" fill="${o.hair}"/>` : ''}
${o.veil ? `<path d="M31 46C31 30 40 25 50 25S69 30 69 46C66 34 58 31 50 31S34 34 31 46ZM32 60C36 74 44 78 50 78S64 74 68 60L76 84H24Z" fill="${o.veil}"/>` : `<path d="M30 46C28 24 40 18 52 18C66 18 72 28 70 46C67 36 62 33 54 34C44 35 35 34 30 46Z" fill="${o.hair}"/>`}
<circle cx="43" cy="48" r="2" fill="#2a1c18"/><circle cx="57" cy="48" r="2" fill="#2a1c18"/><path d="${o.beard ? 'M44 62Q50 66 56 62' : 'M44 59Q50 64 56 59'}" stroke="${o.beard ? '#fff' : '#7d342c'}" stroke-width="2" fill="none" stroke-linecap="round"/>
${o.glass ? '<path d="M36.5 48a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M50.500 48a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0-13 0" fill="none" stroke="#1a1a1a" stroke-width="1.8"/>' : ''}</svg>`;
}
