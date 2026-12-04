/* ===================== ESTADÍSTICAS Y TROFEOS ===================== */
const STD_KEY = 'capcup_stats_v1';
const ST_KINDS = { torneo: ['⚔️', 'Torneo'], liga: ['🏆', 'Liga'], rey: ['👑', 'Rey de la pista'], amistoso: ['🤝', 'Amistoso'], pens: ['🥅', 'Penaltis'], versus: ['👥', '2 jugadores'] };
const stBlank = () => ({ v: 1, since: Date.now(), tot: { m: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, cs: 0, cards: 0, money: 0 }, kind: {}, teams: {}, opp: {}, fields: {}, balls: {}, trophy: { torneo: 0, liga: 0, ligaPod: 0, rey: 0 }, tlog: [], rec: { bigW: null, bigL: null, maxG: null, streak: 0, cur: 0, maxL: 0, curL: 0, kingBest: 0, bestTour: 0 }, last: [] });
let STD = stBlank();
try { const o = JSON.parse(localStorage.getItem(STD_KEY) || 'null'); if (o && o.v === 1) STD = Object.assign(stBlank(), o); } catch (e) { /* nada */ }
const stSave = () => { try { localStorage.setItem(STD_KEY, JSON.stringify(STD)); } catch (e) { /* nada */ } };
const stName = c => (typeof COUNTRIES !== 'undefined' && COUNTRIES[c] && COUNTRIES[c].n) || c || '?';
const stRow = (o, k) => o[k] || (o[k] = { m: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 });
function stAdd(r, res, gf, ga) { r.m++; r[res]++; r.gf += gf; r.ga += ga; }

/* se llama al acabar cada partido: o = {kind, me, opp, gf, ga, res:'w'|'d'|'l', cards, money, field, ball, nb} */
function statsMatch(o) {
  const S = STD, t = S.tot;
  stAdd(stRow(S.kind, o.kind), o.res, o.gf, o.ga);
  if (o.kind !== 'versus') {
    t.m++; t[o.res]++; t.gf += o.gf; t.ga += o.ga; if (!o.ga) t.cs++; t.cards += o.cards || 0; t.money += o.money || 0;
    if (o.me) stAdd(stRow(S.teams, o.me), o.res, o.gf, o.ga);
    if (o.opp) stAdd(stRow(S.opp, o.opp), o.res, o.gf, o.ga);
    if (o.field) S.fields[o.field] = (S.fields[o.field] || 0) + 1;
    if (o.ball) S.balls[o.ball] = (S.balls[o.ball] || 0) + 1;
    const r = S.rec, d = o.gf - o.ga;
    if (o.res === 'w') { r.cur++; r.streak = Math.max(r.streak, r.cur); r.curL = 0; if (!r.bigW || d > r.bigW.d) r.bigW = { d, gf: o.gf, ga: o.ga, opp: o.opp, me: o.me }; }
    else if (o.res === 'l') { r.curL++; r.maxL = Math.max(r.maxL, r.curL); r.cur = 0; if (!r.bigL || d < r.bigL.d) r.bigL = { d, gf: o.gf, ga: o.ga, opp: o.opp, me: o.me }; }
    else { r.cur = 0; r.curL = 0; }
    if (!r.maxG || o.gf > r.maxG.gf) r.maxG = { gf: o.gf, ga: o.ga, opp: o.opp, me: o.me };
  }
  S.last.unshift({ t: Date.now(), kind: o.kind, me: o.me, opp: o.opp, gf: o.gf, ga: o.ga, res: o.res }); S.last.length = Math.min(S.last.length, 15);
  stSave();
}
function statsTrophy(type, code, extra) {   // type: torneo | liga | ligaPod | rey
  STD.trophy[type] = (STD.trophy[type] || 0) + 1;
  STD.tlog.unshift({ t: Date.now(), type, code, x: extra || '' }); STD.tlog.length = Math.min(STD.tlog.length, 40);
  stSave();
}
function statsKing(n) { if (n > STD.rec.kingBest) { STD.rec.kingBest = n; stSave(); } }

