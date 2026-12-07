/* ===== PROGRESIÓN: puntos del jugador y desbloqueos (modo normal) ===== */
const PROG_KEY = 'cap_prog_v1';
let PROG = { mode: null, pts: 0, seen: 0, modes: {}, teams: {}, ch: {}, st: {} };
try { const o = JSON.parse(localStorage.getItem(PROG_KEY) || 'null'); if (o && typeof o === 'object') PROG = Object.assign(PROG, o); PROG.ch = PROG.ch || {}; PROG.st = PROG.st || {}; } catch (e) { /* nada */ }
const progSave = () => { try { localStorage.setItem(PROG_KEY, JSON.stringify(PROG)); } catch (e) { /* nada */ } };

/* qué empieza desbloqueado: equipos a mano; el resto, los más baratos de cada tipo */
const PROG_BASE_TEAMS = ['ESP', 'ARG', 'FRA', 'BRA', 'BEL', 'COR', 'SCO', 'CMR', 'SUI', 'DIN', 'SUE', 'CHN', 'USA', 'MEX', 'JPN'];
const PROG_BASE_FIELDS = ['normal', 'hielo', 'barro', 'lluvia', 'playa'];
const PROG_BASE_BALLS = ['normal', 'hielo', 'pesado', 'gigante'];
const PROG_BASE_AB = ['hierro', 'control', 'gigante', 'motiv', 'arana', 'canon', 'iman'];   // items de jugador que empiezan desbloqueados
const PROG_N_PERK = 8, PROG_N_CARD = 18;
const progByPrice = (map, keys) => keys.slice().sort((a, b) => (map[a].price - map[b].price) || (a < b ? -1 : 1));
/* ---- retos: la descripción es pública, lo que desbloquean no ---- */
const PROG_CH = [
  { id: 'play1', n: 'Juega 1 partidos', goal: 1, get: s => s.m || 0 },
  { id: 'play5', n: 'Juega 5 partidos', goal: 5, get: s => s.m || 0 },
  { id: 'play10', n: 'Juega 10 partidos', goal: 10, get: s => s.m || 0 },
  { id: 'play25', n: 'Juega 25 partidos', goal: 25, get: s => s.m || 0 },
  { id: 'play50', n: 'Juega 50 partidos', goal: 50, get: s => s.m || 0 },
  { id: 'win1', n: 'Gana 2 partidos', goal: 2, get: s => s.w || 0 },
  { id: 'win3', n: 'Gana 4 partidos', goal: 4, get: s => s.w || 0 },
  { id: 'win5', n: 'Gana 7 partidos', goal: 7, get: s => s.w || 0 },
  { id: 'win10', n: 'Gana 12 partidos', goal: 12, get: s => s.w || 0 },
  { id: 'win15', n: 'Gana 18 partidos', goal: 18, get: s => s.w || 0 },
  { id: 'win25', n: 'Gana 28 partidos', goal: 28, get: s => s.w || 0 },
  { id: 'win40', n: 'Gana 40 partidos', goal: 40, get: s => s.w || 0 },
  { id: 'goal5', n: 'Marca 8 goles en total', goal: 8, get: s => s.g || 0 },
  { id: 'goal10', n: 'Marca 15 goles en total', goal: 15, get: s => s.g || 0 },
  { id: 'goal25', n: 'Marca 30 goles en total', goal: 30, get: s => s.g || 0 },
  { id: 'goal50', n: 'Marca 60 goles en total', goal: 60, get: s => s.g || 0 },
  { id: 'goal100', n: 'Marca 110 goles en total', goal: 110, get: s => s.g || 0 },
  { id: 'goal200', n: 'Marca 200 goles en total', goal: 200, get: s => s.g || 0 },
  { id: 'card3', n: 'Usa 4 comodines', goal: 4, get: s => s.cu || 0 },
  { id: 'card5', n: 'Usa 7 comodines', goal: 7, get: s => s.cu || 0 },
  { id: 'card10', n: 'Usa 12 comodines', goal: 12, get: s => s.cu || 0 },
  { id: 'card20', n: 'Usa 22 comodines', goal: 22, get: s => s.cu || 0 },
  { id: 'card35', n: 'Usa 35 comodines', goal: 35, get: s => s.cu || 0 },
  { id: 'cs1', n: 'Deja tu portería a cero en 2 partidos', goal: 2, get: s => s.cs || 0 },
  { id: 'cs3', n: 'Deja tu portería a cero en 3 partidos', goal: 3, get: s => s.cs || 0 },
  { id: 'cs5', n: 'Deja tu portería a cero en 5 partidos', goal: 5, get: s => s.cs || 0 },
  { id: 'cs8', n: 'Deja tu portería a cero en 8 partidos', goal: 8, get: s => s.cs || 0 },
  { id: 'streak2', n: 'Gana 2 partidos seguidos', goal: 2, get: s => s.bs || 0 },
  { id: 'streak3', n: 'Gana 3 partidos seguidos', goal: 3, get: s => s.bs || 0 },
  { id: 'streak4', n: 'Gana 4 partidos seguidos', goal: 4, get: s => s.bs || 0 },
  { id: 'streak5', n: 'Gana 5 partidos seguidos', goal: 5, get: s => s.bs || 0 },
  { id: 'gm3', n: 'Marca 3 goles en un solo partido', goal: 3, get: s => s.gm || 0 },
  { id: 'gm4', n: 'Marca 4 goles en un solo partido', goal: 4, get: s => s.gm || 0 },
  { id: 'cm2', n: 'Usa 2 comodines en un mismo partido', goal: 2, get: s => s.cm || 0 },
  { id: 'cm3', n: 'Usa 3 comodines en un mismo partido', goal: 3, get: s => s.cm || 0 },
  { id: 'cm4', n: 'Usa 4 comodines en un mismo partido', goal: 4, get: s => s.cm || 0 },
  { id: 'field1', n: 'Gana 2 partidos en campos especiales', goal: 2, get: s => s.fw || 0 },
  { id: 'field3', n: 'Gana 3 partidos en campos especiales', goal: 3, get: s => s.fw || 0 },
  { id: 'field5', n: 'Gana 5 partidos en campos especiales', goal: 5, get: s => s.fw || 0 },
  { id: 'field10', n: 'Gana 10 partidos en campos especiales', goal: 10, get: s => s.fw || 0 },
  { id: 'lw1', n: 'Gana 2 partidos de liga', goal: 2, get: s => s.lw || 0 },
  { id: 'lw3', n: 'Gana 3 partidos de liga', goal: 3, get: s => s.lw || 0 },
  { id: 'lw5', n: 'Gana 5 partidos de liga', goal: 5, get: s => s.lw || 0 },
  { id: 'lg1', n: 'Gana 1 ligas', goal: 1, get: s => s.lg || 0 },
  { id: 'lg2', n: 'Gana 2 ligas', goal: 2, get: s => s.lg || 0 },
  { id: 'tour1', n: 'Gana 1 torneos', goal: 1, get: s => s.ti || 0 },
  { id: 'tour2', n: 'Gana 2 torneos', goal: 2, get: s => s.ti || 0 },
  { id: 'tour3', n: 'Gana 3 torneos', goal: 3, get: s => s.ti || 0 },
  { id: 'pen2', n: 'Mete 2 penaltis en una tanda', goal: 2, get: s => s.pen || 0 },
  { id: 'pen3', n: 'Mete 3 penaltis en una tanda', goal: 3, get: s => s.pen || 0 },
  { id: 'pen4', n: 'Mete 4 penaltis en una tanda', goal: 4, get: s => s.pen || 0 },
  { id: 'pw1', n: 'Gana 1 tandas de penaltis', goal: 1, get: s => s.pw || 0 },
  { id: 'pw2', n: 'Gana 2 tandas de penaltis', goal: 2, get: s => s.pw || 0 },
  { id: 'pw3', n: 'Gana 3 tandas de penaltis', goal: 3, get: s => s.pw || 0 },
  { id: 'af1', n: 'Gana 2 amistosos', goal: 2, get: s => s.af || 0 },
  { id: 'af3', n: 'Gana 3 amistosos', goal: 3, get: s => s.af || 0 },
  { id: 'af6', n: 'Gana 6 amistosos', goal: 6, get: s => s.af || 0 },
  { id: 'dr1', n: 'Empata 2 partidos', goal: 2, get: s => s.dr || 0 },
  { id: 'dr3', n: 'Empata 3 partidos', goal: 3, get: s => s.dr || 0 },
  { id: 'diff2', n: 'Gana un partido por 2 o más goles de diferencia', goal: 1, get: s => s.diff >= 2 ? 1 : 0 },
  { id: 'diff3', n: 'Gana un partido por 3 o más goles de diferencia', goal: 1, get: s => s.diff >= 3 ? 1 : 0 },
  { id: 'diff4', n: 'Gana un partido por 4 o más goles de diferencia', goal: 1, get: s => s.diff >= 4 ? 1 : 0 },
  { id: 'king3', n: 'Rey de la pista: gana 3 partidos seguidos', goal: 3, get: s => s.kb || 0 },
  { id: 'king6', n: 'Rey de la pista: gana 6 partidos seguidos', goal: 6, get: s => s.kb || 0 },
  { id: 'king10', n: 'Rey de la pista: gana 10 partidos seguidos', goal: 10, get: s => s.kb || 0 },
  { id: 'hard1', n: 'Gana un amistoso en la dificultad máxima', goal: 1, get: s => s.dh || 0 },
  { id: 'modes2', n: 'Juega 2 modos distintos: torneo, liga, amistoso o penaltis', goal: 2, get: () => ['torneo', 'liga', 'amistoso', 'pens'].filter(m => PROG.modes[m]).length },
  { id: 'modes3', n: 'Juega 3 modos distintos: torneo, liga, amistoso o penaltis', goal: 3, get: () => ['torneo', 'liga', 'amistoso', 'pens'].filter(m => PROG.modes[m]).length },
  { id: 'modes4', n: 'Juega los 4 modos: torneo, liga, amistoso y penaltis', goal: 4, get: () => ['torneo', 'liga', 'amistoso', 'pens'].filter(m => PROG.modes[m]).length },
  { id: 'teams3', n: 'Juega con 3 equipos distintos', goal: 3, get: () => Object.keys(PROG.teams).length },
  { id: 'teams5', n: 'Juega con 5 equipos distintos', goal: 5, get: () => Object.keys(PROG.teams).length },
  { id: 'teams8', n: 'Juega con 8 equipos distintos', goal: 8, get: () => Object.keys(PROG.teams).length },
  { id: 'teams12', n: 'Juega con 12 equipos distintos', goal: 12, get: () => Object.keys(PROG.teams).length },
  { id: 'pts50', n: 'Consigue 80 puntos', goal: 80, get: () => PROG.pts || 0 },
  { id: 'pts150', n: 'Consigue 200 puntos', goal: 200, get: () => PROG.pts || 0 },
  { id: 'pts300', n: 'Consigue 350 puntos', goal: 350, get: () => PROG.pts || 0 },
  { id: 'pts500', n: 'Consigue 500 puntos', goal: 500, get: () => PROG.pts || 0 },
];
const PROG_LADDER = (() => {
  const lists = {
    team: Object.keys(COUNTRIES).filter(c => !COUNTRIES[c].custom && !PROG_BASE_TEAMS.includes(c)),
    card: progByPrice(CARDS, CARD_KEYS).slice(PROG_N_CARD),
    perk: progByPrice(PERKS, Object.keys(PERKS)).slice(PROG_N_PERK),
    ab: progByPrice(ABILITIES, Object.keys(ABILITIES)).filter(k => !PROG_BASE_AB.includes(k)),
    field: Object.keys(FIELDS).filter(k => !PROG_BASE_FIELDS.includes(k)),
    ball: BALL_KEYS.filter(k => !PROG_BASE_BALLS.includes(k)),
  };
  const all = [];
  Object.keys(lists).forEach((t, ti) => lists[t].forEach((k, j) => all.push({ t, k, o: (j + 0.5) / lists[t].length + ti * 1e-4 })));
  all.sort((a, b) => a.o - b.o);
  /* algunos desbloqueos se consiguen con retos en vez de con puntos: se reservan repartidos por la lista */
  PROG_CH.forEach((c, k) => { let i = Math.floor(2 + k * (all.length - 6) / PROG_CH.length); while (all[i] && all[i].ch) i++; const e = all[i]; if (e) { e.ch = c.id; c.reward = e; } });
  let n = 0; all.forEach(e => { if (!e.ch) { n++; e.cost = Math.round(30 * n + 0.2 * n * n); } });
  return all;
})();
const PROG_IDX = {}; PROG_LADDER.forEach(e => { PROG_IDX[e.t + ':' + e.k] = e; });
const PROG_PTS = PROG_LADDER.filter(e => !e.ch);
const progN = () => PROG_PTS.filter(e => e.cost <= PROG.pts).length;
const progDone = e => e.ch ? !!PROG.ch[e.ch] : e.cost <= PROG.pts;
const progHint = (t, k) => { const e = PROG_IDX[t + ':' + k]; if (!e) return '';
  if (e.ch) { const c = PROG_CH.find(x => x.id === e.ch); if (!c) return ''; const v = Math.min(c.goal, c.get(PROG.st)); return '🎯 Se consigue completando un reto:<br><b>' + c.n + '</b><br><em>Progreso: ' + v + ' / ' + c.goal + '</em>'; }
  return '⭐ Se desbloquea con puntos:<br><b>' + e.cost + ' puntos</b><br><em>Tienes ' + PROG.pts + ' · te faltan ' + Math.max(0, e.cost - PROG.pts) + '</em><br>Gana puntos jugando partidos, ganando y probando modos.'; };
