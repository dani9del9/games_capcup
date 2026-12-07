'use strict';
/* =====================================================================
   JUGADORES — motor (datos, física y IA). Sin DOM: se puede probar en Node.
   ===================================================================== */

/* desviación (sigma, rad): con PRE 12 = 0; con PRE 1 el balón puede desviarse hasta 15º (2 sigma) */
const POISON_DEV = Math.PI / 4;   // envenenado: sin puntería (±90° de error con 2σ)
/* Precisión: desvío (σ) del balón al golpearlo. Pre 12 = σ 0,5° (máx. ±1°); pre 1 = σ 11° (máx. ±22°); curva suave: de 8 a 12 muy fiable */
const devFor = pre => (0.5 + Math.pow(Math.max(0, (12 - Math.min(12, pre)) / 11), 1.3) * 10.5) * Math.PI / 180;   // pre 12 = σ 0,5° → máx. ±1° (1º arriba y 1º abajo): nunca es exacto
/* Potencia: velocidad de salida del jugador. Los jugadores frenan con rozamiento fijo (dec) + un freno proporcional a la velocidad (CAPDRAG),
   así el alcance sube casi lineal: pot 1 ≈300 px, pot 3 ≈500 (medio campo), pot 12 ≈1100 (todo el campo) con jugador de peso medio */
const CAPDRAG = 0.7, REACH_DEC = 366;
const reachOf = v => v / CAPDRAG - (REACH_DEC / (CAPDRAG * CAPDRAG)) * Math.log(1 + CAPDRAG * v / REACH_DEC);
const POTV = new Map();
function potV(p) {
  p = Math.max(1, Math.min(13, Math.round(p * 10) / 10));
  if (POTV.has(p)) return POTV.get(p);
  const R = 300 + 800 * Math.pow((p - 1) / 11, 0.8);
  let lo = 100, hi = 4000; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (reachOf(m) < R) lo = m; else hi = m; }
  POTV.set(p, lo); return lo;
}
const FIELD = { W: 1000, H: 640, MX: 112, MY: 100, pocket: 70, gw: 190, post: 6, ballR: 13, capR: 26 };

/* ---------- selecciones (banderas en SVG compacto) ---------- */
const V3 = (a, b, c) => `<rect width="10" height="20" fill="${a}"/><rect x="10" width="10" height="20" fill="${b}"/><rect x="20" width="10" height="20" fill="${c}"/>`;
const H3 = (a, b, c) => `<rect width="30" height="7" fill="${a}"/><rect y="7" width="30" height="6" fill="${b}"/><rect y="13" width="30" height="7" fill="${c}"/>`;
const ST = (x, y, r, f) => `<polygon fill="${f}" points="${[0,1,2,3,4].map(k => { const a = -Math.PI / 2 + k * 2 * Math.PI / 5, b = a + Math.PI / 5; return (x + Math.cos(a) * r).toFixed(2) + ',' + (y + Math.sin(a) * r).toFixed(2) + ' ' + (x + Math.cos(b) * r * 0.4).toFixed(2) + ',' + (y + Math.sin(b) * r * 0.4).toFixed(2); }).join(' ')}"/>`;
const MEX_EMB = '<path d="M11.1 12.2Q10.4 9.4 12.2 7.6M18.9 12.2Q19.6 9.4 17.8 7.6" fill="none" stroke="#3a8a3a" stroke-width=".7" stroke-linecap="round"/>' +
  '<path d="M11.6 13.4Q15 14.9 18.4 13.4" fill="none" stroke="#2f7fd6" stroke-width=".7" stroke-linecap="round"/>' +
  '<ellipse cx="15" cy="12.4" rx="1.6" ry=".7" fill="#4aa84a"/><ellipse cx="13.6" cy="11.6" rx=".9" ry=".55" fill="#3a9a3a"/><ellipse cx="16.5" cy="11.7" rx=".8" ry=".5" fill="#3a9a3a"/>' +
  '<path d="M15 11.5C13.2 11.6 12.2 10.2 12.5 8.9 13.2 9.5 13.9 9.6 14.4 9.4L14.6 8.2C14.4 7.6 14.8 7.1 15.4 7.2 15.9 7.3 16 7.9 15.8 8.3L15.9 9.4C16.4 9.6 17 9.5 17.6 8.9 17.9 10.2 16.8 11.6 15 11.5Z" fill="#9a6a34" stroke="#5b3a14" stroke-width=".25"/>' +
  '<path d="M15.8 7.6L16.6 7.8 15.9 8.1Z" fill="#f2b705"/><path d="M14.1 11.1Q15 12 16.2 11.4" fill="none" stroke="#d62828" stroke-width=".45"/>';