/* ---------- pantalla ---------- */
function stPct(a, b) { return b ? Math.round(a / b * 100) + '%' : '—'; }
function stTeamRows(obj, n, byWins) {
  return Object.keys(obj).sort((a, b) => (byWins ? obj[b].w - obj[a].w : 0) || obj[b].m - obj[a].m || stName(a).localeCompare(stName(b))).slice(0, n).map(c => {
    const r = obj[c];
    return `<div class="st-team"><span class="st-fl">${typeof COUNTRIES !== 'undefined' && COUNTRIES[c] ? flagSVG(c, 'sm') : ''}</span><b>${stName(c)}</b><span class="st-m">⚽ ${r.m}</span><span class="st-wdl"><i class="w">${r.w}</i><i class="d">${r.d}</i><i class="l">${r.l}</i></span><span class="st-g">${r.gf}–${r.ga}</span></div>`;
  }).join('') || '<div class="st-empty">Aún no hay datos</div>';
}
function stFav(obj, icons) { const k = Object.keys(obj).sort((a, b) => obj[b] - obj[a])[0]; return k ? `${icons[k] ? icons[k].icon + ' ' : ''}${icons[k] ? icons[k].n : k} <small>(${obj[k]})</small>` : '—'; }
function renderStats() {
  const S = STD, t = S.tot, r = S.rec, dif = t.gf - t.ga;
  const tile = (ico, lab, val, cls = '') => `<div class="st-tile ${cls}"><i>${ico}</i><b>${val}</b><span>${lab}</span></div>`;
  const rec = (lab, v) => `<div class="st-rec"><span>${lab}</span><b>${v}</b></div>`;
  const sc = o => o ? `${o.gf}–${o.ga} ${o.opp ? 'vs ' + stName(o.opp) : ''}` : '—';
  const trophyBig = (ico, lab, n) => `<div class="st-tr ${n ? 'on' : ''}"><i>${ico}</i><b>${n}</b><span>${lab}</span></div>`;
  const tn = { torneo: ['⚔️', 'Torneo'], liga: ['🏆', 'Liga'], ligaPod: ['🥈', 'Podio de liga'], rey: ['👑', 'Rey de la pista'] };
  const log = S.tlog.length ? S.tlog.map(x => `<div class="st-log"><span>${tn[x.type][0]}</span><b>${tn[x.type][1]}${x.x ? ' · ' + x.x : ''}</b><em>${stName(x.code)}</em><small>${new Date(x.t).toLocaleDateString()}</small></div>`).join('') : '<div class="st-empty">Todavía no has ganado ningún trofeo. ¡A por el primero!</div>';
  const kinds = Object.keys(ST_KINDS).filter(k => S.kind[k]).map(k => { const q = S.kind[k]; return `<div class="st-kind"><span>${ST_KINDS[k][0]} ${ST_KINDS[k][1]}</span><b>${q.m}</b><i class="w">${q.w}</i><i class="d">${q.d}</i><i class="l">${q.l}</i><em>${q.gf}–${q.ga}</em></div>`; }).join('') || '<div class="st-empty">Aún no hay datos</div>';
  const last = S.last.length ? S.last.map(x => `<div class="st-last ${x.res}"><b>${x.res === 'w' ? 'V' : x.res === 'd' ? 'E' : 'D'}</b><span>${ST_KINDS[x.kind] ? ST_KINDS[x.kind][0] : ''} ${stName(x.me)} <em>${x.gf}–${x.ga}</em> ${stName(x.opp)}</span></div>`).join('') : '<div class="st-empty">Aún no hay partidos</div>';
  const since = new Date(S.since).toLocaleDateString();
  return `<div class="screen statsc"><div class="p-head"><button class="btn ghost mini" data-a="title">← Menú</button><h2>📊 ESTADÍSTICAS</h2><span></span></div>
    <div class="st-body">
      <div class="st-hint">Contando desde el ${since} · no incluye el laboratorio ni los partidos de 2 jugadores en los totales</div>
      <h3>⚽ Resumen</h3>
      <div class="st-tiles">${tile('🎮', 'Partidos', t.m)}${tile('✅', 'Victorias', t.w, 'w')}${tile('🤝', 'Empates', t.d, 'd')}${tile('❌', 'Derrotas', t.l, 'l')}${tile('📈', '% victorias', stPct(t.w, t.m))}${tile('🥅', 'Goles a favor', t.gf)}${tile('🧱', 'Goles en contra', t.ga)}${tile('➕', 'Diferencia', (dif > 0 ? '+' : '') + dif)}${tile('🧤', 'Porterías a cero', t.cs)}${tile('🎯', 'Goles por partido', t.m ? (t.gf / t.m).toFixed(1) : '—')}${tile('🃏', 'Comodines usados', t.cards)}${tile('💰', 'Dinero ganado', '$' + t.money)}</div>
      <h3>🏆 Trofeos</h3>
      <div class="st-trs">${trophyBig('⚔️', 'Torneos', S.trophy.torneo)}${trophyBig('🏆', 'Ligas', S.trophy.liga)}${trophyBig('🥈', 'Podios de liga', S.trophy.ligaPod)}${trophyBig('👑', 'Récord Rey de la pista', r.kingBest || getKing())}</div>
      <div class="st-logs">${log}</div>
      <div class="st-cols">
        <section><h3>📋 Por modo de juego</h3><div class="st-kinds"><div class="st-kind hd"><span></span><b>PJ</b><i>V</i><i>E</i><i>D</i><em>GF–GC</em></div>${kinds}</div>
          <h3>🔥 Récords</h3>${rec('Mejor racha de victorias', r.streak)}${rec('Racha actual', r.cur)}${rec('Peor racha de derrotas', r.maxL)}${rec('Mayor victoria', sc(r.bigW))}${rec('Peor derrota', sc(r.bigL))}${rec('Más goles en un partido', sc(r.maxG))}${rec('Campo favorito', stFav(S.fields, FIELDS))}${rec('Balón favorito', stFav(S.balls, BALLS))}</section>
        <section><h3>🌍 Equipos con los que más has jugado</h3>${stTeamRows(S.teams, 8)}<h3>⚔️ Rivales más enfrentados</h3>${stTeamRows(S.opp, 8)}<h3>🕒 Últimos partidos</h3>${last}</section>
      </div>
      <div class="st-foot"><button class="btn mini ghost" data-a="streset">🗑️ Borrar estadísticas</button></div>
    </div></div>`;
}