function progReset() { Object.keys(PROG).forEach(k => delete PROG[k]); Object.assign(PROG, { mode: 'normal', pts: 0, seen: 0, modes: {}, teams: {}, ch: {}, st: {} }); PROG_PEND = []; PROG_LAST = 0; PROG_CHDONE = []; progSave(); }
const progLockTxt = (t, k) => { const e = PROG_IDX[t + ':' + k]; return e && e.ch ? '🔒 RETO' : '🔒 ' + progCost(t, k) + ' pts'; };
const progAll = () => PROG.mode === 'all';
/* ¿puede usarlo el jugador? (la CPU rival no pasa por aquí) */
function progOK(t, k) { if (progAll()) return true; const e = PROG_IDX[t + ':' + k]; return !e || progDone(e); }
const progCost = (t, k) => (PROG_IDX[t + ':' + k] || { cost: 0 }).cost || 0;
const progKeys = (t, keys) => keys.filter(k => progOK(t, k));
const PROG_CAT = { team: ['🏳️', 'Equipo'], card: ['🃏', 'Comodín'], perk: ['🏅', 'Reliquia'], ab: ['🧩', 'Item'], field: ['🏟️', 'Campo'], ball: ['⚽', 'Balón'] };
function progInfo(t, k) {
  if (t === 'mode') return { ico: '🛠', n: 'MODO SECRETO: Crear mi equipo', d: 'Ya puedes crear tu propio equipo.' };
  if (t === 'team') return { ico: '', n: COUNTRIES[k].n, flag: k };
  if (t === 'card') return { ico: (typeof ART !== 'undefined' && ART[k]) || '🃏', art: typeof ART !== 'undefined' && !!ART[k], n: CARDS[k].n, d: CARDS[k].d(1) };
  if (t === 'perk') return { ico: PERKS[k].icon, n: PERKS[k].n, d: PERKS[k].d };
  if (t === 'ab') return { ico: ABILITIES[k].icon, n: ABILITIES[k].n, d: ABILITIES[k].d };
  if (t === 'field') return { ico: FIELDS[k].icon, n: FIELDS[k].n, d: FIELDS[k].d };
  return { ico: BALLS[k].icon, n: BALLS[k].n, d: BALLS[k].d };
}