/* ---------- banderas detalladas (escudos y emblemas) ---------- */
const STN = (x, y, R, r, n, f, rot = -90) => `<polygon fill="${f}" points="${Array.from({ length: n * 2 }, (_, k) => { const a = (rot + k * 180 / n) * Math.PI / 180, q = k % 2 ? r : R; return (x + Math.cos(a) * q).toFixed(2) + ',' + (y + Math.sin(a) * q).toFixed(2); }).join(' ')}"/>`;
const RAYS = (x, y, r1, r2, n, f, w = 0.5) => Array.from({ length: n }, (_, k) => { const a = k * 2 * Math.PI / n, b = w * Math.PI / n; return `<polygon fill="${f}" points="${(x + Math.cos(a - b) * r1).toFixed(2)},${(y + Math.sin(a - b) * r1).toFixed(2)} ${(x + Math.cos(a) * r2).toFixed(2)},${(y + Math.sin(a) * r2).toFixed(2)} ${(x + Math.cos(a + b) * r1).toFixed(2)},${(y + Math.sin(a + b) * r1).toFixed(2)}"/>`; }).join('');
const SOL = (x, y, r, f) => RAYS(x, y, r * 0.8, r * 1.75, 16, f, 0.45) + RAYS(x, y, r * 0.8, r * 1.4, 16, f, 0.3).replace(/<polygon/g, '<polygon transform="rotate(11.25 ' + x + ' ' + y + ')"') + `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.15}" r="${r * 0.1}" fill="#8a5a00"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.15}" r="${r * 0.1}" fill="#8a5a00"/><path d="M${x - r * 0.35} ${y + r * 0.4}Q${x} ${y + r * 0.7} ${x + r * 0.35} ${y + r * 0.4}" fill="none" stroke="#8a5a00" stroke-width="${r * 0.1}"/>`;
const UJ = (x, y, w, h, id) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 60 30" preserveAspectRatio="none"><clipPath id="${id}"><path d="M30 15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath><rect width="60" height="30" fill="#012169"/><path d="M0 0L60 30M60 0L0 30" stroke="#fff" stroke-width="6"/><path d="M0 0L60 30M60 0L0 30" clip-path="url(#${id})" stroke="#c8102e" stroke-width="4"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#c8102e" stroke-width="6"/></svg>`;
const TRI = (cx, cy, rot, p) => `<g transform="translate(${cx} ${cy}) rotate(${rot})">` + p.split('').map((c, i) => { const y = -1.15 + i * 1.15; return c === 's' ? `<rect x="-1.7" y="${y - 0.3}" width="3.4" height="0.6" fill="#111"/>` : `<rect x="-1.7" y="${y - 0.3}" width="1.5" height="0.6" fill="#111"/><rect x="0.2" y="${y - 0.3}" width="1.5" height="0.6" fill="#111"/>`; }).join('') + '</g>';
const NF = {
  ESP: '<rect width="30" height="20" fill="#c60b1e"/><rect y="5" width="30" height="10" fill="#ffc400"/>' +
    '<rect x="6.6" y="8.2" width=".9" height="4.6" fill="#f4f4f4" stroke="#b9892b" stroke-width=".15"/><rect x="12.5" y="8.2" width=".9" height="4.6" fill="#f4f4f4" stroke="#b9892b" stroke-width=".15"/>' +
    '<rect x="6.4" y="7.9" width="1.3" height=".5" fill="#b9892b"/><rect x="12.3" y="7.9" width="1.3" height=".5" fill="#b9892b"/><path d="M6.6 10.1Q8 9.6 7.5 11.2M13.4 10.1Q12 9.6 12.5 11.2" fill="none" stroke="#c60b1e" stroke-width=".35"/>' +
    '<path d="M8 8.4H12V11.4Q12 12.9 10 13.5Q8 12.9 8 11.4Z" fill="#fff" stroke="#8a6a1f" stroke-width=".25"/>' +
    '<path d="M8 8.4H10V10.4H8Z" fill="#c8102e"/><rect x="8.5" y="9" width="1" height=".8" fill="#e8b92b"/><path d="M10 10.4H12V11.4Q12 12.3 11 12.9L10 12.2Z" fill="#c8102e"/><path d="M8 10.4H10V12.2L9 12.9Q8 12.3 8 11.4Z" fill="#f2c200"/><path d="M8.3 10.8V12M8.8 10.6V12.2" stroke="#c8102e" stroke-width=".25"/><path d="M10 8.4H12V10.4H10Z" fill="#f2f2f2"/><ellipse cx="11" cy="9.5" rx=".5" ry=".6" fill="#7a2a8a"/><path d="M10.5 11.1H11.5M10.5 12H11.5" stroke="#e8b92b" stroke-width=".25"/>' +
    '<ellipse cx="10" cy="10.4" rx=".8" ry=".95" fill="#1d4ba0" stroke="#e8b92b" stroke-width=".2"/><path d="M9.7 10.1H10.3M10 9.8V11" stroke="#f2c200" stroke-width=".22"/>' +
    '<path d="M8.4 8.4L8.6 7.5 9.2 7.9 10 7.2 10.8 7.9 11.4 7.5 11.6 8.4Z" fill="#e8b92b" stroke="#8a6a1f" stroke-width=".15"/><circle cx="10" cy="7.1" r=".25" fill="#c8102e"/>',
  BRA: '<rect width="30" height="20" fill="#009c3b"/><path d="M2.5 10 15 1.7 27.5 10 15 18.3Z" fill="#ffdf00"/><clipPath id="braC"><circle cx="15" cy="10" r="5"/></clipPath><circle cx="15" cy="10" r="5" fill="#002776"/>' +
    '<g clip-path="url(#braC)" fill="#fff"><circle cx="11.9" cy="12.9" r=".22"/><circle cx="13" cy="14.2" r=".2"/><circle cx="14.4" cy="13.5" r=".28"/><circle cx="15.8" cy="14.6" r=".2"/><circle cx="17.3" cy="13.2" r=".22"/><circle cx="18.2" cy="12" r=".2"/><circle cx="16.4" cy="12.4" r=".35"/><circle cx="12.4" cy="11.4" r=".2"/><circle cx="13.6" cy="12" r=".22"/><circle cx="19" cy="10.4" r=".2"/><circle cx="13.7" cy="5.9" r=".2"/><circle cx="16.2" cy="6.1" r=".22"/><circle cx="18.2" cy="8.3" r=".2"/><circle cx="12.5" cy="7.6" r=".22"/><circle cx="15.5" cy="14.1" r=".2"/><circle cx="14.7" cy="11.2" r=".2"/><circle cx="10.6" cy="9.3" r=".2"/></g>' +
    '<path d="M10.1 8.7Q15.4 7 19.9 11.6" fill="none" stroke="#fff" stroke-width="1.5" clip-path="url(#braC)"/><path d="M10.1 8.7Q15.4 7 19.9 11.6" fill="none" stroke="#002776" stroke-width=".18" stroke-dasharray=".5 .35" clip-path="url(#braC)"/>',
  ARG: '<rect width="30" height="20" fill="#74acdf"/><rect y="6.67" width="30" height="6.66" fill="#fff"/>' + SOL(15, 10, 1.35, '#f6b40e'),
  POR: '<rect width="30" height="20" fill="#d6001c"/><rect width="12" height="20" fill="#006600"/><circle cx="12" cy="10" r="4.1" fill="none" stroke="#ffd800" stroke-width=".75"/><ellipse cx="12" cy="10" rx="2.1" ry="4.1" fill="none" stroke="#ffd800" stroke-width=".35"/><path d="M7.9 10H16.1M8.4 8.2Q12 9.3 15.6 8.2M8.4 11.8Q12 10.7 15.6 11.8" stroke="#ffd800" stroke-width=".35" fill="none"/>' +
    '<path d="M9.8 7.4H14.2V10.5Q14.2 12.6 12 13.5Q9.8 12.6 9.8 10.5Z" fill="#d6001c" stroke="#fff" stroke-width=".4"/><path d="M10.7 8.2H13.3V10.4Q13.3 11.8 12 12.4Q10.7 11.8 10.7 10.4Z" fill="#fff"/>' +
    '<rect x="11.6" y="8.5" width=".8" height=".9" fill="#003399"/><rect x="11.6" y="9.6" width=".8" height=".9" fill="#003399"/><rect x="11.6" y="10.7" width=".8" height=".9" fill="#003399"/><rect x="10.6" y="9.6" width=".8" height=".9" fill="#003399"/><rect x="12.6" y="9.6" width=".8" height=".9" fill="#003399"/>',
  USA: '<rect width="30" height="20" fill="#fff"/>' + [0, 2, 4, 6, 8, 10, 12].map(i => `<rect y="${(i * 20 / 13).toFixed(3)}" width="30" height="${(20 / 13).toFixed(3)}" fill="#b22234"/>`).join('') + '<rect width="12" height="10.77" fill="#3c3b6e"/>' +
    Array.from({ length: 9 }, (_, r) => Array.from({ length: r % 2 ? 5 : 6 }, (_, c) => STN((r % 2 ? 2 : 1) + c * 2, (r + 1) * 10.77 / 10, 0.45, 0.18, 5, '#fff')).join('')).join(''),
  URU: '<rect width="30" height="20" fill="#fff"/>' + [1, 3, 5, 7].map(i => `<rect y="${(i * 20 / 9).toFixed(2)}" width="30" height="${(20 / 9).toFixed(2)}" fill="#0038a8"/>`).join('') + '<rect width="11.1" height="11.1" fill="#fff"/>' + SOL(5.55, 5.55, 1.7, '#fcd116'),
  MAR: '<rect width="30" height="20" fill="#c1272d"/><path d="M15.00 5.30 L17.88 14.42 L10.35 8.74 L19.65 8.74 L12.12 14.42 L15.00 5.30Z" fill="none" stroke="#006233" stroke-width=".95" stroke-linejoin="miter"/>',
  COR: '<rect width="30" height="20" fill="#fff"/><g transform="rotate(-33.7 15 10)"><circle cx="15" cy="10" r="3.2" fill="#0047a0"/><path d="M11.8 10A3.2 3.2 0 0 1 18.2 10A1.6 1.6 0 0 1 15 10A1.6 1.6 0 0 0 11.8 10Z" fill="#cd2e3a"/></g>' + TRI(4.9, 3.6, -57, 'sss') + TRI(25.1, 16.4, -57, 'bbb') + TRI(25.1, 3.6, 57, 'bsb') + TRI(4.9, 16.4, 57, 'sbs'),
  TUR: '<rect width="30" height="20" fill="#e30a17"/><circle cx="10.6" cy="10" r="5" fill="#fff"/><circle cx="12.1" cy="10" r="4" fill="#e30a17"/><g transform="rotate(-90 17.4 10)">' + STN(17.4, 10, 2.1, 0.85, 5, '#fff') + '</g>',
  EGI: '<rect width="30" height="6.67" fill="#ce1126"/><rect y="6.67" width="30" height="6.66" fill="#fff"/><rect y="13.33" width="30" height="6.67" fill="#000"/>' +
    '<path d="M15 7.3L12.9 8 11.4 7.6 11 9 11.6 9.1 11.1 10.2 12.1 10.1 12.2 11.3 13.2 10.9 14.2 12 15 11.4 15.8 12 16.8 10.9 17.8 11.3 17.9 10.1 18.9 10.2 18.4 9.1 19 9 18.6 7.6 17.1 8Z" fill="#c09300"/><circle cx="15" cy="6.7" r=".75" fill="#c09300"/><path d="M15.4 6.6L16.2 6.9 15.5 7.1Z" fill="#c09300"/>' +
    '<path d="M14 9.1H16V11.1Q16 12.2 15 12.6Q14 12.2 14 11.1Z" fill="#c09300"/><rect x="14.2" y="9.4" width="1.6" height=".55" fill="#ce1126"/><rect x="14.2" y="10.1" width="1.6" height=".55" fill="#fff"/><rect x="14.2" y="10.8" width="1.6" height=".5" fill="#000"/><path d="M13.2 13.6H16.8" stroke="#c09300" stroke-width=".4"/>',
  CHI: '<rect width="30" height="10" fill="#fff"/><rect y="10" width="30" height="10" fill="#d52b1e"/><rect width="10" height="10" fill="#0039a6"/>' + STN(5, 5, 2.6, 1.0, 5, '#fff'),
  AUS: '<rect width="30" height="20" fill="#00247d"/>' + UJ(0, 0, 15, 10, 'ujA') + STN(7.5, 15.3, 2.7, 1.2, 7, '#fff') + STN(22.4, 5.6, 1.15, 0.5, 7, '#fff') + STN(18.4, 10.4, 1.15, 0.5, 7, '#fff') + STN(26.2, 9.2, 1.15, 0.5, 7, '#fff') + STN(22.4, 16.2, 1.15, 0.5, 7, '#fff') + STN(24.4, 12.3, 0.6, 0.25, 5, '#fff'),
  PER: V3('#d91023', '#fff', '#d91023') + '<path d="M12.7 10.2Q12.7 14 15 15.3Q17.3 14 17.3 10.2M13.1 14Q15 15.4 16.9 14" fill="none" stroke="#2f7d32" stroke-width=".55"/>' +
    '<path d="M13.3 6.9H16.7V10.8Q16.7 12.5 15 13.2Q13.3 12.5 13.3 10.8Z" fill="#fff" stroke="#9c7a2a" stroke-width=".3"/><path d="M13.3 6.9H15V9.6H13.3Z" fill="#7ec8f0"/><path d="M13.7 9.3Q14.1 8 14.7 8.2L14.6 9.3Z" fill="#c89850"/><path d="M15 6.9H16.7V9.6H15Z" fill="#fff"/><path d="M15.85 9.4V7.8" stroke="#3a8a3a" stroke-width=".35"/><circle cx="15.85" cy="7.6" r=".55" fill="#3a8a3a"/><path d="M13.3 9.6H16.7V10.8Q16.7 12.5 15 13.2Q13.3 12.5 13.3 10.8Z" fill="#d91023"/><path d="M14.2 11.2Q15 10.4 15.9 11.3L15.5 12 14.5 12Z" fill="#e8b92b"/><path d="M14.2 5.9H15.8L15.6 6.8H14.4Z" fill="#c8a030"/>',
  PAR: '<rect width="30" height="6.67" fill="#d52b1e"/><rect y="6.67" width="30" height="6.66" fill="#fff"/><rect y="13.33" width="30" height="6.67" fill="#0038a8"/><circle cx="15" cy="10" r="2.9" fill="#fff"/><path d="M12.6 8.7A2.9 2.9 0 0 1 17.4 8.7M12.4 11.6A2.9 2.9 0 0 0 17.6 11.6" fill="none" stroke="#2a7a3c" stroke-width=".6"/><circle cx="15" cy="10" r="2.9" fill="none" stroke="#d52b1e" stroke-width=".25"/><circle cx="15" cy="10" r="2.2" fill="none" stroke="#0038a8" stroke-width=".25"/>' + STN(15, 10, 1.15, 0.45, 5, '#f2c200'),
  SMR: '<rect width="30" height="10" fill="#fff"/><rect y="10" width="30" height="10" fill="#5eb6e4"/><path d="M11.4 13.4Q11.4 7.5 15 5.2Q18.6 7.5 18.6 13.4" fill="none" stroke="#2f8a3c" stroke-width=".5"/><path d="M12.8 7.6H17.2V10.8Q17.2 12.6 15 13.4Q12.8 12.6 12.8 10.8Z" fill="#5eb6e4" stroke="#d4af37" stroke-width=".3"/><rect x="13.3" y="9.2" width="3.4" height=".8" fill="#fff"/><path d="M13.3 9.2V8.3H13.9V8.9H14.7V8.3H15.3V8.9H16.1V8.3H16.7V9.2Z" fill="#fff"/><path d="M13.2 11.6L14 10 14.6 11.2 15.2 9.8 15.8 11.2 16.4 10 16.8 11.6Z" fill="#fff"/><path d="M12.8 6.6L13.3 5.4 14 6.2 15 5 16 6.2 16.7 5.4 17.2 6.6Z" fill="#e0b020" stroke="#8a6a1f" stroke-width=".15"/><path d="M11.9 14.2Q15 15.6 18.1 14.2" fill="none" stroke="#d4af37" stroke-width=".3"/>',
  AND: V3('#10069f', '#fedf00', '#d50032') + '<path d="M12.8 7.4H17.2V11Q17.2 13 15 13.9Q12.8 13 12.8 11Z" fill="#fedf00" stroke="#d50032" stroke-width=".35"/><path d="M12.8 7.4H15V10.4H12.8Z" fill="#fedf00"/><path d="M13.3 7.7H14.5V9.2L13.9 9.8 13.3 9.2Z" fill="#d50032"/><path d="M15.6 7.6V10.2M16.4 7.6V10.2M17 7.6V10.2" stroke="#d50032" stroke-width=".3"/><path d="M13.2 10.6V12.5M13.9 10.6V12.8M14.6 10.6V12.5" stroke="#d50032" stroke-width=".3"/><path d="M15.5 11.2H16.5V11.9H15.5ZM16 12.1Q16.5 12.4 16.8 11.6" fill="#d50032" stroke="#d50032" stroke-width=".25"/><path d="M12.8 6.7L13.3 5.7 14.1 6.4 15 5.5 15.9 6.4 16.7 5.7 17.2 6.7Z" fill="#d4af37" stroke="#7a5a10" stroke-width=".12"/>',
  VEN: H3('#ffcc00', '#00247d', '#cf142b') + '<rect width="30" height="6.67" fill="#ffcc00"/><rect y="6.67" width="30" height="6.66" fill="#00247d"/><rect y="13.33" width="30" height="6.67" fill="#cf142b"/>' + [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = (-150 + i * 120 / 7) * Math.PI / 180; return STN(15 + 7.6 * Math.cos(a), 14.9 + 5.4 * Math.sin(a), 0.95, 0.4, 5, '#fff'); }).join('') +
    '<path d="M1.3 1.3H5.6V4.2Q5.6 5.8 3.45 6.6Q1.3 5.8 1.3 4.2Z" fill="#fff" stroke="#9c7a2a" stroke-width=".2"/><path d="M1.5 1.5H3.45V3.5H1.5Z" fill="#cf142b"/><path d="M3.45 1.5H5.4V3.5H3.45Z" fill="#00247d"/><path d="M1.5 3.5H5.4V5Q5.4 5.6 3.45 6.3Q1.5 5.6 1.5 5Z" fill="#ffcc00"/><path d="M2.5 4.6Q3.4 3.8 4.4 4.6L4 5.3H2.9Z" fill="#fff"/><path d="M1 2.3Q.9 5.6 3.45 7M5.9 2.3Q6 5.6 3.45 7" fill="none" stroke="#2f7d32" stroke-width=".35"/>',
  FIL: '<rect width="30" height="10" fill="#0038a8"/><rect y="10" width="30" height="10" fill="#ce1126"/><path d="M0 0L15 10 0 20Z" fill="#fff"/>' + RAYS(4.6, 10, 1.7, 3.6, 8, '#fcd116', 0.25) + RAYS(4.6, 10, 1.6, 2.7, 8, '#fcd116', 0.35).replace(/<polygon/g, '<polygon transform="rotate(22.5 4.6 10)"') + '<circle cx="4.6" cy="10" r="1.65" fill="#fcd116"/>' + STN(1.8, 3.6, 1.1, 0.45, 5, '#fcd116') + STN(1.8, 16.4, 1.1, 0.45, 5, '#fcd116') + STN(11.1, 10, 1.1, 0.45, 5, '#fcd116'),
  IND: '<rect width="30" height="6.67" fill="#ff9933"/><rect y="6.67" width="30" height="6.66" fill="#fff"/><rect y="13.33" width="30" height="6.67" fill="#138808"/><circle cx="15" cy="10" r="2.7" fill="none" stroke="#000080" stroke-width=".4"/><circle cx="15" cy="10" r=".45" fill="#000080"/>' + Array.from({ length: 24 }, (_, k) => { const a = k * Math.PI / 12; return `<path d="M15 10L${(15 + Math.cos(a) * 2.6).toFixed(2)} ${(10 + Math.sin(a) * 2.6).toFixed(2)}" stroke="#000080" stroke-width=".18"/>`; }).join('') + Array.from({ length: 24 }, (_, k) => { const a = (k + 0.5) * Math.PI / 12; return `<circle cx="${(15 + Math.cos(a) * 2.35).toFixed(2)}" cy="${(10 + Math.sin(a) * 2.35).toFixed(2)}" r=".14" fill="#000080"/>`; }).join(''),
  KSA: '<rect width="30" height="20" fill="#006c35"/><g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width=".55"><path d="M5.2 9.6H24.8"/><path d="M6.5 9.6V5.6M9 9.6V6.2M11.4 9.6V5.4M14.4 9.6V6M16.6 9.6V5.4M19.2 9.6V6.1M21.6 9.6V5.5M23.6 9.6V6.4"/><path d="M7.4 9.6Q8.2 8 9 9.6M10 9.6Q10.7 8.2 11.4 9.6M12.2 9.6Q13.3 7.4 14.4 9.6M17.2 9.6Q18.2 8 19.2 9.6M20.2 9.6Q20.9 8.2 21.6 9.6"/><path d="M7 11.4Q8.8 12.2 10.6 11.2T14.4 11.3T18.2 11.1T22.6 11.3"/></g><circle cx="8.2" cy="4.3" r=".3" fill="#fff"/><circle cx="12.7" cy="4.6" r=".3" fill="#fff"/><circle cx="17.7" cy="4.4" r=".3" fill="#fff"/><circle cx="12.6" cy="8" r=".3" fill="#fff"/>' +
    '<path d="M5.4 14.9L21.4 13.4V15.6Z" fill="#fff"/><path d="M21.4 13.4V15.7" stroke="#fff" stroke-width=".7"/><rect x="21" y="12.4" width=".9" height="4.2" rx=".4" fill="#fff"/><rect x="21.9" y="13.5" width="2.6" height="1.6" fill="#fff"/><circle cx="24.9" cy="14.3" r=".8" fill="#fff"/>',
  QAT: (() => { let p = 'M0 0H8.6'; const n = 9, h = 20 / n; for (let i = 0; i < n; i++) p += `L12.1 ${((i + 0.5) * h).toFixed(2)}L8.6 ${((i + 1) * h).toFixed(2)}`; return `<rect width="30" height="20" fill="#8d1b3d"/><path d="${p}H0Z" fill="#fff"/>`; })(),
  GRE: '<rect width="30" height="20" fill="#0d5eaf"/>' + [1, 3, 5, 7].map(i => `<rect y="${(i * 20 / 9).toFixed(2)}" width="30" height="${(20 / 9).toFixed(2)}" fill="#fff"/>`).join('') + '<rect width="11.11" height="11.11" fill="#0d5eaf"/><rect x="4.45" width="2.22" height="11.11" fill="#fff"/><rect y="4.45" width="11.11" height="2.22" fill="#fff"/>',
  THA: '<rect width="30" height="20" fill="#a51931"/><rect y="3.33" width="30" height="13.34" fill="#f4f5f8"/><rect y="6.67" width="30" height="6.66" fill="#2d2a4a"/>'
};
const COUNTRIES = {
  ESP: { n: 'España', c1: '#d62828', c2: '#ffc300', bias: { POT: 1, PES: 1, PRE: 2, VIS: 1 }, best: true, tag: 'La mejor plantilla del mundo', svg: NF.ESP },
  FRA: { n: 'Francia', c1: '#1d46c4', c2: '#ffffff', bias: { POT: 1, PRE: 1, VIS: 1, PES: 1 }, tag: 'Pegada', svg: V3('#0055a4', '#fff', '#ef4135') },
  ITA: { n: 'Italia', c1: '#1c6fe6', c2: '#ffffff', bias: { PES: 2, PRE: 1, POT: 1, VIS: 1 }, tag: 'Catenaccio', svg: V3('#009246', '#fff', '#ce2b37') },
  ALE: { n: 'Alemania', c1: '#f1f1f1', c2: '#111111', bias: { POT: 1, PRE: 1, PES: 1, VIS: 1 }, tag: 'Máquina', svg: H3('#000', '#dd0000', '#ffce00') },
  BRA: { n: 'Brasil', c1: '#ffd400', c2: '#0a8a3c', bias: { VIS: 2, POT: 1, PRE: 1, PES: 1 }, tag: 'Jogo bonito', svg: NF.BRA },
  ARG: { n: 'Argentina', c1: '#7ec8ff', c2: '#ffffff', bias: { POT: 1, VIS: 1, PRE: 1, PES: 1 }, tag: 'Garra', svg: NF.ARG },
  ING: { n: 'Inglaterra', c1: '#f4f4f4', c2: '#c8102e', bias: { PES: 1, POT: 1, VIS: 1, PRE: 1 }, tag: 'Fútbol directo', svg: '<rect width="30" height="20" fill="#fff"/><rect x="13" width="4" height="20" fill="#c8102e"/><rect y="8" width="30" height="4" fill="#c8102e"/>' },
  POR: { n: 'Portugal', c1: '#b3121f', c2: '#0a7a3d', bias: { POT: 1, PRE: 1, VIS: 1, PES: 1 }, tag: 'Estrella', svg: NF.POR },
  PBA: { n: 'Países Bajos', c1: '#ff7a00', c2: '#21468b', bias: { PRE: 1, VIS: 1, POT: 1, PES: 1 }, tag: 'Fútbol total', svg: H3('#ae1c28', '#fff', '#21468b') },
  BEL: { n: 'Bélgica', c1: '#d71920', c2: '#111111', bias: { PRE: 1, PES: 1, VIS: 1, POT: 1 }, tag: 'Generación dorada', svg: V3('#111', '#fdda24', '#ef3340') },
  JPN: { n: 'Japón', c1: '#1c3a8a', c2: '#ffffff', bias: { PRE: 2, VIS: 1 }, tag: 'Samuráis', svg: '<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#bc002d"/>' },
  MEX: { n: 'México', c1: '#0a7a3d', c2: '#ffffff', bias: { VIS: 1, POT: 1, PES: 1 }, tag: 'Tri', svg: V3('#006847', '#fff', '#ce1126') + MEX_EMB },
  CRO: { n: 'Croacia', c1: '#e31b23', c2: '#ffffff', bias: { PES: 1, PRE: 1, VIS: 1, POT: 1 }, tag: 'Cuadrados', svg: H3('#f00', '#fff', '#171796') + '<defs><clipPath id="croClip"><path d="M9.6 6.6H20.4V11.4Q20.4 15.9 15 18.2Q9.6 15.9 9.6 11.4Z"/></clipPath></defs><path d="M9.6 6.6H20.4V11.4Q20.4 15.9 15 18.2Q9.6 15.9 9.6 11.4Z" fill="#fff" stroke="#fff" stroke-width="1"/><g clip-path="url(#croClip)"><rect x="9.6" y="6.6" width="2.16" height="2.3" fill="#e31b23"/><rect x="11.76" y="6.6" width="2.16" height="2.3" fill="#fff"/><rect x="13.92" y="6.6" width="2.16" height="2.3" fill="#e31b23"/><rect x="16.08" y="6.6" width="2.16" height="2.3" fill="#fff"/><rect x="18.24" y="6.6" width="2.16" height="2.3" fill="#e31b23"/><rect x="9.6" y="8.9" width="2.16" height="2.3" fill="#fff"/><rect x="11.76" y="8.9" width="2.16" height="2.3" fill="#e31b23"/><rect x="13.92" y="8.9" width="2.16" height="2.3" fill="#fff"/><rect x="16.08" y="8.9" width="2.16" height="2.3" fill="#e31b23"/><rect x="18.24" y="8.9" width="2.16" height="2.3" fill="#fff"/><rect x="9.6" y="11.2" width="2.16" height="2.3" fill="#e31b23"/><rect x="11.76" y="11.2" width="2.16" height="2.3" fill="#fff"/><rect x="13.92" y="11.2" width="2.16" height="2.3" fill="#e31b23"/><rect x="16.08" y="11.2" width="2.16" height="2.3" fill="#fff"/><rect x="18.24" y="11.2" width="2.16" height="2.3" fill="#e31b23"/><rect x="9.6" y="13.5" width="2.16" height="2.3" fill="#fff"/><rect x="11.76" y="13.5" width="2.16" height="2.3" fill="#e31b23"/><rect x="13.92" y="13.5" width="2.16" height="2.3" fill="#fff"/><rect x="16.08" y="13.5" width="2.16" height="2.3" fill="#e31b23"/><rect x="18.24" y="13.5" width="2.16" height="2.3" fill="#fff"/><rect x="9.6" y="15.8" width="2.16" height="2.3" fill="#e31b23"/><rect x="11.76" y="15.8" width="2.16" height="2.3" fill="#fff"/><rect x="13.92" y="15.8" width="2.16" height="2.3" fill="#e31b23"/><rect x="16.08" y="15.8" width="2.16" height="2.3" fill="#fff"/><rect x="18.24" y="15.8" width="2.16" height="2.3" fill="#e31b23"/></g><path d="M9.6 6.6H20.4V11.4Q20.4 15.9 15 18.2Q9.6 15.9 9.6 11.4Z" fill="none" stroke="#d8dbe6" stroke-width=".4"/><path d="M9.7 3.2H11.66V4.6Q11.66 5.8 10.68 5.8Q9.7 5.8 9.7 4.6Z" fill="#e31b23" stroke="#fff" stroke-width=".25"/><path d="M11.86 3.2H13.82V4.6Q13.82 5.8 12.84 5.8Q11.86 5.8 11.86 4.6Z" fill="#fff" stroke="#fff" stroke-width=".25"/><path d="M14.02 3.2H15.98V4.6Q15.98 5.8 15 5.8Q14.02 5.8 14.02 4.6Z" fill="#2b4fd0" stroke="#fff" stroke-width=".25"/><path d="M16.18 3.2H18.14V4.6Q18.14 5.8 17.16 5.8Q16.18 5.8 16.18 4.6Z" fill="#fff" stroke="#fff" stroke-width=".25"/><path d="M18.34 3.2H20.3V4.6Q20.3 5.8 19.32 5.8Q18.34 5.8 18.34 4.6Z" fill="#e31b23" stroke="#fff" stroke-width=".25"/>' },
  SUE: { n: 'Suecia', c1: '#ffcd00', c2: '#006aa7', bias: { PES: 2, PRE: 1 }, tag: 'Muro nórdico', svg: '<rect width="30" height="20" fill="#006aa7"/><rect x="9" width="4" height="20" fill="#fecc00"/><rect y="8" width="30" height="4" fill="#fecc00"/>' },
  COL: { n: 'Colombia', c1: '#ffd100', c2: '#003893', bias: { POT: 1, VIS: 1, PRE: 1 }, tag: 'Cafeteros', svg: '<rect width="30" height="20" fill="#fcd116"/><rect y="10" width="30" height="5" fill="#003893"/><rect y="15" width="30" height="5" fill="#ce1126"/>' },
  USA: { n: 'EE. UU.', c1: '#1b3a7a', c2: '#bf0a30', bias: { POT: 1, PES: 1, VIS: 1 }, tag: 'Stars & Stripes', svg: NF.USA },
  URU: { n: 'Uruguay', c1: '#7ec8ff', c2: '#ffffff', bias: { PES: 1, POT: 1, PRE: 1, VIS: 1 }, tag: 'Garra charrúa', svg: NF.URU },
  MAR: { n: 'Marruecos', c1: '#c1272d', c2: '#006233', bias: { PRE: 1, PES: 1, POT: 1 }, tag: 'Leones del Atlas', svg: NF.MAR },
  COR: { n: 'Corea del Sur', c1: '#ffffff', c2: '#c60c30', bias: { PRE: 2, VIS: 1 }, tag: 'Tigres de Asia', svg: NF.COR },
  SUI: { n: 'Suiza', c1: '#d52b1e', c2: '#ffffff', bias: { PES: 1, PRE: 1, VIS: 1 }, tag: 'Reloj suizo', svg: '<rect width="30" height="20" fill="#d52b1e"/><rect x="13" y="4" width="4" height="12" fill="#fff"/><rect x="9" y="8" width="12" height="4" fill="#fff"/>' },
  DIN: { n: 'Dinamarca', c1: '#c8102e', c2: '#ffffff', bias: { PRE: 1, VIS: 1, PES: 1 }, tag: 'Dinamita roja', svg: '<rect width="30" height="20" fill="#c8102e"/><rect x="9" width="3" height="20" fill="#fff"/><rect y="8.5" width="30" height="3" fill="#fff"/>' },
  TUR: { n: 'Turquía', c1: '#e30a17', c2: '#ffffff', bias: { POT: 1, VIS: 1, PRE: 1 }, tag: 'Luna creciente', svg: NF.TUR },
  NOR: { n: 'Noruega', c1: '#ba0c2f', c2: '#00205b', bias: { POT: 2, VIS: 1 }, tag: 'Vikingos', svg: '<rect width="30" height="20" fill="#ba0c2f"/><rect x="8" width="5" height="20" fill="#fff"/><rect y="7.5" width="30" height="5" fill="#fff"/><rect x="9.2" width="2.6" height="20" fill="#00205b"/><rect y="8.7" width="30" height="2.6" fill="#00205b"/>' },
  SEN: { n: 'Senegal', c1: '#00853f', c2: '#fdef42', bias: { POT: 1, VIS: 1, PES: 1 }, tag: 'Leones de la Teranga', svg: V3('#00853f', '#fdef42', '#e31b23') + '<path d="M15 6l1.3 3.6h3.7l-3 2.2 1.1 3.6-3.1-2.2-3.1 2.2 1.1-3.6-3-2.2h3.7z" fill="#00853f"/>' },
  POL: { n: 'Polonia', c1: '#ffffff', c2: '#dc143c', bias: { PES: 1, POT: 1 }, tag: 'Águilas blancas', svg: '<rect width="30" height="10" fill="#fff"/><rect y="10" width="30" height="10" fill="#dc143c"/>' },
  EGI: { n: 'Egipto', c1: '#c8102e', c2: '#111111', bias: { POT: 1, PRE: 1 }, tag: 'Faraones', svg: NF.EGI },
  NIG: { n: 'Nigeria', c1: '#008751', c2: '#ffffff', bias: { POT: 2 }, tag: 'Águilas Verdes', svg: V3('#008751', '#fff', '#008751') },
  CHI: { n: 'Chile', c1: '#d52b1e', c2: '#0039a6', bias: { VIS: 1, PES: 1 }, tag: 'La Roja', svg: NF.CHI },
  AUT: { n: 'Austria', c1: '#ed2939', c2: '#ffffff', bias: { PES: 1, POT: 1 }, tag: 'Presión alta', svg: H3('#ed2939', '#fff', '#ed2939') },
  GHA: { n: 'Ghana', c1: '#ffffff', c2: '#ce1126', bias: { POT: 1, VIS: 1 }, tag: 'Estrellas Negras', svg: H3('#ce1126', '#fcd116', '#006b3f') + '<path d="M15 6.5l1.2 3.4h3.6l-2.9 2.1 1.1 3.4-3-2.1-3 2.1 1.1-3.4-2.9-2.1h3.6z" fill="#111"/>' },
  SCO: { n: 'Escocia', c1: '#0a4aa0', c2: '#ffffff', bias: { PES: 1, POT: 1 }, tag: 'Tartan Army', svg: '<rect width="30" height="20" fill="#0065bd"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="3.2"/>' },
  UCR: { n: 'Ucrania', c1: '#ffd700', c2: '#0057b7', bias: { PRE: 1, VIS: 1 }, tag: 'Azul y amarillo', svg: '<rect width="30" height="10" fill="#0057b7"/><rect y="10" width="30" height="10" fill="#ffd700"/>' },
  GLO: { n: 'GlobiColegas', c1: '#bb8ecf', c2: '#bb8ecf', bias: {}, allStat: 5, men: 9, abs3: 'arana', names: ['AleXMan98', 'LegenDRay', 'GuinK', 'Pady', 'Œ Dani'], tag: 'Los colegas de Globi', svg: '<rect width="30" height="20" fill="#bb8ecf"/><path d="M15 12.1q-1.2 1.6 0 2.6t0 2.4" stroke="#fff" stroke-width=".4" fill="none"/><ellipse cx="15" cy="8.6" rx="3.2" ry="3.8" fill="#e11d2e"/><path d="M15 12.2l-.8 1.1h1.6z" fill="#e11d2e"/><ellipse cx="13.8" cy="7.2" rx=".8" ry="1.3" fill="#fff" opacity=".45" transform="rotate(20 13.8 7.2)"/>' },
  CMR: { n: 'Camerún', c1: '#00a35a', c2: '#fcd116', bias: { POT: 2 }, tag: 'Leones Indomables', svg: V3('#007a5e', '#ce1126', '#fcd116') + '<path d="M15 6.5l1.2 3.4h3.6l-2.9 2.1 1.1 3.4-3-2.1-3 2.1 1.1-3.4-2.9-2.1h3.6z" fill="#fcd116"/>' },
  PER: { n: 'Perú', c1: '#d91023', c2: '#ffffff', bias: { PRE: 1, PES: 1 }, tag: 'La Blanquirroja', svg: NF.PER },
  AUS: { n: 'Australia', c1: '#ffcd00', c2: '#00843d', bias: { PES: 1, VIS: 1 }, tag: 'Socceroos', svg: NF.AUS },
  CHN: { n: 'China', c1: '#e8222a', c2: '#ffde00', bias: { PRE: 1 }, tag: 'El Dragón Rojo', svg: '<rect width="30" height="20" fill="#de2910"/>' + ST(6, 5.5, 3.2, '#ffde00') + ST(11.5, 2.2, 1, '#ffde00') + ST(13.4, 4.4, 1, '#ffde00') + ST(13.4, 7.2, 1, '#ffde00') + ST(11.5, 9.2, 1, '#ffde00') },
  IRL: { n: 'Irlanda', c1: '#169b62', c2: '#ffffff', bias: { POT: 1, PES: 1 }, tag: 'Los Chicos de Verde', svg: V3('#169b62', '#fff', '#ff883e') },
  GRE: { n: 'Grecia', c1: '#0d5eaf', c2: '#ffffff', bias: { PES: 1, PRE: 1 }, tag: 'Campeones de 2004', svg: NF.GRE },
  THA: { n: 'Tailandia', c1: '#2b3a8c', c2: '#e3262e', bias: { VIS: 1, PRE: 1 }, tag: 'Elefantes de Guerra', svg: NF.THA },
  CAN: { n: 'Canadá', c1: '#d52b1e', c2: '#ffffff', bias: { PES: 1, POT: 1 }, tag: 'Los Rojos del Norte', svg: '<rect width="30" height="20" fill="#d52b1e"/><rect x="7.5" width="15" height="20" fill="#fff"/><polygon points="15 3.2 16.2 5.6 17.7 4.9 17.2 8.1 19.5 6.8 19.1 8.6 21.4 9 19.5 10.9 20.2 11.7 15.9 12.6 16.1 14.3 15.4 14.3 15.4 16.2 14.6 16.2 14.6 14.3 13.9 14.3 14.1 12.6 9.8 11.7 10.5 10.9 8.6 9 10.9 8.6 10.5 6.8 12.8 8.1 12.3 4.9 13.8 5.6" fill="#d52b1e"/>' },
  CIV: { n: 'Costa de Marfil', c1: '#f77f00', c2: '#009e60', bias: { POT: 1, PES: 1 }, tag: 'Los Elefantes', svg: V3('#f77f00', '#fff', '#009e60') },
  SMR: { n: 'San Marino', c1: '#5eb6e4', c2: '#ffffff', bias: { MEN: 1 }, tag: 'La Serenísima', svg: NF.SMR },
  PAR: { n: 'Paraguay', c1: '#d52b1e', c2: '#ffffff', bias: { PES: 1, PRE: 1 }, tag: 'La Albirroja', svg: NF.PAR },
  FIN: { n: 'Finlandia', c1: '#003580', c2: '#ffffff', bias: { PES: 1, PRE: 1 }, tag: 'Los Búhos Azules', svg: '<rect width="30" height="20" fill="#fff"/><rect x="8" width="4" height="20" fill="#003580"/><rect y="8" width="30" height="4" fill="#003580"/>' },
  ROU: { n: 'Rumanía', c1: '#fcd116', c2: '#002b7f', bias: { PES: 1, VIS: 1 }, tag: 'Los Tricolores', svg: V3('#002b7f', '#fcd116', '#ce1126') },
  AND: { n: 'Andorra', c1: '#10069f', c2: '#fedf00', bias: { MEN: 1 }, tag: 'Los Pirineos', svg: NF.AND },
  CRC: { n: 'Costa Rica', c1: '#ce1126', c2: '#002b7f', bias: { PES: 1, PRE: 1 }, tag: 'Los Ticos', svg: '<rect width="30" height="20" fill="#002b7f"/><rect y="3" width="30" height="14" fill="#fff"/><rect y="6" width="30" height="8" fill="#ce1126"/>' },
  VEN: { n: 'Venezuela', c1: '#cf142b', c2: '#ffcc00', bias: { POT: 1, VIS: 1 }, tag: 'La Vinotinto', svg: NF.VEN },
  FIL: { n: 'Filipinas', c1: '#0038a8', c2: '#fcd116', bias: { PRE: 1, VIS: 1 }, tag: 'Las Azkals', svg: NF.FIL },
  IND: { n: 'India', c1: '#ff9933', c2: '#138808', bias: { VIS: 1, PRE: 1 }, tag: 'Tigres Azules', svg: NF.IND },
  KSA: { n: 'Arabia Saudí', c1: '#006c35', c2: '#ffffff', bias: { POT: 1, PRE: 1 }, tag: 'Los Halcones Verdes', svg: NF.KSA },
  QAT: { n: 'Catar', c1: '#8a1538', c2: '#ffffff', bias: { PRE: 1, PES: 1 }, tag: 'Los Granates', svg: NF.QAT },
  GEO: { n: 'Georgia', c1: '#ff0000', c2: '#ffffff', bias: { POT: 1, VIS: 1 }, tag: 'Los Cruzados', svg: '<rect width="30" height="20" fill="#fff"/><rect x="13" width="4" height="20" fill="#f00"/><rect y="8" width="30" height="4" fill="#f00"/>' + [[6.5, 4], [23.5, 4], [6.5, 16], [23.5, 16]].map(([x, y]) => `<rect x="${x - 1.5}" y="${y - .5}" width="3" height="1" fill="#f00"/><rect x="${x - .5}" y="${y - 1.5}" width="1" height="3" fill="#f00"/>`).join('') },
};
/* nivel real de cada equipo (ránking FIFA / fuerza de los clubes): +3 élite mundial, +2 gran equipo, +1 muy bueno, 0 resto. Se suma a TODAS las estadísticas */
const TIER = { ESP: 1, ARG: 3, FRA: 3, ING: 2, BRA: 2, POR: 2, PBA: 2, ALE: 2, BEL: 1, ITA: 1, CRO: 1, MAR: 1, COL: 1, URU: 1,
  SUI: 0, JPN: 0, SEN: 0, MEX: 0, USA: 0, DIN: 0, NOR: 0, AUT: 0, COR: 0, TUR: 0, UCR: 0, POL: 0, SUE: 0, EGI: 0, NIG: 0, CMR: 0, GHA: 0, CHI: 0, AUS: 0, PER: 0, SCO: 0, CHN: -1, IRL: 0, GRE: 0, THA: -1, CAN: 0, CIV: 0, PAR: 0, SMR: -2,
  RMA: 3, MCI: 3, PSG: 3, BAR: 1, BAY: 2, LIV: 2, INT: 2, ARS: 2, LEV: 1, ATM: 1, NAP: 1, JUV: 1, MIL: 1, ATA: 1,
  BVB: 0, CHE: 0, RBL: 0, MUN: 0, TOT: 0, ROM: 0, MON: 0, SEV: 0, OLM: 0, LYO: 0, VAL: 0, CEL: 0, LIL: 0, NIC: 0, SGE: 0, VFB: 0 };
Object.assign(TIER, { FIN: 0, ROU: 0, AND: -1, CRC: 0, VEN: 0, FIL: -1, IND: -1, KSA: 0, QAT: 0, GEO: 0 });
const CODES = Object.keys(COUNTRIES);
const CLUB_CODES = [];
const ALL_CODES = CODES;
const LEAGUES = [
  { k: 'SEL', n: 'Selecciones', codes: CODES },
];
const flagSVG = (code, cls = '') => `<svg class="flag ${cls}" viewBox="0 0 30 20" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${COUNTRIES[code].svg}</svg>`;
const flagURI = code => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20" width="300" height="200" preserveAspectRatio="none">${COUNTRIES[code].svg}</svg>`);

/* ---------- roles, estadísticas, habilidades, reliquias ---------- */
const STATS = {
  POT: { n: 'Potencia',  icon: '💥', d: 'Velocidad y alcance del tiro: con 3 el jugador llega a medio campo; con 12, hasta el otro lado.' },
  PES: { n: 'Peso',      icon: '⚖️', d: 'Masa del jugador: empuja más y lo empujan menos.' },
  PRE: { n: 'Precisión', icon: '🎯', d: 'Con 12 el balón sale justo hacia donde apunta la línea; con 1 puede desviarse hasta ±22°.' },
  VIS: { n: 'Visión',    icon: '👁️', d: 'Visión de juego: cuánto de la trayectoria ves al apuntar. Con 12 ves unos 850 px del recorrido del balón; con 1, nada.' },
  MEN: { n: 'Mentalidad', icon: '🔥', d: 'Con 5 no cambia nada. Con 6 o más puede empezar el partido mejorado: hasta +0.3 con 6, +0.5 con 8, siempre +1 con 11 y siempre +2 con 12. Con menos de 5 puede perder hasta 0.3 (hasta 0.5 con 2 o menos).' },
};
const STAT_KEYS = Object.keys(STATS);
const ROLES = [
  { k: 'POR', n: 'Portero',   base: { POT: 3, PES: 5, PRE: 3, VIS: 1, MEN: 3 }, rk: 1.15 },
  { k: 'DEF', n: 'Defensa',   base: { POT: 4, PES: 5, PRE: 3, VIS: 1, MEN: 4 }, rk: 1 },
  { k: 'MED', n: 'Mediocentro', base: { POT: 4, PES: 3, PRE: 4, VIS: 2, MEN: 4 }, rk: 1 },
  { k: 'EXT', n: 'Extremo', base: { POT: 4, PES: 2, PRE: 3, VIS: 4, MEN: 3 }, rk: 0.96 },
  { k: 'DEL', n: 'Delantero', base: { POT: 5, PES: 2, PRE: 4, VIS: 3, MEN: 4 }, rk: 1 },
];
const STAR_COST = [0, 8, 14, 22, 32];
const STAR_BONUS = 1;                 // cada estrella extra suma +1 a todas las estadísticas (permanente)
const abSlots = stars => stars >= 5 ? 3 : stars >= 3 ? 2 : 1;   // más estrellas = más habilidades
const SHIRT = { POR: 1, DEF: 4, MED: 8, EXT: 7, DEL: 9 };
/* dorsal de cada jugador parodia = el de su figura real (orden: portero, defensa, medio, extremo, delantero) */
const NUM_OVERRIDE = { ESP: [23, 4, 8, 19, 7], BRA: [1, 12, 5, 7, 10], ARG: [23, 13, 24, 11, 10], FRA: [1, 4, 6, 11, 10], POR: [1, 4, 8, 11, 7], ING: [1, 2, 4, 10, 9], ALE: [1, 2, 8, 10, 7], ITA: [1, 5, 21, 10, 6], PBA: [1, 4, 21, 10, 11] };
const ABILITIES = {
  capitan:     { n: 'Gran Capitán', icon: '🎖️', price: 12, d: 'Al empezar el partido todos sus compañeros ganan +1 en una estadística al azar (+2 con 2 copias, +3 con 3). Se reinicia en cada partido.' },
  canon:       { n: 'Cañonero',     icon: '🚀', price: 9, d: '+30% de potencia por cada copia.' },
  iman:        { n: 'Imán',         icon: '🧲', price: 9, d: 'Atrae el balón cuando está cerca.' },
  gigante:     { n: 'Gigante',      icon: '🗿', price: 8, d: 'Tamaño y masa ×1.3.' },
  instinto:    { n: 'Instinto goleador', icon: '🎯', price: 10, d: 'Cuando un compañero le hace un pase, dispara directo a portería. 1 copia: poca fuerza y la dirección puede errar un 20%. 2: fuerza media y error del 10%. 3: máxima fuerza y sin errores.' },
  control:     { n: 'Control de balón', icon: '🛑', price: 8, d: 'Frena el balón cuando le llega (de un pase o de un tiro rival). 1 copia: lo frena casi en seco, pero el jugador sale disparado con la fuerza del golpe. 2 copias: lo frena en seco y el jugador sale poco. 3 copias: lo frena en seco y el jugador no se mueve nada.' },
  motiv:       { n: 'Motivado',     icon: '✨', price: 8, d: 'Durante la segunda mitad del partido sube todas sus estadísticas: +1 con 1 copia, +2 con 2 y +3 con 3.' },
  piedra:      { n: 'Piedra',       icon: '⚪', price: 9, d: 'Resiste los golpes del balón y de otros jugadores: con 1 copia se mueve poco, con 2 muy poco y con 3 no se mueve. Solo se desplaza cuando tira.' },
  hierro:      { n: 'Salud de hierro', icon: '🩹', price: 6, d: 'No le afectan el hielo ni el veneno. 1 copia: durante la primera mitad del partido. 2: durante todo el partido. 3: a todo el equipo durante todo el partido. Además el Vampiro le afecta menos: cada copia le quita 1 punto al drenaje.' },
  diamante:    { n: 'Diamante',     icon: '💎', price: 12, d: 'Los goles de este jugador dan más dinero: +$1 con 1 copia, +$2 con 2 y +$4 con 3.' },
  demonio:     { n: 'Contragolpe',  icon: '⚔️', price: 10, d: 'Cuando le llega un balón tocado por el rival, contraataca: tira solo a la portería rival. Dispersión: 30% con 1 copia, 20% con 2 y 5% con 3.' },
  vampiro:     { n: 'Vampiro',      icon: '🧛', price: 10, d: 'Si choca con un jugador rival antes de tocar el balón, le resta una estadística al azar: −1 con 1 copia, −2 con 2 y −3 con 3. Se reinicia al acabar el partido. La Salud de hierro del rival reduce el drenaje.' },
  goat:        { n: 'GOAT',         icon: '🐐', price: 14, d: 'Un 10% de probabilidad de jugar el partido con todo a 12. Con 2 copias, 30%; con 3, 50% y el balón siempre va a portería.' },
  fantasma:    { n: 'Fantasma',     icon: '👻', price: 10, d: 'Su tiro atraviesa jugadores (de cualquier equipo): 1 jugador con 1 copia, 2 con 2 copias y 3 con 3.' },
  ondaexp:     { n: 'Onda expansiva', icon: '💥', price: 9, d: 'Al golpear el balón, empuja a los jugadores cercanos (cuanto más pesan, menos se mueven). Radio pequeño con 1 copia, medio con 2 y grande con 3.' },
  aliento:     { n: 'Aliento helado', icon: '❄️', price: 10, d: 'Si es el jugador que tira y choca con un rival, puede congelarlo durante un turno (no de rebote): 25% con 1 copia, 50% con 2 y 100% con 3. La Salud de hierro lo evita.' },
  pasador:     { n: 'Pasador',      icon: '🤝', price: 8, d: 'Los balones que le rebotan se pasan al compañero más cercano. Con 1 copia, con la fuerza que lleve el balón; con 2, con la mitad; con 3, con la justa para que el balón se frene junto al compañero.' },
  marcador:    { n: 'Marcador',     icon: '🕵️', price: 8, d: 'Los rivales cercanos a él ven reducidas a la mitad todas sus estadísticas. Cuantas más copias, mayor es el alcance.' },
  impunidad:   { n: 'Impunidad',    icon: '🛡️', price: 8, d: 'Las faltas de este jugador no se sancionan: la primera con 1 copia, las 3 primeras con 2 y ninguna con 3.' },
  agresividad: { n: 'Agresividad',  icon: '🥊', price: 9, d: 'Si es el jugador que tira y golpea a un rival, puede lesionarlo y dejarlo 2 turnos completos fuera del partido: 10% con 1 copia, 30% con 2 y 50% con 3 (nunca a un portero; Salud de hierro protege).' },
  colocador:   { n: 'Colocador',    icon: '🎯', price: 9, d: 'Los balones que golpea y van al palo se meten en la portería rival con una probabilidad: 30% con 1 copia, 60% con 2 y 90% con 3.' },
  globo:       { n: 'Globo',        icon: '🎈', price: 8, d: 'El balón que golpea sale por arriba, como el balón de playa, y no choca con jugadores mientras vuela: salto corto con 1 copia, medio con 2 y largo con 3 (solo si el balón sale con fuerza).' },
  picadura:    { n: 'Picadura',     icon: '☠️', price: 9, d: 'Si choca con un rival puede envenenarlo (pierde puntería durante 2 turnos): 25% con 1 copia, 50% con 2 y 100% con 3. La Salud de hierro lo evita.' },
  arana:       { n: 'Araña',        icon: '🕷️', price: 9, d: 'Durante la jugada del rival se desplaza sola hacia el balón, siempre que esté a menos de 3 veces su tamaño.' },
};
/* Salud de hierro: 1 copia = inmune la primera mitad · 2 = todo el partido · 3 = todo el equipo todo el partido */
function hierroOn(w, b) {
  const n = abCount(b.abs, 'hierro'); if (n >= 2) return true;
  if (w.bodies.some(c => c.kind === 'cap' && c.team === b.team && abCount(c.abs, 'hierro') >= 3)) return true;
  return n === 1 && !w.half2;
}
/* mejora (o resta) una estadística de un jugador durante el partido y lo anota para enseñarlo en su ficha: src = icono del item */
function bumpCap(b, k, d, src) {
  const o = b.st[k], n = clamp(Math.round((o + d) * 10) / 10, 1, 12), real = Math.round((n - o) * 10) / 10; if (!real) return 0;
  b.st[k] = n;
  if (k === 'POT') b.vmax = Math.min(1500, b.vmax * potV(n) / potV(o));
  if (k === 'PES') { b.m += massFor(n) - massFor(o); b.dec += 9 * real; b.r *= 1 + 0.012 * real; }
  if (k === 'PRE') b.dev = devFor(n);
  b.ib = b.ib || {}; (b.ib[k] = b.ib[k] ? b.ib[k].slice() : []).push({ i: src, v: real });
  return real;
}
const BUMP_KEYS = ['POT', 'PES', 'PRE', 'VIS'];
/* Gran Capitán: al empezar el partido, cada compañero gana +N en una estadística al azar */
function applyCaptain(w, team) {
  w.bodies.forEach(c => {
    if (c.kind !== 'cap' || (team !== undefined && c.team !== team)) return; const n = abCount(c.abs, 'capitan'); if (!n) return;
    w.bodies.forEach(o => { if (o.kind === 'cap' && o.team === c.team && o !== c) { bumpCap(o, pick(BUMP_KEYS), n, '🎖️'); o.mot = true; } });
  });
}
const abCount = (abs, k) => { let n = 0; for (const x of abs || []) if (x === k) n++; return n; };   // las habilidades se pueden repetir hasta 3 veces: cada copia mejora el efecto
const AB_MAX = 3;
const PERKS = {
  reflejos:  { n: 'Reflejos',        icon: '⚡', price: 13, d: 'Puedes usar tus comodines también durante el turno del rival, justo antes de que tire.' },
  hinchada:  { n: 'Hinchada',        icon: '📣', price: 9,  d: '+12% de potencia en todos los jugadores.' },
  entrenador:{ n: 'Entrenador',      icon: '📋', price: 8,  d: '+2 turnos en cada partido.' },
  manoplas:  { n: 'Portero goleador', icon: '🧤', price: 11, d: 'Los goles marcados por el portero valen doble.' },
  vaina:     { n: 'Seguro de autogoles', icon: '🛡️', price: 9, d: 'Los goles en propia puerta no cuentan durante los 5 primeros turnos de cada partido.' },
  regalo:    { n: 'Regalo del rival', icon: '🎁', price: 9, d: 'Los autogoles del rival valen doble.' },
  golazo:    { n: 'Golazo',          icon: '🌠', price: 10, d: 'Los goles marcados desde el propio campo valen doble.' },
  botas:     { n: 'Botas de oro',    icon: '👟', price: 7,  d: '+$2 por cada gol marcado.' },
  arco:      { n: 'Portería ancha',  icon: '🥅', price: 9,  d: 'La portería rival es un 25% más ancha.' },
  prima:     { n: 'Prima de fichaje', icon: '💶', price: 8,  d: '+$4 adicionales por cada victoria.' },
  goleada:   { n: 'Prima por goleada', icon: '📈', price: 9, d: 'Al ganar, +$1 por cada gol de diferencia.' },
  sangre:    { n: 'Sangre fría', icon: '🧊', price: 12, d: 'Todos los penaltis propios son gol, aunque la barra se detenga fuera de la zona verde.' },
  aforo:     { n: 'Aforo completo', icon: '🏟', price: 22, use: true, d: 'Multiplica tu dinero por 2 al comprarla. Se activa al instante y no ocupa espacio de reliquia.' },
  junta:     { n: 'Junta de accionistas', icon: '💼', price: 14, use: true, d: 'Aporta $50 al comprarla. Se activa al instante y no ocupa espacio de reliquia.' },
  bolsillo:  { n: 'Bolsillo extra', icon: '🎒', price: 7, use: true, d: '+1 espacio para comodines. Se consume al comprarla y no ocupa espacio de reliquia.' },
  rebajas:   { n: 'Rebajas', icon: '🏷️', price: 8, d: 'Todo en la tienda cuesta la mitad: reliquias, habilidades, mejoras, comodines y estrellas.' },
  doble:     { n: 'Doble paga', icon: '💸', price: 16, d: 'Ganas el doble de dinero por partido.' },
  visor:     { n: 'Visor láser',     icon: '🔭', price: 7,  d: 'Ves un 40% más de la trayectoria al apuntar.' },
  pretemp:   { n: 'Pretemporada',    icon: '🏋️', price: 11, d: 'Tras cada victoria, una estadística al azar sube +1.' },
  guardian:  { n: 'Portero guardián', icon: '🧤', price: 14, d: 'El portero regresa solo a su posición inicial al terminar cada jugada, durante todo el partido.' },
  ventaja:   { n: 'Ventaja de oro',  icon: '🏆', price: 18, d: 'El partido empieza 1-0 a favor.' },
  teatrero:  { n: 'Teatrero', icon: '🎭', price: 9, d: 'Si un jugador rival golpea a uno de los tuyos antes de tocar el balón, se señala falta a tu favor.' },
  brazalete: { n: 'Brazalete de capitán', icon: '🎖️', price: 12, d: 'El capitán tiene siempre mentalidad 12.' },
};
const ITEMS = {
  doble:   { n: 'Jugada doble',  icon: '✌️', price: 6, d: 'Tiras dos veces seguidas.' },
  triple:  { n: 'Jugada triple', icon: '🔱', price: 10, d: 'Tiras tres veces seguidas.' },
  bloqueo: { n: 'Portería blindada', icon: '🛡️', price: 6, d: 'La portería queda bloqueada durante la próxima jugada del rival.' },
  silbato: { n: 'Falta táctica', icon: '🔔', price: 5, d: 'El rival pierde el próximo turno.' },
  var:     { n: 'Campo normal',  icon: '📺', price: 4, d: 'Anula el efecto del campo el resto del partido.' },
};
const FIELDS = {
  normal:  { n: 'Césped normal',  icon: '🏟️', d: 'Condiciones estándar.' },
  hielo:   { n: 'Campo de hielo', icon: '🧊', d: 'Superficie helada: jugadores y balón deslizan mucho más.' },
  barro:   { n: 'Campo de barro', icon: '🟤', d: 'Todo frena antes y los charcos detienen casi por completo.' },
  pinball: { n: 'Pinball',        icon: '🎰', d: 'Bumpers que lanzan a jugadores y balones.' },
  tilt:    { n: 'Campo inclinado', icon: '🌊', d: 'Sopla el viento y cambia de sentido cada turno, con nivel 1, 2 o 3 (cuanto más alto, menos probable y más empuja). No mueve a los jugadores de más de 3 de peso.' },
  iman:    { n: 'Agujero central', icon: '🌀', d: 'Una fuerza gravitatoria atrae todo hacia el centro.' },
  espacio: { n: 'Espacio', icon: '🪐', d: 'Gravedad inversa: todo es repelido desde el centro y flota.' },
  playa:   { n: 'Playa', icon: '🏖️', d: 'Arena que frena un poco, con sombrillas que tapan lo que haya debajo. Cada 3 jugadas una gaviota se lleva el balón al centro.' },
  jurasico: { n: 'Jurásico', icon: '🦖', d: 'Selva prehistórica: cada 2 jugadas se marca la huella de un T-Rex y, en la jugada siguiente, la pisa y lanza por los aires todo lo que haya cerca.' },
  ensueno: { n: 'Ensueño', icon: '🦄', d: 'Césped rosa lleno de brillitos. Las porterías suben y bajan despacio durante todo el partido.' },
  oscuro:  { n: 'A oscuras', icon: '🌑', d: 'Todo está muy oscuro: solo el balón y las porterías brillan.' },
  lluvia: { n: 'Lluvioso', icon: '🌧️', d: 'Llueve ligeramente y hay algún charco: si el balón pasa por uno se moja y se frena un poco. Cada 5 turnos cae un rayo en un lugar aleatorio (se marca un turno antes) y lanza por los aires a todo lo cercano.' },
  billar:  { n: 'Billar', icon: '🎱', d: 'El campo tiene troneras de mesa de billar: si el balón cae por una, vuelve al centro.' },
  turbo:   { n: 'Turbo', icon: '🏁', d: 'Zonas con flechas (como en Mario Kart) que empujan a balones y jugadores en la dirección que señalan.' },
  electrico: { n: 'Eléctrico', icon: '⚡', d: 'Los bordes están electrificados: el jugador que los toca sale disparado hacia atrás con un chispazo. El balón se electrifica al tocar un borde y, mientras le quede carga, lanza lejos a los jugadores que toca.' },
  niebla:  { n: 'Niebla', icon: '🌫️', d: 'Visibilidad reducida: solo se distingue lo cercano a los jugadores y al balón.' },
  tuneles: { n: 'Portales', icon: '🚪', d: 'Cuatro portales: los de arriba son azules y los de abajo naranjas. Lo que entra en uno (balón o jugador) sale por el de la esquina opuesta, en diagonal, con la misma velocidad.' },
};
const FIELD_KEYS = ['hielo', 'barro', 'pinball', 'tilt', 'iman', 'espacio', 'niebla', 'playa', 'jurasico', 'ensueno', 'oscuro', 'lluvia', 'billar', 'turbo', 'electrico', 'tuneles'];
const SUB_FIELDS = ['hielo', 'barro', 'pinball', 'tilt', 'iman', 'espacio', 'niebla'];
const BALLS = {
  normal:   { n: 'Clásico',   icon: '⚽', d: 'Balón estándar.' },
  hielo: { n: 'Hielo',  icon: '🧊', d: 'Resbala sobre el campo y apenas frena.' },
  pesado:   { n: 'Pesado',    icon: '🎱', d: 'Muy pesado: cuesta moverlo.' },
  gigante:  { n: 'Gigante',   icon: '🔵', d: 'Enorme: más fácil de tocar y de meter.' },
  mini:     { n: 'Mini',      icon: '🔹', d: 'Diminuto y muy rápido.' },
  loca:     { n: 'Loca',      icon: '🌈', d: 'Cambia de trayectoria de forma impredecible.' },
  tres_d:   { n: 'De playa',  icon: '🏖️', d: 'Balón de playa de colores: en cada tiro describe una parábola y pasa por encima de los jugadores.' },
  invisible: { n: 'Fantasma', icon: '👻', d: 'Tras el tiro se va volviendo invisible mientras rueda; al pararse reaparece.' },
  venenosa: { n: 'Venenosa',  icon: '☠️', d: 'Cada jugador que toca queda envenenado: pierde toda la puntería (±90° de error) durante todo el partido.' },
  explosivo: { n: 'Explosivo', icon: '💣', d: 'Cada toque de un jugador lo carga. Al quinto toque seguido sin gol explota: lanza lejos a los jugadores cercanos y vuelve al centro.' },
};
const BALL_KEYS = ['hielo', 'pesado', 'gigante', 'mini', 'loca', 'tres_d', 'venenosa', 'invisible', 'explosivo'];
/* nombres ficticios inspirados en nombres reales */
const NAME_POOLS = {
  ESP: [['Oker', 'Sargio', 'Xevi', 'Álvaro', 'Podro', 'Dani', 'Marc', 'Lomín'], ['Cosillos', 'Ramírez', 'Inuesto', 'Bosquel', 'Murato', 'Olmedo', 'Gavilán', 'Yemal-Diaz']],
  FRA: [['Kylion', 'Antoune', 'Paul', 'Ousmene', 'Raphoël', 'Hugo', 'Lucas', 'Théo'], ['Mbopé', 'Grozmann', 'Pugbé', 'Dombelé', 'Varène', 'Llaris-Fontaine', 'Hernán', 'Giraux-Bellec']],
  ITA: [['Gianlaigi', 'Fabeo', 'Andrea', 'Marco', 'Larenzo', 'Federaco', 'Nicolò', 'Alessio'], ['Boffone', 'Cannivaro', 'Perlo-Rossi', 'Virrati', 'Chiesano', 'Berella-Conti', 'Insugni', 'Totto']],
  ALE: [['Manuel', 'Thomas', 'Jemal', 'Toni', 'Leon', 'Koi', 'Joshua', 'Florian'], ['Neurar', 'Müllan', 'Mosialo', 'Kraos-Weber', 'Goratzko', 'Hevertz-Klein', 'Kommicht', 'Wertzen']],
  BRA: [['Ronaldanho', 'Vinócius', 'Naymar', 'Casomiro', 'Rodrego', 'Marcelo', 'Alesson', 'Raphenha'], ['Gaúchu', 'Júnior-Silva', 'da Silvera', 'Moreira', 'Cofú-Lima', 'Backer-Souza', 'Paquitá', 'Dos Santos']],
  ARG: [['Lionil', 'Ángel', 'Emiliono', 'Julián', 'Rodrigo', 'Lautoro', 'Inzo', 'Alaxis'], ['Massina', 'Di Murío', 'Martánez-Cuervo', 'Álvaro-Díaz', 'Di Paulo', 'Martánez-Toro', 'Fernándaz-Ruiz', 'Mac Allistar']],
  ING: [['Herry', 'Jode', 'Bukeyo', 'Phil', 'Declen', 'Marcas', 'Jurdan', 'Kale'], ['Kana-Wright', 'Bollingam', 'Suko', 'Fodan-Hill', 'Rici-Clarke', 'Rashferd-Pierce', 'Pickferth', 'Walkerson']],
  POR: [['Cristiona', 'Brano', 'Rúban', 'João', 'Bernardo', 'Diago', 'Rafael', 'Pipe'], ['Ronoldão', 'Fernandos-Pinto', 'Díaz-Costa', 'Fólix-Moura', 'Silvano', 'Jota-Almeida', 'Lião-Ferraz', 'Patrócio']],
  PBA: [['Virgel', 'Fronkie', 'Memphas', 'Cady', 'Denzal', 'Matthejs', 'Xevi', 'Nethan'], ['van Dyka', 'de Jongi', 'Depaoy', 'Gokpoh', 'Domfriez', 'de Lugt-Bos', 'Simons-Vermeer', 'Oké-Jansen']],
  BEL: [['Kovin', 'Romalu', 'Thibout', 'Edon', 'Jérémy', 'Youri', 'Axel', 'Leandro'], ['De Brayna', 'Lukeku-Peeters', 'Courtait', 'Hezar', 'Daku-Maes', 'Tielomans-Dubois', 'Witsal-Claes', 'Trossird-Janssens']],
  JPN: [['Takefisa', 'Kaoru', 'Daichi', 'Wataru', 'Hiroki', 'Ritsu', 'Takumi', 'Junya'], ['Kibo-Sato', 'Mutoma-Ito', 'Komada-Suzuki', 'Indo-Tanaka', 'Sakai-Mori', 'Duan-Hayashi', 'Minomino-Abe', 'Ito-Nakamura']],
  MEX: [['Hirvang', 'Guillermo', 'Raúl', 'Edson', 'Santiago', 'Luis', 'Jesús', 'César'], ['Lozani', 'Ochea-Reyes', 'Jimónez-Cruz', 'Álverez-Ríos', 'Gimánez-Soto', 'Chávez-Luna', 'Carona-Vega', 'Montes-Orta']],
  CRO: [['Luko', 'Ivan', 'Mateo', 'Jasko', 'Dominik', 'Marcelo', 'Andrej', 'Mario'], ['Modrico', 'Rekitik-Babić', 'Kovačoc-Horvat', 'Gvardial-Jurić', 'Luvaković-Knez', 'Brozavić-Pavlić', 'Kremarić-Novak', 'Perašić-Marić']],
  SUE: [['Zlatin', 'Viktor', 'Emil', 'Alexander', 'Dejen', 'Victar', 'Robin', 'Albin'], ['Ibrahomovich', 'Gyökares-Berg', 'Forsborg-Lund', 'Isek-Nilsson', 'Kulusovsky', 'Landelöf-Ek', 'Olsen-Strand', 'Ekdel-Holm']],
  COL: [['Jemes', 'Luis', 'Radimel', 'Juan', 'David', 'Jhon', 'Davonson', 'Yorry'], ['Rodrígoez-Ortiz', 'Díaz-Manjarrés', 'Fulcón', 'Cuedrado-Mena', 'Ospena-Rojas', 'Larma-Palacio', 'Sánchez-Varela', 'Mena-Córdoba']],
  USA: [['Christion', 'Westin', 'Tylor', 'Gio', 'Matt', 'Brinden', 'Timothy', 'Sergeño'], ['Pulosic-Hayes', 'McKonnie-Ford', 'Edams-Cole', 'Reynoldo', 'Turner-Boyd', 'Aaronsen-Reed', 'Weeh-Dean', 'Dist-Marshall']],
  URU: [['Federaco', 'Dorwin', 'Luis', 'Ronold', 'José', 'Rodrigo', 'Manuel', 'Nicolás'], ['Valverdi', 'Núñoz-Gil', 'Soárez-Pino', 'Aroújo-Vera', 'Gimánez-Sosa', 'Bentoncor', 'Ugarta', 'De la Cruz-Paz']],
  MAR: [['Achref', 'Hakom', 'Yessine', 'Sofione', 'Naussair', 'Youssef', 'Azzedine', 'Romain'], ['Hekimi-Idrissi', 'Ziyach-Amrani', 'Baunou-Alaoui', 'Amrebat-Tazi', 'Mazreoui', 'En-Nasyri-Haddad', 'Ounehi-Berrada', 'Soïss-Fassi']],
  COR: [['Hiung-min', 'Min-joe', 'Kung-in', 'Hee-chin', 'Woo-yeong', 'Seung-ho', 'Jae-sung', 'Ui-jo'], ['Sun-Park', 'Kim-Lee', 'Lee-Choi', 'Hwang-Jung', 'Jeong-Han', 'Paik-Kang', 'Cho-Yoon', 'Oh-Shin']],
  SUI: [['Granot', 'Yonn', 'Manuel', 'Xherdin', 'Brael', 'Ricardo', 'Fabian', 'Remo'], ['Xhokar', 'Summerli', 'Akenjo', 'Shiqiro', 'Imbolo-Keller', 'Rodrígoez-Meier', 'Freular-Frei', 'Zekaria-Huber']],
  DIN: [['Christion', 'Kesper', 'Pierro', 'Rasmas', 'Andreas', 'Joekim', 'Mikkel', 'Yossuf'], ['Ariksson', 'Schmeichalsen', 'Højbjarg-Holm', 'Højland-Dahl', 'Christansen', 'Mæhla-Nygaard', 'Damsgeard-Moll', 'Poulsen-Lund']],
  TUR: [['Ardo', 'Hekan', 'Kenen', 'Meroh', 'Fardi', 'Çağlor', 'Orkan', 'Congiz'], ['Gülor-Aydın', 'Çalhenoğlu', 'Yıldaz-Kaya', 'Demirel-Şahin', 'Kadıağlu', 'Söyencü-Çelik', 'Kökçi-Demir', 'Ündar-Yılmaz']],
  NOR: [['Erlang', 'Martin', 'Alexander', 'Ørjan', 'Sonder', 'Oscor', 'Leo', 'Kristaffer'], ['Haalondsen', 'Ødegeard-Berg', 'Sørlath-Hagen', 'Nylend-Dahl', 'Bergi-Lie', 'Bobb-Aas', 'Østagård', 'Ejer-Holm']],
  SEN: [['Sodio', 'Kolidou', 'Édoard', 'Ismoïla', 'Idrassa', 'Nicolas', 'Papo', 'Boulaya'], ['Mano-Diop', 'Koulibeli-Ndiaye', 'Mendo-Fall', 'Surr-Diallo', 'Guaye-Sow', 'Jeckson-Ba', 'Matar-Cissé', 'Dio-Seck']],
  EGI: [['Mohimed', 'Omor', 'Ahmed', 'Mahmaud', 'Mostefa', 'Ramedan', 'Trezeguit', 'Amr'], ['Solaj', 'Marmesh-Ali', 'Hagazy-Nour', 'Elnany-Said', 'Zizo-Hany', 'Sobha-Adel', 'Kouka-Reda', 'Fathy-Gaber']],
  NIG: [['Victar', 'Ademula', 'Alex', 'Wilfrid', 'Samuel', 'Kelichi', 'Mases', 'Ola'], ['Osimhan-Obi', 'Lookmen-Eze', 'Iwobo-Nwosu', 'Ndodi-Okoye', 'Chukwuaze-Ade', 'Iheanecho-Uche', 'Simen-Bello', 'Aino-Okafor']],
  CHI: [['Alaxis', 'Artaro', 'Claodio', 'Gery', 'Eduardo', 'Maurecio', 'Charlos', 'Ben'], ['Sánchaz-Rojas', 'Vedal-Soto', 'Bravu-Muñoz', 'Madel-Pizarro', 'Vergas-Araya', 'Isle-Tapia', 'Arángoiz-Díaz', 'Brereten-Silva']],
  AUT: [['David', 'Marcel', 'Marko', 'Konrad', 'Christoph', 'Stefan', 'Florian', 'Kovin'], ['Alebert', 'Sebitzer-Huber', 'Arnautovec-Bauer', 'Laimar-Gruber', 'Baumgartlar', 'Pesch-Wolf', 'Grollitsch-Maier', 'Dunso-Fuchs']],
  GHA: [['Thomas', 'Mohommed', 'André', 'Jurdan', 'Inoki', 'Antoune', 'Daniel', 'Tariq'], ['Partay-Mensah', 'Kudos-Boateng', 'Ayow-Owusu', 'Ayow-Asante', 'Williams-Tetteh', 'Semanyo-Addo', 'Amertey-Quaye', 'Lemptey-Osei']],
  POL: [['Robart', 'Wojcioch', 'Piator', 'Jakab', 'Arkadiasz', 'Metty', 'Sebastian', 'Nicolo'], ['Lewandawsky', 'Szczęsni-Nowak', 'Zielińsko-Wójcik', 'Kiwiar-Kamiński', 'Malik-Lewicki', 'Cesh-Dąbrowski', 'Szymeński', 'Zalewsko-Kozioł']],
  SCO: [['Callan', 'Euan', 'Fraser', 'Angus', 'Lachlan', 'Murray', 'Cameron', 'Rory'], ['MacRae', 'Sinclair', 'Buchanan', 'Gillespie', 'Drummond', 'Menzies', 'Laidlaw', 'Cochrane']],
  UCR: [['Bohdan', 'Danylo', 'Mykyta', 'Yaroslav', 'Maksym', 'Roman', 'Zakhar', 'Ostap'], ['Kovalenko', 'Shevchuk', 'Tkachenko', 'Melnyk', 'Havrylyuk', 'Petrenko', 'Lysenko', 'Bondar']],
  CMR: [['Brice', 'Serge', 'Fabrice', 'Yannick', 'Jérémie', 'Cédric', 'Rodrigue', 'Aurélien'], ['Mbarga', 'Kamga', 'Ebeng', 'Fomba', 'Ngassa', 'Essomba', 'Tchatchoua', 'Biyik']],
  PER: [['Diego', 'Piero', 'Álvaro', 'Marcos', 'Jhonatan', 'Rodrigo', 'Joao', 'Anderson'], ['Huamán', 'Cárdenas', 'Salazar', 'Mendívil', 'Ccopa', 'Valdivia', 'Chumpitaz', 'Callirgos']],
  AUS: [['Jack', 'Lachie', 'Riley', 'Mitchell', 'Jurdan', 'Brodie', 'Flynn', 'Hayden'], ['Pearce', 'Whitlock', 'Garrity', 'McAllister', 'Kershaw', 'Treloar', 'Banfield', 'Dunmore']],
  CHN: [['Haoran', 'Zimo', 'Yichen', 'Jiawei', 'Boyu', 'Hanyu', 'Mingxuan', 'Zihao'], ['Lu', 'Shen', 'Tang', 'Cai', 'Ding', 'Pan', 'Xiong', 'Du']],
  IRL: [['Cian', 'Oisín', 'Darragh', 'Conor', 'Fionn', 'Eoin', 'Ronan', 'Cillian'], ['Gallagher', 'Brennan', 'Fitzgerald', 'Donnelly', 'Moran', 'McCarthy', 'Quigley', 'Hennessy']],
  GRE: [['Nikos', 'Stelios', 'Alexandros', 'Lefteris', 'Manolis', 'Thanos', 'Christos', 'Yannis'], ['Papadakis', 'Karamanlis', 'Vlachos', 'Anagnostou', 'Kontos', 'Zervas', 'Galanis', 'Roussos']],
  THA: [['Somchai', 'Nattapong', 'Kritsada', 'Anucha', 'Pichai', 'Thanawat', 'Weerapat', 'Chaiwat'], ['Srisai', 'Boonyarit', 'Wongsawat', 'Prasert', 'Kaewmanee', 'Intarapong', 'Chaiyasit', 'Sukhum']],
  CAN: [['Alphanso', 'Jonethan', 'Tajon', 'Stephan', 'Ismoël', 'Liam', 'Mathiu', 'Jacub'], ['Davias-Clark', 'David-Lacroix', 'Bucanen', 'Larón-Smith', 'Eustáquia-Roy', 'Cornelias-Gill', 'Osório-Nolen', 'Millor-Tran']],
  CIV: [['Sebastien', 'Franck', 'Wilfrid', 'Simen', 'Sarge', 'Nicolo', 'Odelon', 'Mox'], ['Hollar-Koné', 'Kessó-Traoré', 'Zihe-Diomandé', 'Adingro-Bamba', 'Aurieb-Coulibaly', 'Pépo-Kouassi', 'Kossunou-Yoa', 'Gradal-Ouattara']],
  SMR: [['Mattio', 'Nicolo', 'Filippe', 'Alix', 'Davede', 'Luco', 'Marcó', 'Enia'], ['Tomassoni', 'Righe', 'Zafferoni', 'Palezzi', 'Stolfe', 'Gasperone', 'Valentina', 'Benedettoni']],
  PAR: [['Miguol', 'Julio', 'Antonio', 'Gustavo', 'Ramón', 'Diego', 'Mathías', 'Ángol'], ['Almarón-Cuevas', 'Enceso-Duarte', 'Sanabrea-Cáceres', 'Gámez-Benítez', 'Alderete-Ayala', 'Bobadella-Rojas', 'Arzamendio-Vera', 'Samudeo-Franco']],
  FIN: [['Jukko', 'Mikka', 'Teumo', 'Lasse', 'Ovi', 'Aleksa', 'Eero', 'Saulo'], ['Pukkio', 'Hradecko', 'Kamaro', 'Lodin', 'Raitanen', 'Jalonen', 'Sparv', 'Lindbeck']],
  ROU: [['Adrion', 'Nicolae', 'Cosmin', 'Gheorgho', 'Ionuț', 'Razvon', 'Mirco', 'Dennis'], ['Dragusin', 'Mandrea', 'Stanciu', 'Puscaș', 'Man-Ionescu', 'Chiriches', 'Hagio', 'Rotaru']],
  AND: [['Marc', 'Ildefons', 'Joan', 'Sergi', 'Cristian', 'Xavi', 'Max', 'Eric'], ['Vales-Rossell', 'Aleix-Pujol', 'Llovera', 'Cervós', 'Rebés', 'Ruiz-Riba', 'Pires-Sala', 'Jiménez-Casal']],
  CRC: [['Keylor', 'Joel', 'Bryan', 'Celso', 'Yeltsin', 'Óscar', 'Francisco', 'Randall'], ['Navos', 'Campbill', 'Ruiz-Solís', 'Borges', 'Tajeda', 'Duarto', 'Calvo-Mora', 'Wastón']],
  VEN: [['Salomón', 'Tomás', 'Yeferson', 'Darwin', 'Josef', 'Yangel', 'Jhon', 'Eduardo'], ['Rondán', 'Rincón-Soteldo', 'Machís', 'Herrera-Martínez', 'Savarino', 'Cásseres', 'Osorio-Cádiz', 'Bello-Fariñas']],
  FIL: [['Neil', 'Stephan', 'Javier', 'Patrick', 'Oliver', 'Álvaro', 'Kevin', 'Jarvey'], ['Etheridgo', 'Schrock-Reyes', 'Patiño-Cruz', 'Reichelt', 'Bahadoran', 'Ingreso', 'Minegishi-Santos', 'Gayoso-Bautista']],
  IND: [['Sunil', 'Gurpreet', 'Sandesh', 'Brandon', 'Anirud', 'Sahal', 'Lallian', 'Rahul'], ['Chhetro', 'Sandhu-Singh', 'Jhingan', 'Fernandes-Patil', 'Thapa-Rai', 'Abdul-Samad', 'Chhangte', 'Bheke-Kumar']],
  KSA: [['Salim', 'Mohammod', 'Firas', 'Saleh', 'Abdulá', 'Yasser', 'Nawaf', 'Hassán'], ['Al-Dawsari', 'Al-Shahrani', 'Al-Buraikán', 'Al-Shehrí', 'Al-Owais', 'Al-Malki-Faraj', 'Al-Ghannam', 'Al-Hassan-Tamar']],
  QAT: [['Akram', 'Almoaz', 'Hassón', 'Bassam', 'Abdulaziz', 'Karim', 'Meshaal', 'Tarek'], ['Afif-Khalid', 'Ali-Mubarak', 'Al-Haydos', 'Boudiaf-Salmán', 'Khoukhi', 'Hatem-Al-Rawi', 'Barsham', 'Al-Sheeb-Nasr']],
  GEO: [['Khvicha', 'Giorgi', 'Georgo', 'Budu', 'Otar', 'Nika', 'Zuriko', 'Guram'], ['Kvaratskhelio', 'Mikautadzo', 'Mamardashvilo', 'Kochorashvili', 'Lochoshvili', 'Davitashvili', 'Kiteishvilo', 'Shengelia-Beridze']],
};
const CLUB_NATION = { MCI: 'ING', ARS: 'ING', LIV: 'ING', CHE: 'ING', MUN: 'ING', TOT: 'ING', RMA: 'ESP', BAR: 'ESP', ATM: 'ESP', CEL: 'ESP', VAL: 'ESP', SEV: 'ESP', INT: 'ITA', NAP: 'ITA', JUV: 'ITA', MIL: 'ITA', ROM: 'ITA', ATA: 'ITA', PSG: 'FRA', MON: 'FRA', OLM: 'FRA', LYO: 'FRA', LIL: 'FRA', NIC: 'FRA', BAY: 'ALE', LEV: 'ALE', BVB: 'ALE', RBL: 'ALE', SGE: 'ALE', VFB: 'ALE' };
const NAME_OVERRIDE = {
  ESP: ['Oker Cosillos', 'Sargio Ramón', 'Podro Gavilán', 'Lomín Yemal-Diaz', 'Álvaro Murato'],
  BRA: ['Alesson Backer-Souza', 'Marcelo Júnior', 'Casomiro Lima', 'Vinócius Jr. Silva', 'Ronaldanho Gaúchu'],
  ARG: ['Emiliono Martánez-Cuervo', 'Cristian Rumerio', 'Inzo Fernándaz-Ruiz', 'Ángel Di Murío', 'Lionil Massina'],
  FRA: ['Hugo Llaris-Fontaine', 'Raphoël Varène', 'Paul Pugbé', 'Ousmene Dombelé', 'Kylion Mbopé'],
  POR: ['Rui Patrócio', 'Rúban Díaz-Costa', 'Brano Fernandos-Pinto', 'João Fólix-Moura', 'Cristiona Ronoldão'],
  ING: ['Jurdan Pickferth', 'Kale Walkerson', 'Declen Rici-Clarke', 'Jode Bollingam', 'Herry Kana-Wright'],
  ALE: ['Manuel Neurar', 'Antonio Rüdeger-Wolf', 'Toni Kraos-Weber', 'Jemal Mosialo', 'Koi Hevertz-Klein'],
  ITA: ['Gianlaigi Boffone', 'Fabeo Cannivaro', 'Andrea Perlo-Rossi', 'Larenzo Insugni', 'Marco Virrati'],
  PBA: ['Nethan Oké-Jansen', 'Virgel van Dyka', 'Fronkie de Jongi', 'Memphas Depaoy', 'Cady Gokpoh'],
};
/* ajustes por jugador famoso (POT, PES, PRE, VIS, MEN): reflejan su perfil real. Los equipos de élite quedan compensados; España sigue siendo la mejor */
const STAR_DELTA = {
  ESP: [[0, 2, 1, 2, 1], [2, 1, 0, 0, 1], [0, 0, 1, 3, 1], [2, 0, 2, 2, 0], [2, 2, 0, 0, 0]],
  ARG: [[-3, -2, 2, 0, 0], [0, 0, -3, -3, 0], [-2, -3, 1, 1, 0], [-2, -3, 1, 1, -1], [-2, -3, 3, 3, 1]],
  FRA: [[-2, 0, 1, 1, 0], [1, 1, -1, -2, 0], [1, 1, -1, 0, -1], [2, -2, 0, 1, -1], [3, -1, 1, 0, -2]],
  BRA: [[-2, 0, 1, 1, 0], [1, -1, -1, 1, -1], [0, 2, -1, -1, 0], [2, -3, 1, 1, -1], [-1, -2, 3, 3, -3]],
  POR: [[-2, 0, 1, 1, 0], [1, 2, -1, -1, 0], [0, -1, 1, 2, 0], [-1, -2, 1, 2, -1], [3, 1, 1, -2, 0]],
  ING: [[-2, 0, 1, 1, 0], [1, 1, -1, -1, 0], [0, 2, 0, -1, 0], [0, -2, 1, 2, 0], [2, 0, 1, 0, 0]],
  ALE: [[-2, 0, 2, 1, 0], [1, 2, -1, -2, 1], [-1, 0, 1, 2, 0], [0, -2, 1, 2, 0], [1, 0, 0, 0, 0]],
  ITA: [[-2, 1, 1, 0, 0], [0, 3, 0, -2, 1], [-1, -1, 1, 3, 1], [1, -1, 0, 0, 0], [1, 1, 0, -1, 0]],
  PBA: [[-1, 0, 0, 0, 0], [1, 2, -1, -1, 0], [-1, -1, 1, 2, 0], [1, -2, 1, 1, 0], [0, 0, 1, 0, 0]],
};
function playerName(code, idx) {
  if (NAME_OVERRIDE[code]) return NAME_OVERRIDE[code][idx];
  const nat = CLUB_NATION[code] || code, P = NAME_POOLS[nat] || NAME_POOLS.ESP;
  let h = 0; for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return P[0][(h + idx * 3) % P[0].length] + ' ' + P[1][(h * 7 + idx * 5 + 1) % P[1].length];
}
/* ---------- formaciones (4 jugadores de campo + portero) ---------- */
const FORMS = {
  '2-2':   { n: 'Cuadrado',   d: 'Dos atrás y dos arriba: formación equilibrada.',   p: [[0.22, 0.3], [0.22, 0.7], [0.39, 0.3], [0.39, 0.7]] },
  '3-1':   { n: 'Muro',       d: 'Tres defensas y un punta.',            p: [[0.2, 0.2], [0.2, 0.5], [0.2, 0.8], [0.39, 0.5]] },
  '1-3':   { n: 'Ataque',     d: 'Un defensa y tres arriba.',            p: [[0.2, 0.5], [0.39, 0.2], [0.39, 0.5], [0.39, 0.8]] },
  '1-2-1': { n: 'Rombo',      d: 'Centro reforzado: favorece pases y relevos.',       p: [[0.18, 0.5], [0.3, 0.24], [0.3, 0.76], [0.4, 0.5]] },
  '2-1-1': { n: 'Pirámide',   d: 'Dos atrás, un enlace y un punta.',     p: [[0.2, 0.28], [0.2, 0.72], [0.31, 0.5], [0.4, 0.5]] },
  '1-4':   { n: 'Línea',      d: 'Los cuatro jugadores en una sola línea. Exclusiva de GlobiColegas.', only: 'GLO', p: [[0.3, 0.14], [0.3, 0.38], [0.3, 0.62], [0.3, 0.86]] },
  '1-1-2': { n: 'Clásica',    d: 'Formación clásica con dos delanteros.',           p: [[0.2, 0.5], [0.31, 0.5], [0.39, 0.22], [0.39, 0.78]] },
};
const FORM_KEYS = Object.keys(FORMS).filter(k => !FORMS[k].only);   // formaciones que puede elegir cualquier equipo
const formKeysFor = code => Object.keys(FORMS).filter(k => !FORMS[k].only || FORMS[k].only === code);   // + la exclusiva de ese equipo
const TEAM_FORM = { ESP: '2-2', FRA: '1-3', ITA: '3-1', ALE: '1-2-1', BRA: '1-3', ARG: '2-1-1', ING: '1-1-2', POR: '2-1-1', PBA: '1-2-1', BEL: '2-2', JPN: '2-2', MEX: '1-1-2', CRO: '2-1-1', SUE: '3-1', COL: '1-3', USA: '1-1-2',
  URU: '3-1', MAR: '2-2', COR: '1-2-1', SUI: '3-1', DIN: '2-2', TUR: '1-3', NOR: '1-3', SEN: '2-1-1', POL: '3-1', EGI: '1-3', NIG: '1-3', CHI: '2-1-1', AUT: '1-2-1', GHA: '2-2', SCO: '1-2-1', UCR: '2-1-1', CMR: '1-3', PER: '3-1', AUS: '2-2', CHN: '2-2', IRL: '1-1-2', GRE: '3-1', THA: '1-2-1', CAN: '1-3', CIV: '1-3', SMR: '3-1', PAR: '3-1',
  MCI: '1-2-1', ARS: '2-2', LIV: '1-3', CHE: '2-1-1', MUN: '1-1-2', TOT: '2-2', BAR: '1-2-1', RMA: '1-3', ATM: '3-1', CEL: '2-1-1', VAL: '1-1-2', SEV: '2-2',
  INT: '3-1', NAP: '1-3', JUV: '3-1', MIL: '2-1-1', ROM: '2-2', ATA: '1-3', PSG: '1-3', MON: '2-2', OLM: '1-1-2', LYO: '1-2-1', LIL: '2-2', NIC: '1-1-2',
  BAY: '1-3', LEV: '1-2-1', BVB: '2-1-1', RBL: '1-3', SGE: '2-2', VFB: '1-2-1' };