/* ---- puntos ---- */
let PROG_PEND = [], PROG_LAST = 0;
function progAdd(n) {
  if (progAll() || PROG.mode == null || n <= 0) return 0;
  const before = progN();
  PROG.pts += n; PROG_LAST += n;
  const after = progN();
  if (after > before) PROG_PEND.push(...PROG_PTS.slice(before, after));
  PROG.seen = after; progSave(); return n;
}
let PROG_CHDONE = [];
/* 100% de lo desbloqueable (equipos, comodines, items, reliquias, campos y balones) ⇒ ya se puede crear el equipo propio */
const progHundred = () => typeof progTotals === 'function' && progTotals().pct >= 100;
const progSecret = () => progAll() || (PROG_CH.length > 0 && PROG_CH.every(c => PROG.ch[c.id])) || progHundred();
/* celebración del 100%: copa, confeti y aviso del modo secreto (una sola vez) */
function progCelebrate() {
  if (progAll() || PROG.mode == null || PROG.cel || !progHundred() || document.getElementById('unlock') || document.getElementById('hund')) return false;
  PROG.cel = 1; PROG.sec = 1; progSave();
  const cols = ['#c6ff3d', '#35e0ff', '#ffd166', '#ff4d6d', '#fff', '#b79cff'];
  const conf = Array.from({ length: 70 }, () => `<i style="left:${Math.random() * 100}%;background:${cols[Math.floor(Math.random() * cols.length)]};animation-duration:${2.4 + Math.random() * 2.6}s;animation-delay:${-Math.random() * 4}s;transform:rotate(${Math.floor(Math.random() * 360)}deg)"></i>`).join('');
  const ov = document.createElement('div'); ov.className = 'overlay champov'; ov.id = 'hund';
  ov.innerHTML = `<div class="conf">${conf}</div><div class="res champ hund-box"><div class="ch-cup hund-cup">🏆</div><h1>¡100% DESBLOQUEADO!</h1>
    <p class="hund-t">Has desbloqueado <b>TODO</b>: equipos, comodines, items, reliquias, campos y balones.</p>
    <div class="hund-new">🛠 <b>NUEVO MODO SECRETO</b><br>Ya puedes <b>CREAR TU PROPIO EQUIPO</b></div>
    <div class="hund-btns"><button class="btn huge gold" data-a="hundgo">🛠 CREAR MI EQUIPO</button><button class="btn ghost" data-a="hundok">Seguir</button></div></div>`;
  document.body.appendChild(ov);
  try { sfx.win(); setTimeout(() => sfx.combo(4), 350); setTimeout(() => sfx.win(), 900); } catch (e) { /* nada */ }
  return true;
}
function progCheck() {
  PROG_CH.forEach(c => { if (!PROG.ch[c.id] && c.get(PROG.st) >= c.goal) { PROG.ch[c.id] = 1; PROG_CHDONE.push(c.n); if (c.reward) PROG_PEND.push(c.reward); } });
  if (!PROG.sec && PROG_CH.every(c => PROG.ch[c.id])) { PROG.sec = 1; PROG_PEND.push({ t: 'mode', k: 'mkteam' }); }
  progSave();
}
function progMatchEnd(o) {
  if (!o.kind || progAll() || PROG.mode == null) return 0;
  const run = o.kind === 'torneo' || o.kind === 'liga' || o.kind === 'rey', s = PROG.st;
  if (o.kind === 'rey' && o.win) s.kb = Math.max(s.kb || 0, o.streak || 0);
  let n = run ? 5 : 3;
  n += o.win ? (run ? 8 : 4) : o.draw ? 3 : 0;
  n += Math.min(6, o.goals || 0);
  if (o.kind !== 'pens' && !o.conceded) n += 3;
  if (!PROG.modes[o.kind]) { PROG.modes[o.kind] = 1; n += 15; }
  s.m = (s.m || 0) + 1; s.g = (s.g || 0) + (o.goals || 0); s.gm = Math.max(s.gm || 0, o.goals || 0); s.cu = (s.cu || 0) + (o.used || 0); s.cm = Math.max(s.cm || 0, o.used || 0);
  if (o.kind === 'pens') s.pen = Math.max(s.pen || 0, o.goals || 0);
  if (o.kind !== 'pens' && !o.conceded) s.cs = (s.cs || 0) + 1;
  if (o.win) {
    s.w = (s.w || 0) + 1; s.streak = (s.streak || 0) + 1; s.bs = Math.max(s.bs || 0, s.streak); s.diff = Math.max(s.diff || 0, (o.goals || 0) - (o.conceded || 0));
    if (o.field && o.field !== 'normal') s.fw = (s.fw || 0) + 1;
    if (o.kind === 'liga') s.lw = (s.lw || 0) + 1;
    if (o.kind === 'amistoso' && o.hard) s.dh = (s.dh || 0) + 1;
    if (o.kind === 'pens') s.pw = (s.pw || 0) + 1;
    if (o.kind === 'amistoso') s.af = (s.af || 0) + 1;
  } else { s.streak = 0; if (o.draw) s.dr = (s.dr || 0) + 1; }
  const r = progAdd(n); progCheck(); return r;
}
function progTitle() { PROG.st.ti = (PROG.st.ti || 0) + 1; progAdd(40); progCheck(); }
function progLeagueEnd(first) { if (first) PROG.st.lg = (PROG.st.lg || 0) + 1; progAdd(first ? 60 : 15); progCheck(); }
function progTeamFirst(code) { if (!code || PROG.teams[code]) return 0; PROG.teams[code] = 1; return progAdd(4); }
function progNext() { return PROG_PTS.find(e => e.cost > PROG.pts) || null; }