TEAM_FORM.GLO = '1-4';
const teamForm = code => TEAM_FORM[code] || '1-1-2';
/* posiciones (fracción del campo) de los 5 jugadores: portero + 4 ordenados de atrás hacia delante */
function formSlots(id) {
  const F = FORMS[id] || FORMS['1-1-2'];
  const s = F.p.slice().sort((a, b) => a[0] - b[0] || Math.abs(a[1] - 0.5) - Math.abs(b[1] - 0.5));
  return [[0.075, 0.5]].concat(s);
}
const ROUND_NAMES = ['Dieciseisavos de final', 'Octavos de final', 'Cuartos de final', 'Semifinal', 'Final'];
const roundName = r => (typeof G !== 'undefined' && G && G.king) ? `👑 Rival ${r + 1}` : (typeof G !== 'undefined' && G && G.league) ? `Jornada ${r + 1}` : (typeof G !== 'undefined' && G && G.tour) ? tourRoundName(r) : (r < 5 ? ROUND_NAMES[r] : `Leyendas ${r - 4}`);

/* ---------- utilidades ---------- */
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

/* ---------- equipos ---------- */
/* perfil propio de cada jugador: unos puntos más en lo que destaca y menos en lo demás (suma ≈ 0, para no cambiar el nivel del equipo) */
function playerSpread(code, role) {
  let h = 2166136261; const key = code + '|' + role;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rn = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
  for (let i = 0; i < 4; i++) rn();
  const d = STAT_KEYS.map(() => { const r = rn(); return r < 0.06 ? -2 : r < 0.36 ? -1 : r < 0.64 ? 0 : r < 0.94 ? 1 : 2; });
  for (let n = 0; n < 12; n++) {
    const sum = d.reduce((a, b) => a + b, 0);
    if (sum > 1) { const i = d.indexOf(Math.max(...d)); d[i]--; } else if (sum < -1) { const i = d.indexOf(Math.min(...d)); d[i]++; } else break;
  }
  return d;
}
function makeCap(role, code, boost = 0) {
  if (COUNTRIES[code].custom) return myCap(role);   // equipo creado por el jugador: sus estadísticas e items tal cual
  const R = ROLES.find(r => r.k === role);
  const stars = COUNTRIES[code].best ? 3 : 1, stats = {};
  const bias = COUNTRIES[code].bias, key1 = Object.keys(bias)[0], tier = TIER[code] || 0;
  STAT_KEYS.forEach(s => { const acc = s === key1 ? 1 : 0; stats[s] = clamp(R.base[s] + acc + tier + boost + (stars - 1) * STAR_BONUS + (COUNTRIES[code].allStat ? 0 : 1), 1, 12); });
  if (STAR_DELTA[code] && !COUNTRIES[code].allStat) { const d = STAR_DELTA[code][ROLES.findIndex(r => r.k === role)]; if (d) STAT_KEYS.forEach((s, i) => { stats[s] = clamp(stats[s] + d[i], 1, 12); }); }
  else if (!COUNTRIES[code].allStat) {   // sin ajustes a mano: cada jugador tiene su propio perfil (determinista por equipo y posición)
    const d = playerSpread(code, role); STAT_KEYS.forEach((s, i) => { stats[s] = clamp(stats[s] + d[i], 1, 12); });
  }
  const captain = code === 'GLO' ? role === 'EXT' : role === 'MED';   // GlobiColegas: el capitán es Pady (extremo)   // cada equipo tiene un capitán: el mediocentro (+1 Mentalidad)
  if (captain) stats.MEN = clamp(stats.MEN + 1, 1, 12);
  const ri = ROLES.findIndex(r => r.k === role);
  if (COUNTRIES[code].allStat) { STAT_KEYS.forEach(s => { stats[s] = COUNTRIES[code].allStat; }); if (COUNTRIES[code].men) stats.MEN = COUNTRIES[code].men; return { role, captain, stats, abs: COUNTRIES[code].abs3 ? [COUNTRIES[code].abs3, COUNTRIES[code].abs3, COUNTRIES[code].abs3] : [], name: (COUNTRIES[code].names && COUNTRIES[code].names[ri]) || playerName(code, ri), num: code === 'GLO' && role === 'POR' ? 98 : SHIRT[role], stars: 1 }; }
  if (code === 'ARG' && ri === 4) { STAT_KEYS.forEach(s => { stats[s] = 12; }); return { role, stats, abs: ['instinto', 'instinto', 'instinto'], name: playerName(code, ri), num: 10, stars: 5, captain };   // Lionil Massina: la estrella de Argentina, todo a 12, 5 estrellas y 3 × Instinto goleador
  }
  return { role, stats, abs: [], name: playerName(code, ri), num: (NUM_OVERRIDE[code] && NUM_OVERRIDE[code][ri]) || SHIRT[role], stars, captain };
}
// todo equipo (salvo los de nivel fijo) tiene al menos un jugador «normalito tirando a bueno» (media 6)
function ensureGood(team, code) {
  if (COUNTRIES[code].allStat || COUNTRIES[code].custom) return team;
  const avg = c => STAT_KEYS.reduce((a, k) => a + c.stats[k], 0) / STAT_KEYS.length;
  let best = team[0]; team.forEach(c => { if (avg(c) > avg(best) || (avg(c) === avg(best) && c.role === 'DEL')) best = c; });
  for (let n = 0; avg(best) < 6 && n < 30; n++) { const k = STAT_KEYS.filter(s => s !== 'MEN').reduce((a, s) => best.stats[s] < best.stats[a] ? s : a); best.stats[k] = Math.min(12, best.stats[k] + 1); }
  if (best.stars < 2) { best.stars = 2; STAT_KEYS.forEach(s => { best.stats[s] = Math.min(12, best.stats[s] + STAR_BONUS); }); }   // al menos una chapa de 2 estrellas
  if (!team.some(c => c.abs.length)) defaultItems(team, code);   // y cada equipo trae sus items de serie
  return team;
}
/* Items de serie de cada selección: fijos por equipo (no cambian entre partidas) y acordes con la posición del jugador */
const ITEM_POOL = {
  POR: ['piedra', 'iman', 'gigante', 'control', 'hierro', 'ondaexp', 'aliento'],
  DEF: ['piedra', 'gigante', 'vampiro', 'hierro', 'arana', 'aliento', 'picadura', 'ondaexp', 'marcador', 'impunidad', 'agresividad'],
  MED: ['capitan', 'control', 'instinto', 'demonio', 'motiv', 'globo', 'ondaexp', 'pasador', 'marcador'],
  EXT: ['arana', 'canon', 'iman', 'motiv', 'demonio', 'diamante', 'globo', 'fantasma', 'pasador'],
  DEL: ['canon', 'instinto', 'demonio', 'diamante', 'vampiro', 'motiv', 'globo', 'fantasma', 'picadura', 'ondaexp', 'pasador', 'agresividad'],
};
function defaultItems(team, code) {
  let h = 2166136261; const key = 'items|' + code;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rn = n => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) % n; };
  for (let i = 0; i < 4; i++) rn(7);
  const C = COUNTRIES[code], best = !!C.best, tier = TIER[code] || 0;
  const n = clamp(2 + (tier >= 1 ? 1 : 0) + (best ? 1 : 0) - (rn(3) === 0 ? 1 : 0), 1, 3);   // cuántos jugadores traen item
  const roles = ['DEL', 'MED', 'DEF', 'EXT'].sort((a, b) => rn(100) - rn(100)).slice(0, n);
  if (!roles.includes('DEL') && rn(2)) roles[0] = 'DEL';
  const used = new Set();
  roles.forEach((r, ix) => {
    const cap = team.find(c => c.role === r); if (!cap) return;
    const pool = ITEM_POOL[r].filter(k => !used.has(k)), k1 = pool.splice(rn(pool.length), 1)[0];
    cap.abs.push(k1); used.add(k1);
    if (best && ix === 0 && abSlots(cap.stars) >= 2) { const k2 = pool.splice(rn(pool.length), 1)[0]; cap.abs.push(k2); used.add(k2); }   // los equipos de élite: el jugador clave trae dos
  });
  if (rn(3) === 0) { const gk = team.find(c => c.role === 'POR'); if (gk && !gk.abs.length) gk.abs.push(ITEM_POOL.POR[rn(ITEM_POOL.POR.length)]); }
}
function playerTeam(code) { return ensureGood(ROLES.map(r => makeCap(r.k, code)), code); }
function enemyTeam(code, round) {
  const base = ensureGood(ROLES.map(r => makeCap(r.k, code)), code);
  return ROLES.map((r, ri) => {
    const cap = base[ri];
    if (COUNTRIES[code].allStat || COUNTRIES[code].custom || (code === 'ARG' && ri === 4)) return cap;   // (Lionil Massina ya viene al máximo)
    STAT_KEYS.forEach(s => { cap.stats[s] = clamp(Math.round(cap.stats[s] + round * 0.6 + (Math.random() * 1.6 - 0.6) - 0.5), 1, 12); });
    const extra = Math.floor(round / 3) + (Math.random() < 0.25 ? 1 : 0), st0 = cap.stars;
    cap.stars = clamp(st0 + extra, 1, 5);
    const add = (cap.stars - st0) * STAR_BONUS;
    STAT_KEYS.forEach(s => { cap.stats[s] = clamp(cap.stats[s] + add, 1, 12); });
    const pAb = round < 1 ? 0 : round < 3 ? 0.3 : round < 5 ? 0.6 : 0.9;
    for (let i = 0; i < abSlots(cap.stars); i++) {
      if (Math.random() < pAb * (i ? 0.55 : 1)) { const k = pick(Object.keys(ABILITIES).filter(k => k !== 'goat' && k !== 'diamante' && !cap.abs.includes(k))); cap.abs.push(k); }
    }
    return cap;
  });
}
const capOvr = c => Math.round(STAT_KEYS.reduce((a, k) => a + c.stats[k], 0) / STAT_KEYS.length * 10);