/* ---- animación de desbloqueo ---- */
function progFlush() {
  const gain = PROG_LAST; PROG_LAST = 0;
  if (document.getElementById('unlock')) return;
  if (!PROG_PEND.length) { if (gain && typeof toast === 'function') toast('⭐ +' + gain + ' puntos · total ' + PROG.pts); progCelebrate(); return; }
  const list = PROG_PEND.splice(0, PROG_PEND.length);
  const chd = PROG_CHDONE; PROG_CHDONE = [];
  const ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'unlock';
  ov.innerHTML = `<div class="ul-box"><div class="ul-spark"></div><h2>🔓 ¡DESBLOQUEADO${list.length > 1 ? 'S' : ''}!</h2>
    <div class="ul-gain">${chd.length ? '🎯 Reto completado: <b>' + chd.join(' · ') + '</b><br>' : ''}${gain ? '⭐ +' + gain + ' puntos · total <b>' + PROG.pts + '</b>' : ''}</div>
    <div class="ul-grid">${list.map((e, i) => { const f = progInfo(e.t, e.k); return `<div class="ul-tile" data-tip="${encodeURIComponent((f.d || ''))}" data-tn="${encodeURIComponent(f.n)}" data-ti="${encodeURIComponent(PROG_CAT[e.t][0] + ' ' + PROG_CAT[e.t][1])}" style="--d:${0.25 + i * 0.35}s"><div class="ul-q">?</div><div class="ul-rev"><div class="ul-ico">${f.flag ? flagSVG(f.flag) : f.ico}</div><b>${f.n}</b><small>${PROG_CAT[e.t][0]} ${PROG_CAT[e.t][1]}</small></div></div>`; }).join('')}</div>
    <button class="btn big" data-a="unlockok">¡GENIAL!</button></div><div id="ul-tip" class="hidden"></div>`;
  document.body.appendChild(ov);
  { const tp = ov.querySelector('#ul-tip'); ov.querySelectorAll('.ul-tile').forEach(t => {
    t.addEventListener('mouseenter', () => { const d = decodeURIComponent(t.dataset.tip); tp.innerHTML = '<small>' + decodeURIComponent(t.dataset.ti) + '</small><b>' + decodeURIComponent(t.dataset.tn) + '</b>' + (d ? '<span>' + d + '</span>' : ''); tp.classList.remove('hidden'); });
    t.addEventListener('mousemove', e => { const w = tp.offsetWidth, h = tp.offsetHeight; tp.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, e.clientX - w / 2)) + 'px'; tp.style.top = Math.max(8, e.clientY - h - 16 < 8 ? e.clientY + 22 : e.clientY - h - 16) + 'px'; });
    t.addEventListener('mouseleave', () => tp.classList.add('hidden'));
  }); }
  try { sfx.win(); setTimeout(() => sfx.combo(4), 400); } catch (e) { /* nada */ }
}