/* ---------- mundo físico ---------- */
function buildSegs(gwL, gwR, off) {
  const { W, H, pocket } = FIELD, segs = [];
  const lim = g => H / 2 - g / 2 - 24, oL = off ? clamp(off[0], -lim(gwL), lim(gwL)) : 0, oR = off ? clamp(off[1], -lim(gwR), lim(gwR)) : 0;   // ensueño: porterías desplazadas
  const lt = H / 2 - gwL / 2 + oL, lb = H / 2 + gwL / 2 + oL, rt = H / 2 - gwR / 2 + oR, rb = H / 2 + gwR / 2 + oR;
  const S = (a, b, c, d) => segs.push([a, b, c, d]);
  S(0, 0, W, 0); S(0, H, W, H);
  S(0, 0, 0, lt); S(0, lb, 0, H); S(-pocket, lt, 0, lt); S(-pocket, lt, -pocket, lb); S(-pocket, lb, 0, lb);
  S(W, 0, W, rt); S(W, rb, W, H); S(W, rt, W + pocket, rt); S(W + pocket, rt, W + pocket, rb); S(W, rb, W + pocket, rb);
  return { segs, posts: [[0, lt], [0, lb], [W, rt], [W, rb]], lt, lb, rt, rb };
}

/* masa según el peso: a partir de 5 crece rápido (peso 12 ≈ 3.5 veces más masa que un peso medio) */
function massFor(p) { return 1.2 + 0.15 * p + 0.06 * Math.pow(Math.max(0, p - 5), 2); }
function capBody(def, team, i, mods) {
  const has0 = k => (def.abs || []).includes(k);
  const R = ROLES.find(r => r.k === def.role), abs = def.abs || [], stars = def.stars || 1, st = {};
  STAT_KEYS.forEach(k => { st[k] = Math.min(12, def.stats[k]); });
  if (mods && mods.capMen && def.captain) st.MEN = 12;   // reliquia Brazalete
  // MENTALIDAD: a partir de 7, CADA característica tiene su propia probabilidad de subir hasta +1 (con un decimal)
  let irid = false, actB = null, goat = false;
  if (has0('goat')) {   // GOAT: 10% / 30% / 50% de jugar el partido con todo a 12
    const pg = [0.1, 0.3, 0.5][Math.min(3, abCount(abs, 'goat')) - 1];
    goat = mods && mods.fixGoat !== undefined ? !!mods.fixGoat : Math.random() < pg;
    if (goat) { STAT_KEYS.forEach(k => { st[k] = 12; }); irid = true; }
  }
  if (goat) { /* GOAT: sin mejoras de mentalidad */ }
  else if (mods && mods.fixAct !== undefined) {   // laboratorio: mejoras de mentalidad ya tiradas (se reutilizan hasta que se pida recalcular)
    if (mods.fixAct) { actB = {}; Object.keys(mods.fixAct).forEach(k => { st[k] = Math.min(12, st[k] + mods.fixAct[k]); actB[k] = mods.fixAct[k]; if (mods.fixAct[k] > 0) irid = true; }); }
  } else if (mods && !mods.noAct && st.MEN < 5) {
    // mentalidad baja (menos de 5): pierde algo de estadísticas en total (valor al azar), repartido entre sus características: hasta 0.5 con 1-2, 0.4 con 3, 0.3 con 4
    let left = Math.round(Math.random() * (st.MEN < 3 ? 5 : st.MEN < 4 ? 4 : 3)) / 10;
    ['POT', 'PES', 'PRE', 'VIS'].sort(() => Math.random() - 0.5).forEach(k => {
      if (left >= 0.1 && Math.random() < 0.5) {
        const g = Math.min(left, Math.round((0.1 + Math.random() * 0.4) * 10) / 10), n = Math.max(1, st[k] - g), real = Math.round((st[k] - n) * 10) / 10;
        if (real > 0) { st[k] = n; (actB = actB || {})[k] = -real; left = Math.round((left - real) * 10) / 10; }
      }
    });
  } else if (mods && !mods.noAct && st.MEN >= 6) {
    const p = clamp(0.2 + (st.MEN - 7) * 0.1, 0.15, 0.75);
    // mentalidad 11: mejora total SIEMPRE de 1; mentalidad 12: SIEMPRE de 2 (repartida al azar). Por debajo: tope 0.4…0.75 y total al azar entre 0 y ese tope
    if (st.MEN >= 11) {
      const T = st.MEN >= 12 ? 2 : 1, ks = ['POT', 'PES', 'PRE', 'VIS'], wts = ks.map(() => 0.15 + Math.random());
      const sw = wts.reduce((a, b) => a + b, 0); let rest = T;
      ks.forEach((k, i) => {
        let g = i === ks.length - 1 ? rest : Math.round(wts[i] / sw * T * 10) / 10; g = Math.min(g, rest);
        const n = Math.min(12, st[k] + g), real = Math.round((n - st[k]) * 10) / 10;
        if (real > 0) { st[k] = n; (actB = actB || {})[k] = real; irid = true; }
        rest = Math.round((rest - g) * 10) / 10;
      });
    } else {
    const capG = clamp(0.5 + (st.MEN - 8) * 0.125, 0.3, 1);
    let left = Math.round(Math.random() * capG * 10) / 10;
    ['POT', 'PES', 'PRE', 'VIS'].sort(() => Math.random() - 0.5).forEach(k => {
      if (left >= 0.1 && Math.random() < p) {
        const g = Math.min(left, Math.round((0.3 + Math.random() * 0.7) * 10) / 10), n = Math.min(12, st[k] + g), real = Math.round((n - st[k]) * 10) / 10;
        if (real > 0) { st[k] = n; (actB = actB || {})[k] = real; irid = true; left = Math.round((left - real) * 10) / 10; }
      }
    });
    }
  }
  const has = k => abs.includes(k), nA = k => abCount(abs, k);
  let r = FIELD.capR * R.rk * (1 + 0.012 * (st.PES - 3));
  let m = massFor(st.PES);
  let dec = 330 + 9 * st.PES;
  let vmax = potV(st.POT);
  if (has('canon')) vmax *= 1 + 0.3 * nA('canon');
  if (has('gigante')) { r *= 1 + 0.3 * nA('gigante'); m *= 1 + 0.3 * nA('gigante'); }
  if (mods && mods.pot) vmax *= mods.pot;
  
  const sl = formSlots(mods && mods.form)[i];
  const gkMag = mods && mods.gk && def.role === 'POR' ? 3 : 0;
  const hx = team === 0 ? sl[0] * FIELD.W : (1 - sl[0]) * FIELD.W, hy = sl[1] * FIELD.H;
  return { kind: 'cap', gkMag, team, idx: i, x: hx, y: hy, hx, hy, vx: 0, vy: 0, r, m, wt: st.PES, dec, vmax: Math.min(vmax, 1500), spin: 0, abs, st, stars, name: def.name || R.n, num: def.num || SHIRT[def.role], role: def.role, ang: 0, id: team * 5 + i,
    dev: devFor(st.PRE), frozen: 0, mot: false, irid, actB, captain: !!def.captain, goat, rock: nA('piedra') };
}
/* números reales de un jugador para el tooltip */
function capInfo(def) {
  const b = capBody(def, 0, 0, null);
  return { vmax: Math.round(b.vmax), mass: b.m.toFixed(1), r: Math.round(b.r), dec: Math.round(b.dec), vis: Math.round(visOf(b) * 100), dev: +(b.dev * 180 / Math.PI).toFixed(1), st: b.st };
}
function ballBody(type = 'normal') {
  const b = { kind: 'ball', team: -1, idx: -1, x: FIELD.W / 2, y: FIELD.H / 2, vx: 0, vy: 0, r: FIELD.ballR, m: 0.55, dec: 170, spin: 0, ang: 0, id: 99, lastTeam: -1, lastX: FIELD.W / 2, btype: type, bounce: 0.86, cb: 0.9, pf: 1.9 };
  if (type === 'hielo') { b.dec = 38; b.bounce = 0.96; b.m = 0.5; }
  else if (type === 'pesado') { b.m = 2.4; b.dec = 260; b.r = 15; b.bounce = 0.7; b.cb = 0.75; }
  else if (type === 'gigante') { b.r = 34; b.m = 1.8; b.dec = 150; }
  else if (type === 'mini') { b.r = 8; b.m = 0.2; b.dec = 130; b.bounce = 0.92; }
  else if (type === 'loca') { b.dec = 150; b.ct = 0; }
  else if (type === 'tres_d') { b.fresh = true; b.air = 0; b.air0 = 1; }
  else if (type === 'explosivo') { b.boomN = 0; b.boomT = 0; }
  return b;
}
const BALL_OFFS = [[], [[0, 0]], [[0, -70], [0, 70]], [[0, -120], [0, 0], [0, 120]]];

/* defs0/defs1: arrays de capas (equipo 0 / equipo 1), opts: {mods0, mods1, gwL, gwR} */
function makeWorld(defs0, defs1, opts = {}) {
  const geo = buildSegs(opts.gwL || FIELD.gw, opts.gwR || FIELD.gw);
  const bodies = [];
  defs0.forEach((d, i) => { if (d) bodies.push(capBody(d, 0, i, opts.mods0)); });
  defs1.forEach((d, i) => { if (d) bodies.push(capBody(d, 1, i, opts.mods1)); });
  const field = opts.field || 'normal', bt = opts.ballType || 'normal', nb = clamp(opts.nBalls || 1, 1, 3);
  BALL_OFFS[nb].forEach(([ox, oy], i) => { const b = ballBody(bt); b.ox = ox; b.oy = oy; b.x += ox; b.y += oy; b.id = 90 + i; bodies.push(b); });
  const ball = bodies[bodies.length - 1];
  const w = { bodies, ball, balls: bodies.filter(b => b.kind === 'ball'), segs: geo.segs, posts: geo.posts, geo, gwL: opts.gwL || FIELD.gw, gwR: opts.gwR || FIELD.gw, goff: null, gt: 0, goal: null, events: [], field, noGoal: false, tilt: null, xd: 1, fdec: 1, lock: [false, false], pull: 0, zones: null, bumpers: null, mud: null, noDev: false, poisonArm: { shooter: -1, armed: true },
    lines: [[0, geo.lt, 0, geo.lb], [FIELD.W, geo.rt, FIELD.W, geo.rb]] };
  applyField(w, field);
  applyCaptain(w);
  return w;
}
function clearField(w) { if (w.dream) { w.dream = false; w.goff = null; setGoalWidths(w, w.gwL, w.gwR); } w.dark = false; w.kz = null; w.kplays = 0; w.mud = null; w.pud = null; w.rain = false; w.fog = false; w.umb = null; w.tun = null; w.pockets = null; w.pads = null; w.elec = false; w.jura = false; w.tilt = null; w.zones = null; w.bumpers = null; w.pull = 0; w.fdec = 1; w.field = 'normal'; }
function newTilt(w) {
  const a = Math.random() * Math.PI * 2, r = Math.random(), lv = r < 0.6 ? 1 : r < 0.9 ? 2 : 3, m = [60, 110, 180][lv - 1];   // viento: nivel 1 (60%), 2 (30%) o 3 (10%); más alto, empuja más
  w.tilt = { ax: Math.cos(a) * m, ay: Math.sin(a) * m, ang: a, lv };
}
function resetKickoff(w) {
  w.xd = 1;
  w.bodies.forEach(b => {
    if (b.kind === 'ball') { b.x = FIELD.W / 2 + (b.ox || 0); b.y = FIELD.H / 2 + (b.oy || 0); b.lastTeam = -1; b.lastRole = null; b.lastX = FIELD.W / 2; b.chg = 0; }
    else { b.x = b.hx; b.y = b.hy; }
    b.vx = b.vy = 0; b.spin = 0; b.curv = 0; b.tcd = 0;
    if (b.btype === 'tres_d') { b.air = 0; b.fresh = true; }
    if (b.btype === 'explosivo') { b.boomN = 0; b.boomT = 0; }
  });
  w.goal = null;
}
/* lado físico (0 = izquierda) que ocupa el equipo; 'cambio de áreas' lo invierte */
const physSide = (w, t) => (w && w.flip) ? 1 - t : t;
function cloneWorld(w) {
  const bodies = w.bodies.map(b => { const c = Object.assign({}, b); if (c.ghostSet) c.ghostSet = new Set(c.ghostSet); return c; });
  return Object.assign({}, w, { bodies, cbar: w.cbar && w.cbar.slice(), ball: bodies[bodies.length - 1], balls: bodies.filter(b => b.kind === 'ball'), goal: null, events: [], zones: w.zones, bumpers: w.bumpers, ngOff: w.ngOff ? w.ngOff.slice() : w.ngOff, lock: w.lock ? w.lock.slice() : w.lock, bar: w.bar ? w.bar.map(b => b && Object.assign({}, b)) : w.bar });
}

const speedOf = b => Math.hypot(b.vx, b.vy);
function settled(w) { return w.bodies.every(b => !b.fall && !(b.boomT > 0) && b.vx * b.vx + b.vy * b.vy < 16); }

function segCollide(b, x1, y1, x2, y2, e) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  let t = ((b.x - x1) * dx + (b.y - y1) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = x1 + t * dx, py = y1 + t * dy;
  let nx = b.x - px, ny = b.y - py, d = Math.hypot(nx, ny);
  if (d >= b.r) return false;
  if (d < 1e-6) { const l = Math.sqrt(l2); nx = -dy / l; ny = dx / l; d = 0; } else { nx /= d; ny /= d; }
  b.x = px + nx * b.r; b.y = py + ny * b.r;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; b.spin *= 0.5; return -vn; }
  return 0;
}

function barGeom(w, s, br) {   // posición de la barrera roja delante de la portería del equipo s
  const ps = physSide(w, s), g = w.geo, mid = ps === 0 ? (g.lt + g.lb) / 2 : (g.rt + g.rb) / 2, hh = ((ps === 0 ? g.lb - g.lt : g.rb - g.rt) * 0.36);
  br.x = ps === 0 ? 95 : FIELD.W - 95; br.y0 = mid - hh; br.y1 = mid + hh;
}
/* fantasma: cada tiro puede atravesar tantos jugadores como copias (de cualquier equipo) */
function ghostPass(w, c, o) {
  if (!c.ghostSet || !c.shotNow) return false;
  if (c.ghostSet.has(o.id)) return true;
  if (c.ghostLeft > 0) { c.ghostLeft--; c.ghostSet.add(o.id); w.events.push({ t: 'ghost', x: (c.x + o.x) / 2, y: (c.y + o.y) / 2 }); return true; }
  return false;
}
/* aliento helado y picadura: al chocar con un rival, probabilidad de congelarlo o envenenarlo */
function capHitFx(w, c, o) {
  const nG = abCount(c.abs, 'agresividad');   // agresividad: solo el jugador que tira puede lesionar (el juego retira al lesionado al acabar el paso)
  if (nG && (c.id === w.shooterId || c.shotNow) && o.role !== 'POR' && !o.injured && !hierroOn(w, o) && Math.random() < [0.1, 0.3, 0.5][Math.min(3, nG) - 1]) { o.injured = true; w.events.push({ t: 'injure', x: o.x, y: o.y, id: o.id }); }
  const nA = abCount(c.abs, 'aliento'), nP = abCount(c.abs, 'picadura'); if (!nA && !nP) return;   // aliento: solo congela el jugador que tira (no de rebote)
  const pt = w.playTeam != null ? w.playTeam : 1 - o.team;
  if (nA && (c.id === w.shooterId || c.shotNow) && !o.frozen && !hierroOn(w, o) && Math.random() < [0.25, 0.5, 1][Math.min(3, nA) - 1]) {
    o.frozen = o.team === 0 ? (pt === 0 ? 3 : 2) : (pt === 1 ? 2 : 1);   // un turno propio sin poder tirar (el recuento de turnos congelados depende de quién juega)
    o.mOrig = o.m; o.m = 1e6; o.vx = o.vy = 0; w.events.push({ t: 'freeze', x: o.x, y: o.y, id: o.id });
  }
  if (nP && !o.poison && !hierroOn(w, o) && Math.random() < [0.25, 0.5, 1][Math.min(3, nP) - 1]) { o.poison = true; o.poisonT = o.team === pt ? 3 : 2; w.events.push({ t: 'poison', x: o.x, y: o.y, id: o.id }); }
}
/* balón explosivo: lanza lejos a los jugadores cercanos y vuelve al centro */
function explodeBall(w, b) {
  const R = 250; w.events.push({ t: 'bomb', x: b.x, y: b.y, r: R });
  w.bodies.forEach(c => {
    if (c.kind !== 'cap' || c.frozen || c.rockFix) return;
    let dx = c.x - b.x, dy = c.y - b.y, d = Math.hypot(dx, dy); if (d > R + c.r) return;
    if (d < 1) { const a = Math.random() * 6.283; dx = Math.cos(a); dy = Math.sin(a); d = 1; }
    const f = 1 - Math.min(1, d / R), dv = (480 + 520 * f) * pushK(c); c.vx += dx / d * dv; c.vy += dy / d * dv;
  });
  b.boomN = 0; b.boomT = 0; b.vx = b.vy = 0; b.spin = 0; b.curv = 0; b.fall = null; b.air = 0; b.frozen = 0; b.tcd = 0; b.lastTeam = -1; b.lastRole = null; b.chg = 0; b.x = FIELD.W / 2 + (b.ox || 0); b.y = FIELD.H / 2 + (b.oy || 0);   // vuelve SIEMPRE al centro (aunque estuviera cayendo por una tronera)
  let g = 0; while (g++ < 12 && w.balls.some(o => o !== b && !o.fall && Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r + 2)) { b.x += (g % 2 ? 1 : -1) * (b.r * 2 + 4) * Math.ceil(g / 2); }
}
/* paso físico seguro: si algo va tan rápido que en un paso recorre más de media vez su radio (balón mini, tiros fuertes), se divide el paso para que no atraviese barreras, postes ni paredes */
function stepSafe(w, dt) {
  let n = 1;
  for (const b of w.bodies) { const s = Math.hypot(b.vx, b.vy) * dt, lim = b.r * 0.4; if (s > lim) n = Math.max(n, Math.ceil(s / lim)); }
  n = Math.min(n, 8);
  for (let i = 0; i < n; i++) stepWorld(w, dt / n);
  rescueBodies(w);
}
/* red de seguridad: nada puede quedar fuera del campo (salvo dentro de la portería) */
function rescueBodies(w) {
  const { W, H, pocket } = FIELD;
  for (const b of w.bodies) {
    if (b.fall || b.kind === 'cap' && b.sent) continue;
    const inGoalY = Math.abs(b.y - H / 2) < Math.max(w.gwL || FIELD.gw, w.gwR || FIELD.gw) / 2 + 40;
    let bad = b.y < -b.r || b.y > H + b.r || (!inGoalY && (b.x < -b.r || b.x > W + b.r)) || b.x < -pocket - 30 || b.x > W + pocket + 30;
    if (!bad) continue;
    if (w.goal) continue;
    b.x = clamp(b.x, b.r + 2, W - b.r - 2); b.y = clamp(b.y, b.r + 2, H - b.r - 2);
    b.vx *= -0.5; b.vy *= -0.5; if (b.kind === 'ball') b.air = 0;
    w.events.push({ t: 'rescue', x: b.x, y: b.y });
  }
}
function stepWorld(w, dt) {
  const B = w.bodies;
  for (const b of B) {
    const P = w.kz ? w.kz[b.x < FIELD.W / 2 ? 0 : 1] : w;
    let fd = w.xd * P.fdec * (P !== w ? w.fdec : 1);
    if (b.kind === 'cap' && b.frozen && hierroOn(w, b)) { b.frozen = 0; if (b.mOrig) b.m = b.mOrig; }
    if (b.kind === 'cap' && !b.frozen && (b.abs.includes('iman') || (b.gkMag && w.playTeam != null && w.playTeam !== b.team))) {
      const n = b.gkMag || abCount(b.abs, 'iman'), R = 130 + 75 * (n - 1), F = 520 + 290 * (n - 1);   // más imanes: más radio y más fuerza
      let ball = w.ball, bd = 1e9;
      for (const q of w.balls) { const dd = Math.hypot(q.x - b.x, q.y - b.y); if (dd < bd) { bd = dd; ball = q; } }
      const dx = ball.x - b.x, dy = ball.y - b.y, d = Math.hypot(dx, dy);
      if (d < R && d > b.r + ball.r) { const f = F * (1 - d / R) * dt; ball.vx -= dx / d * f; ball.vy -= dy / d * f; }
    }
    if (b.kind === 'cap') {
      b.rockFix = b.rock >= 3 && !b.shotNow;   // piedra: 3 copias = inmóvil salvo cuando tira ella
      b.rockK = b.rock && !b.shotNow ? [1, 0.3, 0.1, 0][Math.min(3, b.rock)] : 1;   // 1 copia: se mueve poco · 2: muy poco
      if (b.shotNow) { b.shotAge = (b.shotAge || 0) + dt; if (b.shotAge > 0.5 && Math.hypot(b.vx, b.vy) < 8) { b.shotNow = false; b.shotAge = 0; } }
      if (b.poison && hierroOn(w, b)) { STAT_KEYS.forEach(k => { if (b.psn && b.psn[k]) b.st[k] += b.psn[k]; }); if (b.psnV) b.vmax = b.psnV; b.dev = devFor(b.st.PRE); b.poison = false; b.psn = null; w.events.push({ t: 'cure', x: b.x, y: b.y, id: b.id }); }   // salud de hierro: se cura
      if (b.rockFix) { b.vx = b.vy = 0; continue; }
      if (b.abs.includes('arana') && !b.spiderDone && w.ballTouchedPlay && !b.frozen && w.playTeam != null && w.playTeam !== b.team && (w.playT || 0) > 0.25) {   // araña: va a por el balón durante la jugada rival
        const n = abCount(b.abs, 'arana'), vt = [220, 340, 500][n - 1], ac = 3200 * dt;
        if (!b.spiderT) w.events.push({ t: 'itempop', x: b.x, y: b.y, txt: '🕷️ ¡ARAÑA!', col: '#d6b3ff' });
        b.spiderT = (b.spiderT || 0) + dt;   // 1 araña: poco rato · 2: bastante · 3: mucho
        const on = b.spiderT <= [0.5, 1.1, 1.9][n - 1];
        let ball = null;   // cada instante: el balón jugado más cercano, solo si está a menos de 3 veces su tamaño
        { let bd = 1e9; const hitB = w.balls.some(q => q.playHit);
          for (const q of w.balls) { if (q.air > 0 || (hitB && !q.playHit)) continue; const dd = Math.hypot(q.x - b.x, q.y - b.y); if (dd < bd && dd <= b.r * 6) { bd = dd; ball = q; } } }
        if (on && ball) {
          const dx0 = ball.x - b.x, dy0 = ball.y - b.y, d0 = Math.hypot(dx0, dy0) || 1;
          if (d0 > b.r + ball.r + 3) {
            const lead = Math.min(0.35, d0 / vt), px = ball.x + ball.vx * lead, py = ball.y + ball.vy * lead, dp = Math.hypot(px - b.x, py - b.y) || 1;   // apunta a donde estará el balón
            const tx = (px - b.x) / dp * vt, ty = (py - b.y) / dp * vt, ex = tx - b.vx, ey = ty - b.vy, el = Math.hypot(ex, ey);
            if (el > 1e-6) { const k = Math.min(1, ac / el); b.vx += ex * k; b.vy += ey * k; }
          }
        }
      }
    }
    if (b.kind === 'ball' && b.boomT > 0) { b.boomT -= dt; if (b.boomT <= 0) explodeBall(w, b); }   // balón explosivo: mecha encendida
    if (b.frozen) { b.vx = b.vy = 0; continue; }
    if (b.fall) {   // cayendo por la tronera: se desliza al centro del agujero y se hace pequeño; luego reaparece en el centro
      const F = b.fall; F.t += dt; const f = Math.min(1, F.t / 0.5), q = f * f * (3 - 2 * f);
      b.x = F.sx + (F.hx - F.sx) * q; b.y = F.sy + (F.hy - F.sy) * q; b.vx = b.vy = 0;
      if (F.t >= 0.5) {
        b.fall = null; b.x = FIELD.W / 2 + (b.ox || 0); b.y = FIELD.H / 2 + (b.oy || 0); b.spin = 0; b.curv = 0;
        let g = 0; while (g++ < 12 && w.balls.some(o => o !== b && !o.fall && Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r + 2)) { b.x += (g % 2 ? 1 : -1) * (b.r * 2 + 4) * Math.ceil(g / 2); }
        w.events.push({ t: 'pocketland', x: b.x, y: b.y });
      }
      continue;
    }
    const windy = w.windCaps && w.tilt && b.kind === 'cap' && b.wt <= 3;   // viento: los jugadores ligeros (peso < 4) se mueven con él, incluso parados
    if (windy) { const sp2 = 34 + (4 - b.wt) * 14, al = Math.hypot(w.tilt.ax, w.tilt.ay) || 1; b.x += w.tilt.ax / al * sp2 * dt; b.y += w.tilt.ay / al * sp2 * dt; }   // deriva constante: más ligero, más rápido
    const moving = b.vx || b.vy;
    if (b.btype === 'loca' && moving) { b.ct -= dt; if (b.ct <= 0) { b.ct = 0.3 + Math.random() * 0.4; b.spin = (Math.random() - 0.5) * 6; } }
    if (b.curv && moving) { const a = b.curv * Math.hypot(b.vx, b.vy) * dt, c = Math.cos(a), s = Math.sin(a), vx = b.vx * c - b.vy * s; b.vy = b.vx * s + b.vy * c; b.vx = vx; }
    if (b.spin && moving) {
      const a = b.spin * dt, c = Math.cos(a), s = Math.sin(a);
      const vx = b.vx * c - b.vy * s; b.vy = b.vx * s + b.vy * c; b.vx = vx;
    }
    if (moving) {
      if (b.kind !== 'cap' || b.wt <= 3) {   // los jugadores de más de 3 de peso no se mueven con el viento
        if (P.tilt) { b.vx += P.tilt.ax * dt; b.vy += P.tilt.ay * dt; }
        if (P !== w && w.tilt) { b.vx += w.tilt.ax * dt; b.vy += w.tilt.ay * dt; }
      }
      if (P.pull) { const dx = FIELD.W / 2 - b.x, dy = FIELD.H / 2 - b.y, d = Math.hypot(dx, dy) || 1; b.vx += dx / d * P.pull * dt; b.vy += dy / d * P.pull * dt; }
      if (w.pads) for (const z of w.pads) { const ca = Math.cos(z.ang), sa = Math.sin(z.ang), dx = b.x - z.x, dy = b.y - z.y; if (Math.abs(dx * ca + dy * sa) < z.hw && Math.abs(-dx * sa + dy * ca) < z.hh) { b.vx += ca * 3400 * dt; b.vy += sa * 3400 * dt; } }
      if (w.zones) for (const z of w.zones) { const dx = b.x - z.x, dy = b.y - z.y; if (dx * dx + dy * dy < z.r * z.r) { const sp0 = Math.hypot(b.vx, b.vy) || 1; b.vx += b.vx / sp0 * 640 * dt; b.vy += b.vy / sp0 * 640 * dt; } }
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (w.tun && !(b.tcd > 0) && !(b.fall) && !(b.air > 0)) for (const t of w.tun) {   // túneles: lo que entra sale por el túnel enlazado con la misma velocidad
      if (Math.hypot(b.x - t.x, b.y - t.y) < t.r * 0.72) {
        const o = w.tun[t.to], sp1 = Math.hypot(b.vx, b.vy), an = sp1 > 1 ? Math.atan2(b.vy, b.vx) : Math.random() * Math.PI * 2, spn = Math.max(sp1, 150);
        b.x = o.x + Math.cos(an) * (o.r + b.r + 8); b.y = o.y + Math.sin(an) * (o.r + b.r + 8); b.vx = Math.cos(an) * spn; b.vy = Math.sin(an) * spn; b.tcd = 0.45;
        w.events.push({ t: 'tunnel', x: t.x, y: t.y, x2: o.x, y2: o.y, ball: b.kind === 'ball' ? b.id : null, c: t.c });
        break;
      }
    }
    if (w.pockets && b.kind === 'ball' && !(b.air > 0) && !b.fall) for (const k of w.pockets) {   // billar: basta con tocar la tronera → el balón cae (animación) y vuelve al centro
      if (Math.hypot(b.x - k.x, b.y - k.y) < k.r + b.r * 0.5) {
        w.events.push({ t: 'pocket', x: k.x, y: k.y });
        b.fall = { t: 0, hx: k.x, hy: k.y, sx: b.x, sy: b.y }; b.vx = b.vy = 0; b.spin = 0; b.curv = 0;
        break;
      }
    }
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0) {
      let kf = 1; if (P.mud) for (const z of P.mud) { const dx = b.x - z.x, dy = b.y - z.y; if (dx * dx + dy * dy < z.r * z.r) { kf = 5; break; } }
      let vk = 0;
      if (P.pud && b.kind === 'ball') { for (const z of P.pud) { const dx = b.x - z.x, dy = b.y - z.y; if (dx * dx + dy * dy < z.r * z.r) { kf = 5; vk = 7; b.wet = 1; break; } } if (b.wet > 0) b.wet = Math.max(0, b.wet - dt * 0.06); }   // charco: el balón se moja y frena
      let tg = 0; if (w.tall && b.kind === 'ball') for (const s of [0, 1]) if (w.tall[s]) { const left = physSide(w, s) === 0; if ((left ? b.x < 165 : b.x > FIELD.W - 165) && b.y > 125 && b.y < 515) tg = 2400; }   // césped alto: el balón se frena muchísimo en el área
      let ns = sp - (b.dec + (b.kind === 'cap' ? CAPDRAG * sp : 0)) * fd * kf * dt - tg * dt;
      if (vk) ns *= Math.exp(-vk * dt);   // charco: freno extra que solo vence un disparo muy potente
      if (ns > 2100) ns = 2100;
      if (b.el) b.el = ns < 8 ? 0 : Math.max(0, b.el - sp * dt / 2200);   // la carga se va con la distancia recorrida; parado, sin electricidad
      if (ns < 5) { b.vx = b.vy = 0; b.spin = 0; b.curv = 0; if (b.el) b.el = 0; } else { const k = ns / sp; b.vx *= k; b.vy *= k; }
      b.ang += sp * dt / b.r;
    }
  }
  for (const q of B) { if (q.air > 0) q.air = Math.max(0, q.air - dt); if (q.cd > 0) q.cd -= dt; if (q.tcd > 0) q.tcd -= dt; }
  for (let i = 0; i < B.length; i++) {
    const a = B[i];
    for (let j = i + 1; j < B.length; j++) {
      const b = B[j];
      if ((a.air > 0 && b.kind === 'cap') || (b.air > 0 && a.kind === 'cap') || a.fall || b.fall) continue;
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
      let nx, ny, ov;
      const sqc = (a.sq && b.kind === 'ball') ? a : (b.sq && a.kind === 'ball') ? b : null;   // jugador cuadrado contra balón: choque cuadrado-círculo
      if (sqc) {
        const O = sqc === a ? b : a, h = sqc.h, qx = Math.max(sqc.x - h, Math.min(sqc.x + h, O.x)), qy = Math.max(sqc.y - h, Math.min(sqc.y + h, O.y));
        let ex = O.x - qx, ey = O.y - qy; const dd = Math.hypot(ex, ey);
        if (dd >= O.r) continue;
        if (dd < 1e-6) { const px = h - Math.abs(O.x - sqc.x), py = h - Math.abs(O.y - sqc.y); if (px < py) { ex = Math.sign(O.x - sqc.x) || 1; ey = 0; ov = px + O.r; } else { ex = 0; ey = Math.sign(O.y - sqc.y) || 1; ov = py + O.r; } }
        else { ex /= dd; ey /= dd; ov = O.r - dd; }
        nx = sqc === a ? ex : -ex; ny = sqc === a ? ey : -ey;
      } else {
        if (d2 >= rr * rr || d2 < 1e-6) continue;
        const d = Math.sqrt(d2); nx = dx / d; ny = dy / d; ov = rr - d;
      }
      if (a.kind === 'cap' && b.kind === 'cap' && (ghostPass(w, a, b) || ghostPass(w, b, a))) continue;   // fantasma: el tiro atraviesa jugadores
      const im1 = a.rockFix ? 0 : (a.rockK == null ? 1 : a.rockK) / a.m, im2 = b.rockFix ? 0 : (b.rockK == null ? 1 : b.rockK) / b.m;
      if (im1 + im2 === 0) continue;
      a.x -= nx * ov * im1 / (im1 + im2); a.y -= ny * ov * im1 / (im1 + im2);
      b.x += nx * ov * im2 / (im1 + im2); b.y += ny * ov * im2 / (im1 + im2);
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (vn < 0) {
        const ballHit = a.kind === 'ball' || b.kind === 'ball';
        const ball = a.kind === 'ball' ? a : b.kind === 'ball' ? b : null;
        const e = ballHit ? (a.kind === 'ball' && b.kind === 'ball' ? 0.95 : ball.cb) : 0.8;
        const j2 = -(1 + e) * vn / (im1 + im2), pre = [a.vx, a.vy, b.vx, b.vy];   // velocidades antes del choque
        a.vx -= j2 * im1 * nx; a.vy -= j2 * im1 * ny; b.vx += j2 * im2 * nx; b.vy += j2 * im2 * ny;
        a.spin = 0; b.spin = 0; b.curv = 0;
        if (!ballHit && a.kind === 'cap' && b.kind === 'cap' && a.team !== b.team && -vn > 30 && !w.noDev) { capHitFx(w, a, b); capHitFx(w, b, a); }   // aliento helado y picadura
        const cap = a.kind === 'cap' ? a : b.kind === 'cap' ? b : null;
        if (ballHit && cap) {
          if (cap.abs.includes('arana') && w.playTeam != null && w.playTeam !== cap.team && !cap.spiderDone) { cap.spiderDone = true; cap.vx = cap.vy = 0; }   // araña: al tocar el balón se queda parada
          w.ballTouchedPlay = true;
          ball.playHit = true;
          if (ball.fireTeam != null && cap.team !== ball.fireTeam) { ball.fireTeam = null; ball.vx = ball.vy = 0; cap.vx *= 0.1; cap.vy *= 0.1; w.events.push({ t: 'firestop', x: ball.x, y: ball.y }); }   // la bola de fuego se para al chocar con un rival
          if (abCount(cap.abs, 'goat') >= 3) {   // 3 GOAT: el balón siempre sale hacia la portería rival
            const sp = Math.hypot(ball.vx, ball.vy);
            if (sp > 60) { const gx = physSide(w, cap.team) === 0 ? FIELD.W : 0, gy = FIELD.H / 2, dd = Math.hypot(gx - ball.x, gy - ball.y) || 1; ball.vx = (gx - ball.x) / dd * sp; ball.vy = (gy - ball.y) / dd * sp; if (sp > 220) ball.fireTeam = cap.team; if (sp > 220) w.events.push({ t: 'goatshot', x: ball.x, y: ball.y }); }
          }
          const passFrom = ball.lastTeam === cap.team && ball.lastId != null && ball.lastId !== cap.id && cap.id !== w.shooterId;
          const fromRival = ball.lastTeam != null && ball.lastTeam !== -1 && ball.lastTeam !== cap.team && cap.id !== w.shooterId;
          ball.lastTeam = cap.team; ball.lastX = ball.x; ball.lastRole = cap.role; ball.lastName = cap.name;
          if (w.rkick != null && cap.team === w.rkick && cap.id !== w.shooterId && -vn > 60) {   // pase letal: el que recibe el pase dispara a portería a máxima potencia
            const gx = physSide(w, cap.team) === 0 ? FIELD.W : 0, gy = FIELD.H / 2 + (Math.random() - 0.5) * FIELD.gw * 0.5, dd = Math.hypot(gx - ball.x, gy - ball.y) || 1, sp = Math.max(Math.hypot(ball.vx, ball.vy), cap.vmax * 1.7);
            ball.vx = (gx - ball.x) / dd * sp; ball.vy = (gy - ball.y) / dd * sp; ball.fireTeam = cap.team; w.events.push({ t: 'goatshot', x: ball.x, y: ball.y });
          }
          if (ball.btype === 'tres_d' && ball.fresh && -vn > 100) { ball.fresh = false; ball.air0 = ball.air = clamp(Math.hypot(ball.vx, ball.vy) / 950, 0.4, 1.0); w.events.push({ t: 'jump', x: ball.x, y: ball.y }); }
          if (ball.btype === 'venenosa' && w.poisonArm && w.poisonArm.armed && cap.id !== w.poisonArm.shooter && !w.noDev && !hierroOn(w, cap)) {
            w.poisonArm.armed = false;
            if (!cap.poison) {
              cap.poison = true; cap.poisonT = 2;
              w.events.push({ t: 'poison', x: cap.x, y: cap.y, id: cap.id });
            }
          }
          if (!w.noDev && (cap.poison ? POISON_DEV : cap.dev) > 0 && -vn > 90) {
            const an = clamp(gauss(), -2, 2) * (cap.poison ? POISON_DEV : cap.dev), c = Math.cos(an), s = Math.sin(an), vx = ball.vx * c - ball.vy * s;
            ball.vy = ball.vx * s + ball.vy * c; ball.vx = vx;
            if (Math.abs(an) > 0.045) w.events.push({ t: 'dev', x: ball.x, y: ball.y, a: an });
          }
          const nOx = abCount(cap.abs, 'ondaexp');   // onda expansiva: al golpear el balón, empuja a los cercanos
          if (nOx && !cap.shockDone && (cap.id === w.shooterId || cap.shotNow) && -vn > 20) { cap.shockDone = true; shockwave(w, cap, nOx); w.events.push({ t: 'itempop', x: cap.x, y: cap.y, txt: '💥 ¡ONDA EXPANSIVA!', col: '#ffc27a' }); }
          const nPa = abCount(cap.abs, 'pasador');   // pasador: los balones que le rebotan van al compañero más cercano (1: con la fuerza que llevan · 2: la mitad · 3: lo justo para frenarse junto a él)
          if (nPa && -vn > 60 && cap.id !== w.shooterId && !cap.shotNow) {
            let tg = null, td = 1e9;
            for (const o of w.bodies) if (o.kind === 'cap' && o.team === cap.team && o !== cap && !o.frozen) { const d = Math.hypot(o.x - ball.x, o.y - ball.y); if (d < td) { td = d; tg = o; } }
            if (tg) {
              const sp0 = Math.hypot(ball.vx, ball.vy), an = Math.atan2(tg.y - ball.y, tg.x - ball.x), room = Math.max(0, td - tg.r - ball.r - 6);
              const sp = Math.min(3, nPa) === 1 ? sp0 : Math.min(3, nPa) === 2 ? sp0 * 0.5 : clamp(Math.sqrt(2 * ball.dec * w.xd * w.fdec * room), 25, 2100);
              ball.vx = Math.cos(an) * sp; ball.vy = Math.sin(an) * sp; ball.curv = 0; ball.spin = 0; w.events.push({ t: 'pass', x: ball.x, y: ball.y });
            }
          }
          // control de balón: frena el balón (si no es ella la que tira). 1: casi en seco, el jugador sale disparado · 2: en seco, el jugador sale poco · 3: en seco y no se mueve
          const nCt = abCount(cap.abs, 'control');
          const ownKick = (cap.id === w.shooterId || cap.shotNow) && (ball.lastId == null || ball.lastId === cap.id);   // solo el golpe del propio tirador al balón no se frena; si el balón rebota y vuelve a él, sí
          if (nCt && !ownKick) {
            const bk = [0.08, 0, 0][Math.min(3, nCt) - 1]; ball.vx *= bk; ball.vy *= bk;   // 1 copia: casi en seco · 2 y 3: en seco
            const v0 = cap === a ? [pre[0], pre[1]] : [pre[2], pre[3]], k = [1, 0.3, 0][Math.min(3, nCt) - 1];   // el jugador: 1 copia sale con toda la fuerza · 2: poco · 3: nada
            w.events.push({ t: 'itempop', x: cap.x, y: cap.y, txt: '🧤 ¡CONTROL!', col: '#9be7ff' });
            if (nCt >= 3) { cap.vx = cap.vy = 0; } else { cap.vx = v0[0] + (cap.vx - v0[0]) * k; cap.vy = v0[1] + (cap.vy - v0[1]) * k; }   // 3 copias: el jugador se queda quieto del todo
          }
          // instinto goleador: al recibir un pase de un compañero, dispara directo a portería
          const nIn = abCount(cap.abs, 'instinto');
          if (nIn && passFrom && -vn > 40) {
            const gx = physSide(w, cap.team) === 0 ? FIELD.W : 0, gy = FIELD.H / 2, er = w.noDev ? 0 : (Math.random() * 2 - 1) * [0.31, 0.157, 0][nIn - 1];
            const an = Math.atan2(gy - ball.y, gx - ball.x) + er, sp = Math.min(1500, cap.vmax * [0.45, 0.75, 1.1][nIn - 1]);
            ball.vx = Math.cos(an) * sp; ball.vy = Math.sin(an) * sp; w.events.push({ t: 'itempop', x: ball.x, y: ball.y, txt: '🎯 ¡INSTINTO GOLEADOR!', col: '#ffe36a' });
          }
          // demonio: si el balón le llega tocado por el rival, tira solo a la portería rival (dispersión 30% / 20% / 5%)
          const nDe = abCount(cap.abs, 'demonio');
          if (nDe && fromRival && -vn > 40) {
            const gx = physSide(w, cap.team) === 0 ? FIELD.W : 0, gy = FIELD.H / 2, er = w.noDev ? 0 : (Math.random() * 2 - 1) * [0.465, 0.31, 0.078][Math.min(3, nDe) - 1];
            const an = Math.atan2(gy - ball.y, gx - ball.x) + er, sp = Math.min(1500, cap.vmax * 0.85);
            ball.vx = Math.cos(an) * sp; ball.vy = Math.sin(an) * sp; w.events.push({ t: 'demonshot', x: ball.x, y: ball.y });
          }
          const nGl = abCount(cap.abs, 'globo');   // globo: el balón sale por arriba (como el balón de playa); salto corto / medio / largo
          if (nGl && Math.hypot(ball.vx, ball.vy) >= 300) { ball.air0 = ball.air = [0.2, 0.4, 0.6][Math.min(3, nGl) - 1]; w.events.push({ t: 'jump', x: ball.x, y: ball.y, txt: '🎈 ¡GLOBO!' }); }
          if (ball.btype === 'explosivo' && -vn > 30 && !(ball.boomT > 0)) {   // balón explosivo: cada toque lo carga; al tercero explota
            ball.boomN = (ball.boomN || 0) + 1;
            if (ball.boomN >= 5) { ball.boomT = 0.5; w.events.push({ t: 'fuse', x: ball.x, y: ball.y }); } else w.events.push({ t: 'charge', x: ball.x, y: ball.y, n: ball.boomN });
          }
          if (w.elec && ball.el > 0.03) {   // balón cargado: lanza al jugador en dirección contraria según la carga que le quede
            const ex = cap.x - ball.x, ey = cap.y - ball.y, el = Math.hypot(ex, ey) || 1, F = 1250 * ball.el;
            cap.vx = ex / el * F; cap.vy = ey / el * F; w.events.push({ t: 'zap', x: (cap.x + ball.x) / 2, y: (cap.y + ball.y) / 2 }); ball.el *= 0.4;
          }
          ball.lastId = cap.id; ball.colUsed = false;
        }
        w.events.push({ t: ballHit ? 'ball' : 'cap', v: -vn, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: a.id, b: b.id });
      }
    }
  }
  let segs = w.segs;
  if (!w.noGoal) w.ngOff = [false, false];
  if (w.noGoal) { if (!w.ngOff) w.ngOff = [false, false]; segs = segs.concat(w.lines.filter((_, i) => !w.ngOff[i] || (w.lock && w.lock[physSide(w, i)]))); }
  else if (w.lock && (w.lock[0] || w.lock[1])) segs = segs.concat(w.lock[physSide(w, 0)] ? [w.lines[0]] : [], w.lock[physSide(w, 1)] ? [w.lines[1]] : []);
  if (w.cbar) for (const sd of [0, 1]) if (w.cbar[sd] > 0) { const L = w.lines[physSide(w, sd)]; if (L && !segs.includes(L)) segs = segs.concat([L]); }   // comodín Barrera: la barra del saque se queda en tu portería hasta que se rompa
  for (const b of B) {
    if (b.frozen || b.fall) { b.vx = b.vy = 0; continue; }
    const e = b.kind === 'ball' ? b.bounce : 0.75, pf = b.kind === 'ball' ? b.pf : 1.9;
    for (const s of segs) {
      const v = segCollide(b, s[0], s[1], s[2], s[3], e);
      if (v > 20 && b.kind === 'ball' && w.noGoal) { const li = w.lines.indexOf(s); if (li >= 0 && !w.ngOff[li]) { w.ngOff[li] = true; w.events.push({ t: 'barbreak', li, x: b.x, y: b.y }); } }   // la barra del saque aguanta un solo golpe del balón
      if (v > 20 && b.kind === 'ball' && w.lock && (w.lock[0] || w.lock[1])) { const li = w.lines.indexOf(s); const sd = li >= 0 ? physSide(w, li) : -1; if (sd >= 0 && w.lock[sd]) { w.lock[sd] = false; w.events.push({ t: 'barbreak', li, x: b.x, y: b.y, lockSd: sd }); } }   // portería blindada: cualquier toque del balón rompe la barrera
      if (v > 20 && b.kind === 'ball' && w.cbar) { const li = w.lines.indexOf(s); if (li >= 0) for (const sd of [0, 1]) if (w.cbar[sd] > 0 && physSide(w, sd) === li) { w.cbar[sd]--; if (w.cbar[sd] <= 0) w.events.push({ t: 'barbreak', li, x: b.x, y: b.y, card: 1 }); else w.events.push({ t: 'barhit2', li, x: b.x, y: b.y }); } }
      if (w.elec && v > 15) {   // bordes electrificados
        if (b.kind === 'ball') { b.el = 1; w.events.push({ t: 'zap', x: b.x, y: b.y, ball: 1 }); }
        else { const sp0 = Math.hypot(b.vx, b.vy) || 1, Z = Math.min(1150, 520 + 1.1 * v); b.vx = b.vx / sp0 * Z; b.vy = b.vy / sp0 * Z; w.events.push({ t: 'zap', x: b.x, y: b.y }); }
      }
      if (v > 120) {
        if (b.kind === 'ball') { b.chg = (b.chg || 0) + 1; b.vx *= 1.06; b.vy *= 1.06; }
        w.events.push({ t: 'wall', v, x: b.x, y: b.y, ball: b.kind === 'ball' ? b.id : null, chg: b.chg || 0 });
      }
    }
    if (b.kind === 'ball') for (const s of segs) {   // la barrera roja nunca se atraviesa (balón pequeño y rápido que salta la línea de un paso)
      if (s !== w.lines[0] && s !== w.lines[1]) continue;
      const left = s[0] < FIELD.W / 2, ylo = Math.min(s[1], s[3]), yhi = Math.max(s[1], s[3]);
      if (b.y < ylo - b.r || b.y > yhi + b.r) continue;
      if (left ? b.x < s[0] : b.x > s[0]) { b.x = s[0] + (left ? b.r : -b.r); if (left ? b.vx < 0 : b.vx > 0) b.vx = -b.vx * 0.6; }
    }
    for (const p of w.posts) {
      const dx = b.x - p[0], dy = b.y - p[1], d = Math.hypot(dx, dy), rr = b.r + FIELD.post;
      if (d < rr && d > 1e-6) {
        const nx = dx / d, ny = dy / d; b.x = p[0] + nx * rr; b.y = p[1] + ny * rr;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { if (w.dark && b.kind === 'ball') w.events.push({ t: 'plit', x: p[0], y: p[1] }); b.vx -= pf * vn * nx; b.vy -= pf * vn * ny; if (-vn > 150) w.events.push({ t: 'post', v: -vn, x: p[0], y: p[1], ball: b.kind === 'ball' ? b.id : null });
          if (b.kind === 'ball' && !b.colUsed && b.lastId != null && -vn > 60) {   // colocador: el balón que da en el palo se cuela en la portería rival
            const cc = B.find(q => q.id === b.lastId), nC = cc && cc.kind === 'cap' ? abCount(cc.abs, 'colocador') : 0;
            if (nC && (p[0] < FIELD.W / 2) === (physSide(w, cc.team) === 1) && Math.random() < [0.3, 0.6, 0.9][Math.min(3, nC) - 1]) {
              const gx = physSide(w, cc.team) === 0 ? FIELD.W : 0, sp = Math.max(420, Math.hypot(b.vx, b.vy)), an = Math.atan2(FIELD.H / 2 - b.y, gx - b.x);
              b.vx = Math.cos(an) * sp; b.vy = Math.sin(an) * sp; b.colUsed = true; w.events.push({ t: 'place', x: b.x, y: b.y });
            }
          } }
      }
    }
    const PB = (w.kz ? w.kz[b.x < FIELD.W / 2 ? 0 : 1] : w).bumpers;
    if (PB) for (const p of PB) {
      const dx = b.x - p[0], dy = b.y - p[1], d = Math.hypot(dx, dy), rr = b.r + p[2];
      if (d < rr && d > 1e-6) {
        const nx = dx / d, ny = dy / d; b.x = p[0] + nx * rr; b.y = p[1] + ny * rr;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { const f = b.kind === 'ball' ? 2.6 : 1.8; b.vx -= f * vn * nx; b.vy -= f * vn * ny; if (-vn > 80) w.events.push({ t: 'bump', v: -vn, x: p[0], y: p[1] }); }
        else if (Math.hypot(b.vx, b.vy) < 80) { b.vx += nx * 140; b.vy += ny * 140; }
      }
    }
  }
  if (w.bar && (w.bar[0] || w.bar[1])) for (const s of [0, 1]) {   // barrera roja rompible delante de la portería (comodín Barrera)
    const br = w.bar[s]; if (!br) continue;
    barGeom(w, s, br);
    for (const b of B) {
      if (b.frozen) continue;
      const v = segCollide(b, br.x, br.y0, br.x, br.y1, b.kind === 'ball' ? b.bounce : 0.75);
      if (v > 140 && b.kind === 'ball') {
        br.hp--; br.hit = 0.35; w.events.push({ t: 'barhit', x: br.x, y: b.y, hp: br.hp, s });
        if (br.hp <= 0) { w.events.push({ t: 'barbreak2', x: br.x, y0: br.y0, y1: br.y1, s }); w.bar[s] = null; break; }
      }
    }
  }
  if (!w.goal) for (const q of w.balls) {
    if (q.x < -q.r) { w.goal = { scorer: w.flip ? 0 : 1, x: q.x, y: q.y, lastX: q.lastX, lastTeam: q.lastTeam, lastRole: q.lastRole, lastName: q.lastName, chg: q.chg || 0, bid: q.id }; break; }
    else if (q.x > FIELD.W + q.r) { w.goal = { scorer: w.flip ? 1 : 0, x: q.x, y: q.y, lastX: q.lastX, lastTeam: q.lastTeam, lastRole: q.lastRole, lastName: q.lastName, chg: q.chg || 0, bid: q.id }; break; }
  }
}

/* visión de juego 0..1: stat 1 → 0 % · stat 10 → 100 % */
/* Ojo de halcón: cada copia reduce a ~la mitad lo que te falta por ver de la trayectoria */
const visOf = (b, mult = 1) => visFrac(b.st, mult);
const VISMAX = 850;   // longitud máxima (px) de la línea blanca con visión 12
const visFrac = (st, mult = 1) => clamp(Math.pow(clamp((st.VIS - 1) / 11, 0, 1), 1.3) * mult, 0, 1.5);   // 0 con visión 1, 1 (=850 px) con visión 12
/* empujes: cuanto más pesa un jugador, menos se desplaza (peso medio = 1) */
const pushK = b => b.kind === 'ball' ? 1 : clamp(Math.pow(massFor(5) / Math.max(0.5, b.m), 0.9), 0.3, 1.8);
/* onda expansiva: al golpear el balón empuja a los jugadores cercanos (radio pequeño / medio / grande) */
function shockwave(w, cap, nW) {
  const R = [105, 160, 225][Math.min(3, nW) - 1], V = [320, 440, 580][Math.min(3, nW) - 1];
  w.bodies.forEach(o => {
    if (o === cap || o.kind !== 'cap' || o.frozen || o.rockFix) return;
    let dx = o.x - cap.x, dy = o.y - cap.y, d = Math.hypot(dx, dy) - cap.r - o.r; if (d > R) return;
    const dd = Math.hypot(dx, dy) || 1; dx /= dd; dy /= dd;
    const f = 1 - Math.max(0, d) / R, dv = V * (0.35 + 0.65 * f) * pushK(o); o.vx += dx * dv; o.vy += dy * dv;
  });
  w.events.push({ t: 'shock', x: cap.x, y: cap.y, r: R });
}
/* marcador: los jugadores rivales cercanos pierden la mitad de sus estadísticas mientras estén dentro del alcance (1 copia 110 · 2 170 · 3 240 px). Devuelve true si algo cambió */
const MARK_R = [110, 170, 240];
function markSync(w) {
  let ch = false;
  for (const b of w.bodies) {
    if (b.kind !== 'cap') continue;
    let on = false;
    for (const o of w.bodies) { if (o.kind !== 'cap' || o.team === b.team) continue; const n = Math.min(3, abCount(o.abs, 'marcador')); if (n && Math.hypot(o.x - b.x, o.y - b.y) < MARK_R[n - 1]) { on = true; break; } }
    if (on && !b.mkd) {
      const r0 = b.r; b.mkd = { r: r0 }; (w.mkNew = w.mkNew || []).push(b);
      BUMP_KEYS.forEach(k => { b.mkd[k] = bumpCap(b, k, -b.st[k] / 2, '🕵️'); }); ch = true;
    } else if (!on && b.mkd) {
      BUMP_KEYS.forEach(k => { if (b.mkd[k]) bumpCap(b, k, -b.mkd[k], '🕵️'); if (b.ib && b.ib[k]) b.ib[k] = b.ib[k].filter(x => x.i !== '🕵️'); });
      b.r = b.mkd.r; b.mkd = null; ch = true;
    }
  }
  return ch;
}
/* lanza un jugador: dir en radianes, power 0..1 */
function launch(cap, ang, power, w) {
  const v = cap.vmax * clamp(power, 0.05, 1);
  cap.vx = Math.cos(ang) * v; cap.vy = Math.sin(ang) * v; cap.shotNow = true; cap.shotAge = 0;
  cap.ghostLeft = abCount(cap.abs, 'fantasma'); cap.ghostSet = cap.ghostLeft ? new Set() : null;   // fantasma: puede atravesar tantos jugadores como copias
  cap.shockDone = false;   // onda expansiva: se dispara al golpear el balón (una vez por tiro)
}

/* ---------- IA ---------- */
function evalAI(sim, team, shooterId) {
  const { W, H } = FIELD;
  if (sim.goal) return sim.goal.scorer === team ? 1e6 : -1e6;
  const ps = physSide(sim, team), ax = ps === 0 ? W : 0, ox = ps === 0 ? 0 : W;
  const sh = sim.bodies.find(b => b.id === shooterId);
  let sc = 0;
  for (const ball of sim.balls) {
    sc += -Math.hypot(ball.x - ax, ball.y - H / 2) * 1.0 + Math.hypot(ball.x - ox, ball.y - H / 2) * 0.55;
    const dOwn = Math.hypot(ball.x - ox, ball.y - H / 2);
    if (dOwn < 220) sc -= (220 - dOwn) * 1.6;
    if (sh) sc -= 0.25 * Math.hypot(sh.x - ball.x, sh.y - ball.y) / sim.balls.length;
  }
  return sc / sim.balls.length;
}
function simulateShot(w, capId, ang, power, team) {
  const sim = cloneWorld(w); sim.noDev = true;
  const cap = sim.bodies.find(b => b.id === capId);
  launch(cap, ang, power, sim); sim.shooterId = capId; sim.playTeam = team; sim.balls.forEach(bl => { bl.lastId = null; bl.curve = null; });
  for (let i = 0; i < 260; i++) { stepWorld(sim, 1 / 90); if (sim.goal || settled(sim)) break; }
  sim.touched = sim.events.some(e => e.t === 'ball');
  return sim;
}
/* devuelve {capId, ang, power} para el equipo `team`. level 0..1+ (más alto = mejor) */
function aiChoose(w, team, round) {
  const { W, H } = FIELD;
  let mine = w.bodies.filter(b => b.kind === 'cap' && b.team === team && !b.frozen);
  if (!mine.length) mine = w.bodies.filter(b => b.kind === 'cap' && b.team === team);
  const gx = physSide(w, team) === 0 ? W : 0;
  { const ownX = physSide(w, team) === 0 ? 0 : W, nearOwn = w.balls.some(b => Math.abs(b.x - ownX) < 230), fld = mine.filter(c => c.role !== 'POR'); if (fld.length && !nearOwn) mine = fld; }   // el portero no se mueve de su portería salvo que el balón esté pegado a ella
  const ball = w.balls.reduce((a, b) => Math.abs(b.x - gx) < Math.abs(a.x - gx) ? b : a);
  const ux = gx - ball.x, uy = H / 2 - ball.y, ul = Math.hypot(ux, uy) || 1;
  const cands = [];
  for (const c of mine) {
    const angs = [];
    const toBall = Math.atan2(ball.y - c.y, ball.x - c.x);
    const px = ball.x - ux / ul * (ball.r + c.r - 3), py = ball.y - uy / ul * (ball.r + c.r - 3);
    const toP = Math.atan2(py - c.y, px - c.x);
    [0, -0.07, 0.07].forEach(o => { angs.push(toBall + o); angs.push(toP + o); });
    // tiros a la portería rival esquivando
    angs.push(Math.atan2(H / 2 - c.y, gx - c.x));
    angs.push(Math.random() * Math.PI * 2);
    for (const a of angs) for (const p of [0.6, 1]) cands.push({ capId: c.id, ang: a, power: p });
  }
  let best = null;
  const scored = [];
  for (const cd of cands) {
    const sim = simulateShot(w, cd.capId, cd.ang, cd.power, team);
    cd.score = evalAI(sim, team, cd.capId) - (sim.touched ? 0 : 5000) + Math.random() * (round < 2 ? 160 : round < 4 ? 70 : 20);
    scored.push(cd);
  }
  scored.sort((a, b) => b.score - a.score);
  best = scored[0];
  if (round < 1 && Math.random() < 0.35) best = pick(scored.slice(0, 6));
  // errores humanos: más al principio
  const sigma = Math.max(0.4, 7 - round * 1.1) * Math.PI / 180;
  return { capId: best.capId, ang: best.ang + gauss() * sigma, power: clamp(best.power * (1 + gauss() * 0.05), 0.2, 1) };
}

/* trayectoria de apuntado: simula el jugador hasta el contacto y luego el recorrido del balón golpeado.
   devuelve la parte visible según la visión de juego (vis 0..1) */
function aimPath(w, capId, ang, power, vis) {
  const sim = cloneWorld(w); sim.noDev = true;
  const cap = sim.bodies.find(b => b.id === capId);
  launch(cap, ang, power, sim); sim.shooterId = capId; sim.balls.forEach(bl => { bl.lastId = null; bl.curve = null; });
  const capPts = [[cap.x, cap.y]], ballPts = [];
  let hit = null, tb = null;
  for (let i = 0; i < 900; i++) {
    stepWorld(sim, 1 / 120);
    if (!hit) {
      if (i % 3 === 0) capPts.push([cap.x, cap.y]);
      // solo cuentan los choques del jugador que tira (no los de balones entre sí); si toca varios balones a la vez, el más cercano a la recta del tiro
      const evs = sim.events.filter(e => (e.t === 'ball' || e.t === 'cap') && (e.a === capId || e.b === capId));
      let ev = evs[0];
      if (evs.length > 1) {
        const dirx = Math.cos(ang), diry = Math.sin(ang);
        let bd = 1e9; evs.forEach(e => { const oid = e.a === capId ? e.b : e.a, o = sim.bodies.find(q => q.id === oid); if (!o) return; const d = e.t === 'ball' ? Math.abs((o.x - cap.x) * diry - (o.y - cap.y) * dirx) : 1e8; if (d < bd) { bd = d; ev = e; } });
      }
      if (ev) {
        const isBall = ev.t === 'ball', bid = isBall ? (ev.a === capId ? ev.b : ev.a) : -1;
        tb = isBall ? sim.bodies.find(b => b.id === bid) : null;
        hit = { x: cap.x, y: cap.y, ball: isBall };
        capPts.push([cap.x, cap.y]);
        if (tb) ballPts.push([tb.x, tb.y]);
        else break;
      }
    } else if (tb) {
      if (i % 3 === 0) ballPts.push([tb.x, tb.y]);
      if (sim.goal) break;
    }
    if (!hit && !cap.vx && !cap.vy) break;
    if (hit && tb && settled(sim)) break;
  }
  const pl = pts => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
  const Lc = pl(capPts), Lb = pl(ballPts);
  const cut = (pts, L) => { if (L <= 0) return []; const out = [pts[0]]; let acc = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc + d >= L) { const f = (L - acc) / (d || 1); out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]); return out; } acc += d; out.push(pts[i]); } return out; };
  const capVis = cut(capPts, Math.min(Lc, 1400));   // la línea roja llega hasta donde llega el jugador de verdad
  const ballLen = Math.min(Lb, VISMAX * vis), ballVis = ballPts.length > 1 && ballLen >= 2 ? cut(ballPts, ballLen) : [];
  return { pts: capVis, ballPts: ballVis, hit, full: ballLen >= Lb - 0.5 };
}

/* ---------- campos y porterías (cambio en pleno partido) ---------- */
function applyField(w, field) {
  clearField(w); w.field = field;
  if (field === 'hielo') w.fdec = 0.26;
  if (field === 'barro') {
    w.fdec = 1.45; w.mud = [];
    for (let k = 0; k < 40 && w.mud.length < 5; k++) {
      const z = { x: 170 + Math.random() * 660, y: 90 + Math.random() * 460, r: 52 + Math.random() * 26 };
      if (w.mud.every(o => Math.hypot(o.x - z.x, o.y - z.y) > o.r + z.r + 20)) w.mud.push(z);
    }
  }
  if (field === 'tilt') newTilt(w);
  if (field === 'iman') w.pull = 150;
  if (field === 'espacio') { w.pull = -150; w.fdec = 0.7; }
  if (field === 'niebla') w.fog = true;
  if (field === 'ensueno') w.dream = true;
  if (field === 'oscuro') w.dark = true;
  if (field === 'lluvia') {   // pocos charcos pequeños: el balón se moja y se frena un poco
    w.rain = true; w.fdec = 1.06; w.pud = [];
    // 4 charcos: 2 en cada mitad, con los mismos tamaños (uno grande y uno pequeño por mitad)
    const rs = Math.random() < 0.5 ? [46, 26] : [26, 46];
    [0, 1].forEach(half => rs.forEach(r => {
      for (let k = 0; k < 80; k++) {
        const z = { x: (half ? 540 : 190) + Math.random() * 270, y: 100 + Math.random() * 440, r };
        if (Math.hypot(z.x - FIELD.W / 2, z.y - FIELD.H / 2) > r + 70 && w.pud.every(o => Math.hypot(o.x - z.x, o.y - z.y) > o.r + z.r + 50)) { w.pud.push(z); break; }
      }
    }));
  }
  if (field === 'electrico') w.elec = true;
  if (field === 'billar') { const W = FIELD.W, H = FIELD.H; w.pockets = [[0, 0], [W / 2, 0], [W, 0], [0, H], [W / 2, H], [W, H]].map(p => ({ x: p[0], y: p[1], r: 32 })); }
  if (field === 'turbo') {   // zonas-flecha: {x,y = centro, hw,hh = medias medidas, ang = dirección del empuje}
    const R = (x, y, w2, h2, ang) => ({ x: x + w2 / 2, y: y + h2 / 2, hw: w2 / 2, hh: h2 / 2, ang });
    const D = Math.PI / 180, P = Math.PI, Hh = Math.PI / 2;
    w.pads = [R(26, 10, 180, 80, 0), R(794, 10, 180, 80, P), R(26, 550, 180, 80, 0), R(794, 550, 180, 80, P),
      R(34, 130, 60, 65, -Hh), R(906, 130, 60, 65, -Hh), R(34, 445, 60, 65, Hh), R(906, 445, 60, 65, Hh)];
    w.pads.push({ x: 500, y: 92, hw: 80, hh: 24, ang: 90 * D }, { x: 500, y: 548, hw: 80, hh: 24, ang: -90 * D });   // verticales, centradas, apuntan al centro
  }
  if (field === 'jurasico') w.jura = true;
  if (field === 'playa') {   // sombrillas: solo visuales, tapan lo que haya debajo
    w.fdec = 1.22; w.umb = [];
    for (let k = 0; k < 400 && w.umb.length < 6; k++) {   // 6 sombrillas: 3 de cada equipo
      const z = { x: 140 + Math.random() * 720, y: 90 + Math.random() * 460, r: 37 + Math.random() * 12, c: w.umb.length % 2 };
      if (w.umb.every(o => Math.hypot(o.x - z.x, o.y - z.y) > o.r + z.r + 24)) w.umb.push(z);
    }
  }
  if (field === 'pinball') { w.bumpers = [[300, 320, 26], [700, 320, 26], [500, 150, 26], [500, 490, 26]]; avoidBumpers(w); }
  if (field === 'tuneles') {   // 4 portales fijos: arriba azules, abajo naranjas; cada uno lleva al de la esquina opuesta (en diagonal)
    const P = [[300, 95], [700, 95], [300, 545], [700, 545]], L = [3, 2, 1, 0];   // 0 arriba izq ↔ 3 abajo der · 1 arriba der ↔ 2 abajo izq
    w.tun = P.map((p, i) => ({ x: p[0], y: p[1], r: 30, to: L[i], c: i < 2 ? 0 : 1 }));   // c: 0 azul · 1 naranja
    avoidList(w, w.tun.map(t => [t.x, t.y, t.r]));
  }
}
function pickOne(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
/* separa los jugadores de los bumpers del pinball (y fija su posición base) */
function avoidBumpers(w) { if (w.bumpers) avoidList(w, w.bumpers); }
function avoidList(w, list) {
  const push = (b, kx, ky) => {
    for (let it = 0; it < 6; it++) {
      list.forEach(p => {
        const dx = b[kx] - p[0], dy = b[ky] - p[1], d = Math.hypot(dx, dy) || 0.01, need = b.r + p[2] + 10;
        if (d < need) { b[kx] = p[0] + dx / d * need; b[ky] = p[1] + (d < 0.02 ? need : dy / d * need); }
      });
      b[kx] = clamp(b[kx], b.r + 6, FIELD.W - b.r - 6); b[ky] = clamp(b[ky], b.r + 6, FIELD.H - b.r - 6);
    }
  };
  w.bodies.forEach(b => { if (b.kind === 'cap') { if (b.hx == null) { b.hx = b.x; b.hy = b.y; } push(b, 'x', 'y'); push(b, 'hx', 'hy'); } });
}
/* ensueño: las porterías suben y bajan despacio (cada una a su ritmo) */
function moveGoals(w, dt) {
  if (!w.dream) return;
  w.gt = (w.gt || 0) + dt;
  w.goff = [105 * Math.sin(w.gt * 0.55), 105 * Math.sin(w.gt * 0.55 + 2.4)];
  setGoalWidths(w, w.gwL, w.gwR);
}
function setGoalWidths(w, gwL, gwR) {
  w.gwL = gwL; w.gwR = gwR;
  const geo = buildSegs(gwL, gwR, w.goff);
  w.geo = geo; w.segs = geo.segs; w.posts = geo.posts;
  w.lines = [[0, geo.lt, 0, geo.lb], [FIELD.W, geo.rt, FIELD.W, geo.rb]];
}
