// Onderdelen – Amadeus Aquamarijn. Versie 0.6.3 (0.6.2 + knop 'Stuur naar Yuki' (export van bewaarde keuzes, alleen lezen); 0.6.2 = 0.6.1 + knop 'Zet als app op je telefoon' op Start; 0.6.1 = 0.6.0 + beschrijving naast het nummer bij Geen match; 0.6.0 = 0.5.0 + OK en getypt nummer bewaren voor later nalopen bij Matching, alleen in localStorage; 0.5.0 = 0.4.0 + gedrukte onderdeelregels onder elke boekpagina; 0.4.0 = 0.3.0 + home-zoeken, fotomuur, matching in tegels/één item per keer, Deutz-index zonder open kruisverwijzing): Sisu- en Deutz-catalogus, boek + index, zoekbare inventarisfoto's, matchingmenu (PROEF: kandidaten, niets gekoppeld, geen voorraad).
const VERSION = '0.6.4';
const $main = document.getElementById('main');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const enc = encodeURIComponent;
let BOOK, PARTS, INV, DZ, DZP, INVR, MT, VRJ; let DZX = [], DZIS = [];

const MACHINES = [
  { id: 'sisu', name: 'Sisu', ico: '⚙️', loaded: true },
  { id: 'deutz', name: 'Deutz', ico: '🔩', loaded: true, pagesLoaded: true },
];

async function load() {
  const j = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
  let R;
  [BOOK, PARTS, INV, DZ, DZP, R, MT, VRJ] = await Promise.all([j('data/sisu/sisu-book.json'), j('data/sisu/sisu-parts.json'), j('data/inventaris.json'), j('data/deutz/deutz-book.json'), j('data/deutz/deutz-parts.json'), j('data/inventaris-records.json'), j('data/matching-trial.json'), j('data/voorraad.json').catch(() => null)]);
  INVR = {}; R.records.forEach((r) => { INVR[r.photo] = r; }); MT = MT.items;
  if (VRJ && Array.isArray(VRJ.items)) vrInit(VRJ); else VRERR = 'data/voorraad.json kon niet geladen worden.';
  await loadIndexes(); buildSeq();
}

const dzView = (p) => 'data/deutz-pages/view/' + enc(p), dzZoom = (p) => 'data/deutz-pages/zoom/' + enc(p), dzThumb = (p) => 'data/deutz-pages/thumb/' + enc(p);
const viewImg = (photo) => 'data/sisu-pages/view/' + photo;
const fullImg = (photo) => 'data/sisu-pages/full/' + photo;
const top = (title, sub, back) => '<header class="top">' + (back ? '<a class="iconbtn back" href="' + back + '" aria-label="Terug" style="display:flex;align-items:center;justify-content:center;text-decoration:none">←</a>' : '') +
  '<h1>' + title + (sub ? '<div class="shipname">' + sub + '</div>' : '') + '</h1></header>';
const reviewTag = '<span class="tag review">needs_review · nog niet gecontroleerd</span>';
const pageLabel = (p) => p.page_code ? 'pagina ' + esc(p.page_code) : 'geen paginacode gedrukt';
const sheetLabel = (sh) => sh.sheets_total > 1 ? 'Blad ' + sh.sheet_nr + ' van ' + sh.sheets_total + (sh.pos_range ? ' · pos ' + sh.pos_range[0] + '–' + sh.pos_range[1] : '') : 'Eén blad';
const allSecRows = () => BOOK.sections.flatMap((s) => s.sheets.flatMap((sh) => sh.rows));

// --- v0.6.0 Matching: "bewaard voor controle". Rio zet een OK of een zelf getypt nummer in een bewaarde stand; nalopen gebeurt later, na de hele lijst.
// Bewaren schrijft ALLEEN naar localStorage (eigen sleutel, los van de controlekeuzes en van inventaris.json). Het start geen controle, zoekactie of match,
// koppelt niets, wijzigt de groep van het item niet en telt niet als voorraad aan boord.
const RECHECK_KEY = 'onderdelen.match-recheck.v1';
const recheckAll = () => { try { const o = JSON.parse(localStorage.getItem(RECHECK_KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
const recheckSave = (all) => { try { localStorage.setItem(RECHECK_KEY, JSON.stringify(all)); return true; } catch (e) { return false; } };
const RC_FLAGS = { saved_for_recheck: true, confirmed: false, is_inventory_match: false, counts_as_stock: false };
const rcWhen = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }); };
// v0.6.1: bij Geen match mag Rio een nummer EN/OF een beschrijving bewaren. Beschrijving staat naast het nummer in dezelfde 'typed' ({number, description, at}).
// Een oude 0.6.0-opslag heeft alleen 'number' en blijft leesbaar (beschrijving = '').
const rcNum = (t) => t && typeof t.number === 'string' ? t.number.trim() : '';
const rcDesc = (t) => t && typeof t.description === 'string' ? t.description.trim() : '';
const rcTypedLines = (t) => (rcNum(t) ? '<span class="rcline"><small>Nummer:</small> ' + esc(rcNum(t)) + '</span>' : '') + (rcDesc(t) ? '<span class="rcline"><small>Beschrijving:</small> ' + esc(rcDesc(t)) + '</span>' : '');
const rcSavedBadge = (id) => { const r = recheckAll()[id]; if (!r) return ''; if (r.typed && (rcNum(r.typed) || rcDesc(r.typed))) return ' · ✎ ' + esc([rcNum(r.typed), rcDesc(r.typed)].filter(Boolean).join(' – ')); return r.ok ? ' · ✓ OK' : ''; };
function rcBox(x) {
  const r = recheckAll()[x.id] || {}, geen = x.group === 'geen';
  let h = '<form class="rcbox ' + (geen ? 'rc-geen' : 'rc-ok') + '" data-testid="rc-box" data-rc-id="' + esc(x.id) + '" autocomplete="off">';
  if (geen) {
    const t = r.typed; const has = !!(rcNum(t) || rcDesc(t));
    h += '<h3>✎ Wat denk je dat dit is?</h3>' +
      '<label class="rclabel" for="rc-num">Nummer dat jij denkt (nog niet gecontroleerd)</label>' +
      '<input id="rc-num" class="rcinput" data-testid="rc-input" type="text" inputmode="text" enterkeyhint="done" maxlength="40" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="bijv. 0110 0353" value="' + esc(rcNum(t)) + '">' +
      '<label class="rclabel" for="rc-desc">Beschrijving die jij denkt (nog niet gecontroleerd)</label>' +
      '<textarea id="rc-desc" class="rcinput rcdesc" data-testid="rc-desc" rows="2" maxlength="200" enterkeyhint="done" placeholder="bijv. pakking voor het oliefilter">' + esc(rcDesc(t)) + '</textarea>' +
      '<p class="rcor">Een nummer, een beschrijving of allebei. Eén van de twee is genoeg.</p>' +
      '<button class="btn big primary" type="submit" data-rc="num-save" data-testid="rc-save">' + (has ? '💾 Wijzigen – bewaar voor controle' : '💾 Bewaar voor controle') + '</button>';
    if (has) h += '<div class="rcsaved" data-testid="rc-saved" role="status"><b>Bewaard voor controle</b>' + rcTypedLines(t) + '<span>Niet bevestigd · nog niet gecontroleerd · ' + esc(rcWhen(t.at)) + '</span></div>' +
      '<button class="btn ghost" type="button" data-rc="num-clear" data-testid="rc-undo">↩ Nummer en beschrijving wissen</button>';
  } else {
    h += '<h3>✓ Klopt dit?</h3>';
    if (r.ok) h += '<div class="rcsaved" data-testid="rc-saved" role="status"><b>✓ OK bewaard voor controle</b><span>Niet bevestigd · nog niet gecontroleerd · ' + esc(rcWhen(r.ok.at)) + '</span></div>' +
      '<button class="btn big ghost" type="button" data-rc="ok-undo" data-testid="rc-undo">↩ Ongedaan maken</button>';
    else h += '<p class="rcq">Denk je dat de catalogusregel hierboven bij deze foto hoort?</p>' +
      '<button class="btn big ok" type="button" data-rc="ok-save" data-testid="rc-ok">✓ OK – bewaar voor controle</button>';
  }
  h += '<p class="rcnote" data-testid="rc-note">Wordt alleen op deze telefoon bewaard, voor later nalopen. Bewaren start nu <b>geen</b> controle, zoekactie of match. Er wordt niets gekoppeld en niets telt als voorraad aan boord.</p>' +
    '<p class="rcmsg" data-testid="rc-msg" role="alert"></p></form>';
  return h;
}
function rcList() {
  const all = recheckAll(); const ids = Object.keys(all).filter((id) => MT.some((y) => y.id === id) && (all[id].ok || all[id].typed));
  let h = '<details class="info" data-testid="rc-list"><summary>🗒 Bewaard voor controle (' + ids.length + ')</summary><div>';
  if (!ids.length) return h + '<p class="hint">Nog niets bewaard. Een OK, zelf getypt nummer of beschrijving komt hier te staan, als bewaard voor later nalopen. Niet bevestigd, niets gekoppeld, geen voorraad.</p></div></details>';
  h += '<p class="hint">Bewaard op deze telefoon, nog niet gecontroleerd. Niet bevestigd, niets gekoppeld, geen voorraad.</p><ul class="mtlist">' + ids.map((id) => { const y = MT.find((z) => z.id === id), r = all[id], bb = bigNum(INVR[y.photo] || {});
    const hasT = r.typed && (rcNum(r.typed) || rcDesc(r.typed));
    return '<li data-href="#/match/item/' + esc(id) + '"><img loading="lazy" src="data/inventaris-thumbs/' + enc(y.photo) + '" alt=""><div><b class="rclines">' + (hasT ? rcTypedLines(r.typed) : '✓ OK bewaard') + '</b><small>' + esc(id) + ' · ' + esc(GSHORT[y.group]) + (bb.n ? ' · label ' + esc(bb.n) : '') + '</small></div><span class="muted">›</span></li>'; }).join('') + '</ul></div></details>';
  return h;
}
function rcRefresh(id) { const old = document.querySelector('.rcbox[data-rc-id="' + id + '"]'); const x = MT.find((y) => y.id === id); if (!old || !x) return null; const t = document.createElement('div'); t.innerHTML = rcBox(x); const nw = t.firstElementChild; old.replaceWith(nw); return nw; }
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rc]'); if (!b || b.dataset.rc === 'num-save') return;
  const box = b.closest('.rcbox'); if (!box) return; e.preventDefault(); const id = box.dataset.rcId, all = recheckAll(), r = all[id] || {}; const a = b.dataset.rc;
  if (a === 'ok-save') r.ok = Object.assign({ at: new Date().toISOString() }, RC_FLAGS);
  else if (a === 'ok-undo') delete r.ok;
  else if (a === 'num-clear') delete r.typed;
  else return;
  if (r.ok || r.typed) all[id] = r; else delete all[id];
  const okk = recheckSave(all); const nb = rcRefresh(id);
  if (!okk && nb) nb.querySelector('.rcmsg').textContent = 'Bewaren op deze telefoon lukt niet (opslag geblokkeerd). Niets is bewaard.';
});
document.addEventListener('submit', (e) => {
  const box = e.target.closest && e.target.closest('.rcbox'); if (!box) return; e.preventDefault();
  const id = box.dataset.rcId, inp = box.querySelector('.rcinput'); if (!inp) return;
  const num = inp.value.replace(/\s+/g, ' ').trim();
  const dinp = box.querySelector('[data-testid=rc-desc]'); const desc = dinp ? dinp.value.replace(/\s+/g, ' ').trim() : '';
  const all = recheckAll(), r = all[id] || {};
  if (!num && !desc) { box.querySelector('.rcmsg').textContent = 'Vul een nummer of een beschrijving in. Er is niets bewaard.'; inp.focus(); return; }
  // Alleen localStorage. Start geen controle, zoekactie of match. Wissen gaat alleen via de wisknop.
  r.typed = Object.assign({ number: num, description: desc, at: new Date().toISOString() }, RC_FLAGS);
  if (r.ok || r.typed) all[id] = r; else delete all[id];
  const okk = recheckSave(all); const nb = rcRefresh(id);
  if (nb) { nb.querySelector('.rcmsg').textContent = okk ? '' : 'Bewaren op deze telefoon lukt niet (opslag geblokkeerd). Niets is bewaard.'; }
});

// --- v0.6.2 Start: knop "Zet als app op je telefoon". Gebruikt het installatievenster van Chrome (beforeinstallprompt) als dat er is.
// Anders toont de knop korte stappen (Android Chrome / iPhone Safari). Al geïnstalleerd (standalone of na appinstalled): de knop zegt dat.
// Verandert niets aan matching, opslag of inventarisgegevens.
let installEvt = null, installDone = false, installStepsOpen = false;
const isStandalone = () => { try { return (window.matchMedia && ['standalone', 'fullscreen', 'minimal-ui'].some((m) => window.matchMedia('(display-mode: ' + m + ')').matches)) || window.navigator.standalone === true; } catch (e) { return false; } };
const installState = () => isStandalone() || installDone ? 'installed' : installEvt ? 'prompt' : 'steps';
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installHtml() {
  const st = installState(); let h = '<div class="instbox" data-testid="install-box" data-state="' + st + '">';
  if (st === 'installed') return h + '<div class="btn big instdone" data-testid="install-installed" role="status">✓ Al geïnstalleerd op deze telefoon</div></div>';
  h += '<button class="btn big primary instbtn" type="button" data-install="go" data-testid="install-btn">📲 Zet als app op je telefoon</button>';
  if (st === 'steps' && installStepsOpen) {
    const android = '<li>Tik rechtsboven op <b>⋮</b> (menu).</li><li>Tik op <b>Toevoegen aan startscherm</b> of <b>App installeren</b>.</li><li>Bevestig met <b>Installeren</b> of <b>Toevoegen</b>.</li>';
    const ios = '<li>Tik onderin op <b>Deel</b> (vierkant met pijl omhoog).</li><li>Kies <b>Zet op beginscherm</b>.</li><li>Tik op <b>Voeg toe</b>.</li>';
    const A = '<div class="inststeps" data-testid="install-steps-android"><b>Android (Chrome)</b><ol>' + android + '</ol></div>';
    const I = '<div class="inststeps" data-testid="install-steps-ios"><b>iPhone (Safari)</b><ol>' + ios + '</ol></div>';
    h += '<div class="instpanel" data-testid="install-steps"><p class="instlead">Zo zet je hem op je beginscherm:</p>' + (isIOS() ? I + A : A + I) +
      '<button class="btn ghost small" type="button" data-install="close" data-testid="install-steps-close">Sluiten</button></div>';
  }
  return h + '</div>';
}
function installRefresh() { const old = document.querySelector('[data-testid=install-box]'); if (!old) return; const t = document.createElement('div'); t.innerHTML = installHtml(); old.replaceWith(t.firstElementChild); }
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; installStepsOpen = false; installRefresh(); });
window.addEventListener('appinstalled', () => { installEvt = null; installDone = true; installStepsOpen = false; installRefresh(); });
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-install]'); if (!b) return;
  if (b.dataset.install === 'close') { installStepsOpen = false; installRefresh(); return; }
  const st = installState();
  if (st === 'prompt') {
    const ev = installEvt; installEvt = null;
    try { await ev.prompt(); const ch = await ev.userChoice; if (ch && ch.outcome === 'accepted') installDone = true; else installStepsOpen = true; } catch (x) { installStepsOpen = true; }
    installRefresh(); return;
  }
  if (st === 'steps') { installStepsOpen = !installStepsOpen; installRefresh(); }
});

// --- v0.6.3 "Stuur naar Yuki": export van Rio's bewaarde keuzes (onderdelen.match-recheck.v1 en onderdelen.review-test.v1) als één JSON-tekst.
// ALLEEN LEZEN: leest localStorage, schrijft, wist of verandert nooit iets. Koppelt niets, telt niets als voorraad.
let RVT = null; // review-test.json (om controle-items aan een foto te koppelen); wordt bij het openen van de app geladen
fetch('data/review-test.json').then((r) => r.ok ? r.json() : null).then((j) => { RVT = j; if (/^#\/export/.test(location.hash)) route(); }).catch(() => {});
let exportBack = '#/', exportStatus = { share: '', copy: '' }, exportCache = null; // exportCache: de tekst die bij de tik is gemaakt (gedeeld/gekopieerd), zodat het tekstvak exact dezelfde tekst toont
const sendBtn = (where) => '<button class="btn big sendbtn" type="button" data-send="yuki" data-testid="send-yuki-' + where + '">📤 Stuur naar Yuki</button>';
const rawGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
function parseStored(raw) { if (raw == null) return { present: false, value: null }; try { return { present: true, value: JSON.parse(raw) }; } catch (e) { return { present: true, value: undefined, unparsed: raw }; } }
function buildExport() {
  const rawR = rawGet(RECHECK_KEY), rawV = rawGet(REVIEW_KEY);
  const pr = parseStored(rawR), pv = parseStored(rawV);
  const entries = []; let nOk = 0, nTyped = 0, nRev = 0;
  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
  if (isObj(pr.value)) {
    Object.keys(pr.value).forEach((id) => {
      const r = pr.value[id]; const y = MT.find((z) => z.id === id);
      const e = { source_key: RECHECK_KEY, item_id: id, photo: y ? y.photo : null, trial_group: y ? y.group : null };
      if (isObj(r)) { if (r.ok) { e.ok = r.ok; nOk++; } if (r.typed) { e.typed = r.typed; if (rcNum(r.typed) || rcDesc(r.typed)) nTyped++; } }
      e.saved = r; // ruwe opgeslagen waarde, ongewijzigd
      entries.push(e);
    });
  } else if (pr.present) entries.push({ source_key: RECHECK_KEY, item_id: null, photo: null, trial_group: null, saved: pr.unparsed !== undefined ? pr.unparsed : pr.value });
  const rvItems = (RVT && RVT.items) || [];
  if (isObj(pv.value)) {
    Object.keys(pv.value).forEach((id) => {
      const r = pv.value[id]; const it = rvItems.find((z) => z.id === id);
      const photo = it ? it.inventory_file : null; const y = photo ? MT.find((z) => z.photo === photo) : null;
      entries.push({ source_key: REVIEW_KEY, item_id: id, photo, trial_group: y ? y.group : null, matching_item_id: y ? y.id : null, saved: r });
      nRev++;
    });
  } else if (pv.present) { entries.push({ source_key: REVIEW_KEY, item_id: null, photo: null, trial_group: null, saved: pv.unparsed !== undefined ? pv.unparsed : pv.value }); nRev++; }
  const obj = {
    export: 'onderdelen-bewaarde-keuzes', app: 'Onderdelen – Amadeus Aquamarijn', app_version: VERSION, exported_at: new Date().toISOString(),
    note: 'Alleen gelezen uit de opslag van deze telefoon. Niets gewist of veranderd. Bewaard voor controle: niet bevestigd, niets gekoppeld, geen voorraad.',
    counts: { ok: nOk, number_or_description: nTyped, review_test: nRev, total_entries: entries.length },
    keys_present: { [RECHECK_KEY]: pr.present, [REVIEW_KEY]: pv.present },
    entries,
  };
  let line = nOk + ' OK · ' + nTyped + ' nummer/beschrijving';
  if (nRev) line += ' · ' + nRev + ' controle (test)';
  return { text: JSON.stringify(obj, null, 2), line, total: entries.length };
}
function tryShare(text) {
  if (!(navigator.share)) { exportStatus.share = 'Delen kan niet in deze browser. Gebruik Kopieer of het tekstvak.'; return; }
  try {
    const p = navigator.share({ title: 'Onderdelen – bewaarde keuzes voor Yuki', text });
    if (p && p.then) p.then(() => { exportStatus.share = 'Gedeeld.'; updateExportStatus(); }, () => { exportStatus.share = 'Delen geannuleerd of niet gelukt. De tekst staat hieronder.'; updateExportStatus(); });
  } catch (e) { exportStatus.share = 'Delen niet gelukt. De tekst staat hieronder.'; }
}
function tryCopy(text, done) {
  const fallback = () => { let ok = false; try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e) { ok = false; } return ok; };
  const fin = (ok) => { exportStatus.copy = ok ? 'Gekopieerd naar het klembord.' : 'Kopiëren lukte niet. Selecteer de tekst hieronder en kopieer zelf.'; updateExportStatus(); if (done) done(ok); };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => fin(true), () => fin(fallback()));
    else fin(fallback());
  } catch (e) { fin(fallback()); }
}
function updateExportStatus() { const el = document.querySelector('[data-testid=export-status]'); if (el) el.textContent = [exportStatus.copy, exportStatus.share].filter(Boolean).join(' '); }
function exportScreen() {
  const b = exportCache || buildExport();
  return top('📤 Stuur naar Yuki', 'Bewaarde keuzes · alleen gelezen', exportBack) +
    '<p class="expcount" data-testid="export-count"><b>' + esc(b.line) + '</b></p>' +
    '<p class="hint">Dit is de tekst om naar Yuki te sturen. Je opgeslagen keuzes blijven gewoon op deze telefoon staan; er wordt niets gewist of veranderd.</p>' +
    '<div class="row expbtns"><button class="btn big primary" type="button" data-send="copy" data-testid="export-copy">📋 Kopieer</button>' + (navigator.share ? '<button class="btn big" type="button" data-send="share" data-testid="export-share">📤 Delen…</button>' : '') + '</div>' +
    '<p class="expstatus" data-testid="export-status" role="status">' + esc([exportStatus.copy, exportStatus.share].filter(Boolean).join(' ')) + '</p>' +
    '<textarea class="exptext" data-testid="export-text" readonly spellcheck="false" aria-label="Export als JSON">' + esc(b.text) + '</textarea>' +
    '<p class="hint">Lukt kopiëren niet: tik in het vak, kies alles en kopieer.</p>';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-send]'); if (!b) return;
  const a = b.dataset.send;
  if (a === 'yuki') {
    const built = buildExport(); exportCache = built; exportStatus = { share: '', copy: '' };
    exportBack = /^#\/export/.test(location.hash) ? '#/' : (location.hash || '#/');
    tryShare(built.text); tryCopy(built.text);
    if (location.hash === '#/export') route(); else location.hash = '#/export';
    return;
  }
  const ta = document.querySelector('[data-testid=export-text]'); if (!ta) return;
  if (a === 'copy') tryCopy(ta.value);
  else if (a === 'share') { exportStatus.share = ''; tryShare(ta.value); updateExportStatus(); }
});

function placeholderJobs(machine) {
  return '<div class="card placeholder"><h2>🧰 Klussen' + (machine ? ' – ' + esc(machine) : '') + '</h2>' +
    '<p class="muted">Nog geen klussen ingesteld.</p>' +
    '<p class="hint">Later: welke klus welke nieuwe onderdelen nodig heeft, en welke klussen al nieuwe reserve aan boord hebben.</p></div>' +
    '<div class="card placeholder"><h2>🚨 Minimum aan boord (noodklussen)</h2><p class="muted">Nog niets ingesteld. Rio stelt deze minimums zelf in.</p></div>';
}

function partsTable(rows, m) {
  m = m || 'sisu'; const SRC = m === 'sisu' ? PARTS : DZP;
  if (!rows.length) return '<p class="empty">Geen regels.</p>';
  return '<table class="parts"><thead><tr><th>Pos</th><th>Bestelnr.</th><th>Omschrijving</th><th>Cat. aantal*</th></tr></thead><tbody>' +
    rows.map((i) => { const r = SRC[i]; const sub = m === 'sisu' ? r.name_fi : r.name_de;
      return '<tr data-href="#/' + m + '/onderdeel/' + i + '"><td class="pos">' + esc(r.pos) + '</td><td class="pn">' + (esc(r.part_number_printed) || '<span class="muted">—</span>') + ((VRPART[m + ':' + i] || { exact: [] }).exact.length ? ' <span class="tag vr sm" title="voorraad aan boord">✅</span>' : '') + '</td><td>' +
        (r.included_in_assembly === 'yes' ? '<span class="plus">+ </span>' : '') + (esc(r.name_en) || '<span class="muted">(geen Engelse naam gedrukt)</span>') + '<small>' + esc(sub) + (r.notes ? ' · ' + esc(r.notes) : '') + '</small></td><td>' + esc(r.qty) + '</td></tr>'; }).join('') +
    '</tbody></table><p class="hint">* Aantal in deze samenstelling volgens de catalogus. Dit is géén voorraad aan boord.</p>';
}

// Kandidaten uit de matchingproef die naar deze catalogusregel wijzen. Alleen ter info: niet bevestigd, geen voorraad.
const MT_GROUPS = {
  kandidaat: { t: 'Kandidaten', ico: '🟠', d: 'Het nummer op het label staat precies zo (of met DZ-voorvoegsel) in de catalogus. Nog niet door een tweede bot of door Rio gecontroleerd.' },
  onzeker: { t: 'Onzeker', ico: '❓', d: 'De proef vond een regel, maar zette hem terug: nummer niet goed leesbaar, alleen "vgl" geschreven, of tegengesproken door een ander label.' },
  bijna: { t: 'Bijna-matches', ico: '≈', d: 'Nummer klopt maar de naam verschilt, er staat een tweede nummer op het label, of het nummer klopt net niet (voorloopnul, V-voorvoegsel, schrijffout).' },
  geen: { t: 'Geen match', ico: '⚪', d: 'Geen catalogusregel gevonden, of geen nummer op het label. Blijft gewoon ongekoppeld.' },
};
const MT_SUBS = {
  exact: 'Exact nummer in de catalogus', dz: 'DZ-voorvoegsel weggelaten (variant)', teruggezet: 'Teruggezet na controle (onzeker gelezen)', tegengesproken: 'Tegengesproken door ander label',
  naam: 'Naam op label verschilt van catalogus', tweede: 'Tweede nummer op het label', netmis: 'Net mis (bijna-nummer)', nummer: 'Heeft een nummer, geen catalogusregel', geennummer: 'Geen nummer op het label',
};
const TRIAL_TXT = { candidate_exact: 'kandidaat – exact nummer', candidate_dz_variant: 'kandidaat – DZ-variant', unmatched: 'geen match', no_number: 'geen nummer' };
const GKEYS = ['kandidaat', 'onzeker', 'bijna', 'geen'];
const GSHORT = { kandidaat: 'Kandidaat', onzeker: 'Onzeker', bijna: 'Bijna', geen: 'Geen match' };
const trialOf = (file) => MT.find((x) => x.photo === file);

// ===== Voorraad aan boord (0.6.4): door Rio goedgekeurde voorraad uit data/voorraad.json (alleen lezen, los van inventaris.json) =====
let VR = [], VRBY = {}, VRPART = {}, VRMETA = {}, VRERR = '';
const VR_UNSURE = /reference only|probable|if first digit/i;
const digitRuns = (s) => String(s || '').match(/\d{6,}/g) || [];
function vrInit(J) {
  VRMETA = { by: J.approved_by, at: J.approved_at, source: J.source };
  const pidx = {}; [['sisu', PARTS], ['deutz', DZP]].forEach(([m, A]) => A.forEach((r, i) => { const k = norm(r.part_number_printed); if (k) (pidx[k] = pidx[k] || []).push({ m, i }); }));
  VR = J.items.map((it) => {
    const opts = [];
    String(it.catalogue_number || '').split(/\s+\/\s+|;/).flatMap((s) => s.split('|')).map((s) => s.trim()).filter(Boolean).forEach((s) => {
      const t = s.replace(/(\d) (?=\d)/g, '$1'), nums = digitRuns(t), clean = (t.match(/^\d+/) || [''])[0] || nums[0] || '', caveat = (s.match(/\(([^)]*)\)/) || [])[1] || '';
      const old = opts.find((o) => o.clean === clean && clean);
      if (old) { nums.forEach((n) => { if (!old.nums.includes(n)) old.nums.push(n); }); if (!old.caveat && caveat) { old.printed = s; old.caveat = caveat; old.unsure = VR_UNSURE.test(caveat); } return; }
      opts.push({ printed: s, clean, nums: nums.length ? nums : (clean ? [clean] : []), caveat, unsure: VR_UNSURE.test(caveat), parts: [] });
    });
    opts.forEach((o) => { const seen = {}; o.nums.forEach((n) => (pidx[n] || []).forEach((p) => { const k = p.m + ':' + p.i; if (!seen[k]) { seen[k] = 1; o.parts.push(p); } })); });
    const x = MT.find((y) => y.id === it.id), names = String(it.catalogue_name || '').split(/\s+\/\s+/).map((s) => s.trim()).filter(Boolean);
    const e = { id: it.id, photo: x ? x.photo : 'IMG-20261122-' + it.id + '.jpg', verdict: it.final_verdict, machine: it.machine || '', page: it.page || '', name: it.catalogue_name || '', names, note: it.note || '', opts,
      exact: it.final_verdict !== 'MEERDERE' && opts.length === 1 && !opts[0].unsure };
    e.key = [e.id, e.machine, e.page, e.verdict, ...names, ...opts.flatMap((o) => [o.printed, ...o.nums])].map(norm).join('|');
    return e;
  });
  VRBY = {}; VRPART = {};
  VR.forEach((e) => { VRBY[e.id] = e; e.opts.forEach((o) => o.parts.forEach((p) => { const k = p.m + ':' + p.i; const P = VRPART[k] || (VRPART[k] = { exact: [], maybe: [] }); const L = e.exact ? P.exact : P.maybe; if (!L.includes(e)) L.push(e); })); });
}
const vrCount = (v) => VR.filter((e) => e.verdict === v).length;
const vrTag = (e) => e.verdict === 'MEERDERE' ? '<span class="tag vrm" data-testid="vr-tag">✅ VOORRAAD · exact nummer onbekend</span>'
  : e.verdict === 'KANDIDAAT' ? '<span class="tag vrk" data-testid="vr-tag">✅ VOORRAAD · verdict: kandidaat</span>' : '<span class="tag vr" data-testid="vr-tag">✅ VOORRAAD · bevestigd</span>';
const vrCode = (e) => e.verdict === 'MEERDERE' ? e.opts.length + ' nummers' : e.opts.map((o) => o.printed).join(' / ') || '—';
const partOf = (p) => (p.m === 'sisu' ? PARTS : DZP)[p.i];
const vrPartLink = (p) => { const r = partOf(p); return '<a href="#/' + p.m + '/onderdeel/' + p.i + '">' + (p.m === 'sisu' ? 'Sisu' : 'Deutz') + ' ' + esc(r.page_code) + ' · pos ' + esc(r.pos || '—') + ' · ' + esc(r.name_en || r.name_de || r.name_fi) + ' ›</a>'; };
function vrRow(e) {
  return '<li data-k="' + esc(e.key) + '" data-v="' + e.verdict + '" data-href="#/voorraad/' + e.id + '" data-testid="vr-row-' + e.id + '"><img class="hthumb" loading="lazy" src="data/inventaris-thumbs/' + enc(e.photo) + '" alt="">' +
    '<span class="t"><b class="vrnum">' + esc(vrCode(e)) + '</b><span class="vrname">' + esc(e.name) + '</span><small>' + esc(e.id + ' · ' + e.machine + ' · ' + e.page) + '</small><span class="vrtags">' + vrTag(e) + '</span></span><span class="muted">›</span></li>';
}
function filterVr(inp) {
  const s = norm(inp.value), g = sessionStorage.getItem('gvr') || ''; sessionStorage.setItem('qvr', inp.value); let n = 0;
  document.querySelectorAll('[data-testid=vr-list] li').forEach((el) => { const hit = (!s || el.dataset.k.includes(s)) && (!g || el.dataset.v === g); el.classList.toggle('hide', !hit); if (hit) n++; });
  document.querySelectorAll('[data-gvr]').forEach((b) => b.classList.toggle('on', b.dataset.gvr === g));
  const c = document.querySelector('.vrcount'); if (c) c.textContent = (s || g) ? n + ' van ' + VR.length + ' getoond' + (g ? ' · ' + g.toLowerCase() : '') + (s ? ' · "' + inp.value + '"' : '') : VR.length + ' onderdelen · alles doorzoekbaar';
}
document.addEventListener('input', (e) => { const q = e.target.closest && e.target.closest('.vrq'); if (q) filterVr(q); });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-gvr]'); if (!b) return; const cur = sessionStorage.getItem('gvr') || '', v = b.dataset.gvr; if (v && v !== cur) sessionStorage.setItem('gvr', v); else sessionStorage.removeItem('gvr'); const q = document.querySelector('.vrq'); if (q) filterVr(q); });
function vrHomeCard() {
  return '<a class="card tap mcard vrhome" href="#/voorraad" style="color:inherit;text-decoration:none" data-testid="home-voorraad"><div class="ico">✅</div><div class="txt"><h2>Voorraad aan boord (' + VR.length + ')</h2><div class="muted small">' +
    vrCount('BEVESTIGD') + ' bevestigd · ' + vrCount('KANDIDAAT') + ' kandidaat · ' + vrCount('MEERDERE') + ' meerdere (exact nummer onbekend) · door Rio goedgekeurd · zoek op nummer of naam</div></div><div class="go">›</div></a>';
}
function vrBox(e) {
  return '<div class="vrbox" data-testid="vr-box"><div>' + vrTag(e) + '</div><div class="small"><b>' + esc(vrCode(e)) + '</b> · ' + esc(e.name) + '</div><div class="small muted">Door Rio goedgekeurd als voorraad · aantal aan boord onbekend</div><a class="btn small" href="#/voorraad/' + e.id + '">Open in Voorraad ›</a></div>';
}
function aboardRow(m, i) {
  const P = VRPART[m + ':' + i], dflt = '<dt>Aan boord</dt><dd><span class="muted">nog niet bekend – pas na bevestigde koppeling</span></dd>'; if (!P) return dflt;
  const ids = (L) => L.map((e) => '<a href="#/voorraad/' + e.id + '">' + e.id + '</a>').join(', ');
  return '<dt>Aan boord</dt><dd data-testid="part-aboard">' + (P.exact.length ? '<span class="tag vr">✅ VOORRAAD</span> ' + ids(P.exact) + ' <span class="muted small">· aantal onbekend</span>' : '<span class="muted">niet bevestigd</span>') +
    (P.maybe.length ? '<br><span class="small">Mogelijk voorraad (exact nummer onbekend): ' + ids(P.maybe) + '</span>' : '') + '</dd>';
}
function vrOptHtml(o, e) {
  const one = (p) => vrPartLink(p) + ' ' + (e.exact ? '<span class="tag vr sm">✅ voorraad</span>' : '<span class="tag vrm sm">mogelijk</span>');
  const links = o.parts.length ? o.parts.slice(0, 3).map(one).join('<br>') + (o.parts.length > 3 ? '<details class="xs"><summary>+' + (o.parts.length - 3) + ' andere catalogusregels met dit nummer</summary>' + o.parts.slice(3).map(one).join('<br>') + '</details>' : '') : '<small class="muted">niet in de catalogus gevonden</small>';
  return '<li class="vropt" data-testid="vr-opt"><span class="code">' + esc(o.printed) + '</span><span class="t">' + links + (o.unsure ? '<small>nummer niet zeker (zoals genoteerd)</small>' : '') + '</span></li>';
}
const NAME_WORDS = ['flange gasket', 'gasket', 'o-seal', 'o-ring', 'sealing ring', 'rubber seal', 'rubber bend', 'rubber ring', 'seal ring', 'lock nut', 'joint washer', 'compression ring', 'sliding ring', 'main bearing', 'lub pump', 'circlip', 'thermocouple', 'dichtung', 'washer', 'bearing', 'valve', 'instructions', 'pipe', 'element'];
function shortName(r) {
  const t = (r && r.label_text_as_written || '');
  let best = null; const lo = t.toLowerCase();
  NAME_WORDS.forEach((w) => { const i = lo.indexOf(w); if (i >= 0 && (!best || i < best.i || (i === best.i && w.length > best.w.length))) best = { i, w }; });
  if (best) { const w = t.substr(best.i, best.w.length); return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase().replace(/^o-/, 'O-'); }
  const seg = t.split('|').map((x) => x.trim()).find((x) => /[A-Za-z]{4,}/.test(x) && !/www|agco|parts|uoi|http|item qty|description/i.test(x) && (x.match(/\d/g) || []).length <= 3);
  return seg ? seg.slice(0, 26) : (t ? (/[A-Za-z]{3,}/.test(t) ? 'label zonder naam' : 'alleen nummer') : 'geen tekst op label');
}
function bigNum(r) {
  const segs = String((r && r.numbers_as_written) || '').split('|').map((x) => x.trim()).filter(Boolean);
  if (!segs.length) return { n: '', more: 0 };
  const good = segs.find((x) => (x.match(/\d/g) || []).length >= 6 && !/[A-UW-Z]{2,}/i.test(x.replace(/^DZ/i, ''))) || segs[0];
  return { n: good, more: segs.length - 1 };
}
const KEYS = {};
function keyed(name, arr, fn) { return KEYS[name] || (KEYS[name] = arr.map(fn)); }
function homeHits(q) {
  const s = norm(q); if (s.length < 2) return null;
  const ks = keyed('sisu', PARTS, (r) => norm(r.part_number + r.part_number_printed + r.name_en + r.name_fi + r.name_de + r.name_sv + r.page_code));
  const kd = keyed('dz', DZP, (r) => norm(r.part_number + r.part_number_printed + r.name_en + r.name_de + r.name_fr + r.name_es + r.page_code));
  const ki = keyed('inv', INV.shared, (it) => { const r = INVR[it.file] || {}; return norm(it.file + ' ' + r.label_text_as_written + ' ' + r.numbers_as_written + ' ' + r.notes); });
  const pick = (k) => k.map((x, i) => x.includes(s) ? i : -1).filter((i) => i >= 0);
  return { vr: pick(VR.map((e) => e.key)), sisu: pick(ks), dz: pick(kd), inv: pick(ki).map((i) => INV.shared[i].file) };
}
function homeResults(q) {
  const H = homeHits(q); if (!H) return q ? '<p class="hint">Typ minstens 2 tekens.</p>' : '';
  const MAX = 6; const total = H.vr.length + H.sisu.length + H.dz.length + H.inv.length;
  const pile = (ico, title, key, n, rows, more) => '<div class="card hpile" data-testid="hpile-' + key + '"><h2>' + ico + ' ' + title + ' (' + n + ')</h2>' + (n ? '<ul class="secs">' + rows + '</ul>' + (n > MAX ? '<a class="btn small" data-hmore="' + key + '">Alle ' + n + ' tonen ›</a>' : '') : '<p class="muted">Niets gevonden in deze stapel.</p>') + '</div>';
  const prow = (m, i) => { const r = (m === 'sisu' ? PARTS : DZP)[i]; return '<li data-href="#/' + m + '/onderdeel/' + i + '"><span class="code">' + (esc(r.part_number_printed) || '—') + '</span><span class="t">' + esc(r.name_en || r.name_fi || r.name_de) + '<small>' + (m === 'sisu' ? 'Sisu' : 'Deutz') + ' · ' + esc(r.page_code) + (r.pos ? ' · pos ' + esc(r.pos) : '') + ((VRPART[m + ':' + i] || { exact: [] }).exact.length ? ' · ✅ voorraad' : '') + '</small></span><span class="muted">›</span></li>'; };
  const vrow = (e) => '<li data-href="#/voorraad/' + e.id + '"><span class="code">' + esc(vrCode(e)) + '</span><span class="t">' + esc(e.name) + '<small>✅ Voorraad · ' + esc(e.verdict.toLowerCase()) + (e.verdict === 'MEERDERE' ? ' · exact nummer onbekend' : '') + ' · ' + esc(e.id + ' · ' + e.machine) + '</small></span><img class="hthumb" loading="lazy" src="data/inventaris-thumbs/' + enc(e.photo) + '" alt=""></li>';
  const irow = (f) => { const r = INVR[f] || {}, b = bigNum(r), t = trialOf(f);
    return '<li data-href="#/onbekend/' + enc(f) + '"><span class="code">' + (esc(b.n) || '<span class="muted">geen nr.</span>') + '</span><span class="t">' + esc(shortName(r)) + '<small>Inventarisfoto · ' + (t && VRBY[t.id] ? '✅ voorraad' : 'ongekoppeld') + (t ? ' · proef: ' + esc(GSHORT[t.group]) + (VRBY[t.id] ? '' : ' (niet bevestigd)') : '') + '</small></span><img class="hthumb" loading="lazy" src="data/inventaris-thumbs/' + enc(f) + '" alt=""></li>'; };
  return '<p class="hint" data-testid="hsum">' + total + ' treffers voor "' + esc(q) + '" · per stapel hieronder</p>' +
    pile('✅', 'Voorraad aan boord', 'vr', H.vr.length, H.vr.slice(0, MAX).map((i) => vrow(VR[i])).join('')) +
    pile('⚙️', 'Sisu-onderdelen', 'sisu', H.sisu.length, H.sisu.slice(0, MAX).map((i) => prow('sisu', i)).join('')) +
    pile('🔩', 'Deutz-onderdelen', 'deutz', H.dz.length, H.dz.slice(0, MAX).map((i) => prow('deutz', i)).join('')) +
    pile('📦', 'Inventarisfoto\'s (geschreven op het label)', 'inv', H.inv.length, H.inv.slice(0, MAX).map(irow).join('')) +
    '<p class="hint">Inventarisfoto\'s blijven ongekoppeld; een treffer is geen match. Alleen items in de stapel Voorraad (✅) zijn door Rio goedgekeurd als voorraad aan boord.</p>';
}
const candTag = '<span class="tag cand">KANDIDAAT · niet bevestigd · geen voorraad</span>';
function candFor(m, i) {
  const M = m === 'sisu' ? 'Sisu' : 'Deutz';
  return MT.filter((it) => !VRBY[it.id] && it.group !== 'geen' && it.lines.some((l) => l.machine === M && l.part_index === i));
}
function sparePane(m, i) {
  const c = candFor(m, i), P = VRPART[m + ':' + i];
  const photo = P && P.exact.length ? '<div class="vrpane" data-testid="stock-pane">' + P.exact.map((e) => '<a class="vrph" href="#/voorraad/' + e.id + '"><img src="data/inventaris/' + enc(e.photo) + '" alt="Voorraadfoto ' + esc(e.id) + '"><span>' + vrTag(e) + '<br><small>' + esc(e.id) + ' · aantal onbekend · tik voor details</small></span></a>').join('') + '</div>'
    : '<div class="empty-photo" data-testid="no-spare-photo"><div style="font-size:2rem">🚫📷</div><b>Geen bevestigde onderdeelfoto</b><span class="small">Er is nog geen inventarisfoto aan dit onderdeel gekoppeld. Koppelen komt pas na Rio\'s regels en een tweede controle.</span></div>';
  return '<div class="pane"><h3>📦 Foto reserveonderdeel</h3>' + photo +
    (P && P.maybe.length ? '<div class="candbox" data-testid="maybe-stock"><b>Mogelijk voorraad</b> (exact nummer onbekend): ' + P.maybe.map((e) => '<a href="#/voorraad/' + e.id + '">' + esc(e.id) + ' ›</a>').join(' · ') + '</div>' : '') +
    (c.length ? '<div class="candbox" data-testid="cand-note"><b>Kandidaat uit de matchingproef</b> – niet bevestigd, geen voorraad:<br>' + c.map((it) => '<a href="#/match/item/' + it.id + '">' + esc(it.id) + ' (' + esc(MT_GROUPS[it.group].t.toLowerCase()) + ') ›</a>').join(' · ') + '</div>' : '') + '</div>';
}

const screens = {
  home() {
    const n = INV.shared.length, mc = (g) => MT.filter((x) => x.group === g).length;
    const hq = sessionStorage.getItem('qhome') || '';
    return top('Onderdelen', 'Amadeus Aquamarijn') +
      '<input class="search hq" type="search" autocomplete="off" placeholder="Zoek in alles: nummer of naam…" value="' + esc(hq) + '" data-testid="home-search" aria-label="Zoek in Sisu, Deutz en inventarisfoto\'s">' +
      '<div class="hres" data-testid="home-results">' + homeResults(hq) + '</div><div class="hrest"' + (hq ? ' style="display:none"' : '') + '>' +
      '<div class="banner"><b>Versie ' + VERSION + ' – catalogus</b><br><span class="small">Onderdelen opzoeken per machine, in de volgorde van het boek. Inventarisfoto\'s zijn nog niet gekoppeld; alleen de door Rio goedgekeurde voorraad (✅) wordt als voorraad getoond.</span></div>' + vrHomeCard() + installHtml() + sendBtn('start') +
      '<h3 class="sec">Machines</h3>' +
      MACHINES.map((m) => '<a class="card tap mcard" href="#/index/' + m.id + '" style="color:inherit;text-decoration:none"><div class="ico">' + m.ico + '</div><div class="txt"><h2>' + m.name + '</h2><div class="muted small" data-testid="home-' + m.id + '">' +
        (m.id === 'sisu' ? BOOK.sections.length + ' secties · ' + PARTS.length + ' catalogusregels · alles nog needs_review' : DZ.sections.length + ' secties · ' + DZP.length + ' catalogusregels op ' + DZ.part_pages_count + ' pagina\'s · ' + DZ.pages.length + ' paginafoto\'s · alles nog needs_review') + '</div></div><div class="go">›</div></a>').join('') +
      '<h3 class="sec">Niet gekoppeld</h3>' +
      '<a class="card tap mcard" href="#/onbekend" style="color:inherit;text-decoration:none"><div class="ico">📦</div><div class="txt"><h2>Ongekoppeld</h2><div class="muted small">' + n + ' inventarisfoto\'s · geen machine toegewezen · foto\'s zoeken op geschreven nummer en labeltekst</div></div><div class="go">›</div></a>' +
      '<a class="card tap mcard" href="#/match" style="color:inherit;text-decoration:none" data-testid="home-match"><div class="ico">🧩</div><div class="txt"><h2>Matching (proef)</h2><div class="muted small">Kandidaten ' + mc('kandidaat') + ' · onzeker ' + mc('onzeker') + ' · bijna ' + mc('bijna') + ' · geen match ' + mc('geen') + ' · niet bevestigd, geen voorraad (behalve de ' + VR.length + ' goedgekeurde voorraad-items)</div></div><div class="go">›</div></a>' +
      '<h3 class="sec">Later</h3><a class="card tap mcard placeholder" href="#/klussen" style="color:inherit;text-decoration:none"><div class="ico">🧰</div><div class="txt"><h2>Klussen &amp; minimum aan boord</h2><div class="muted small">Nog niets ingesteld</div></div><div class="go">›</div></a>' +
      '<h3 class="sec">Test</h3><a class="card tap mcard placeholder" href="#/review" style="color:inherit;text-decoration:none"><div class="ico">🔍</div><div class="txt"><h2>Controle (test)</h2><div class="muted small">Foto en boekpagina naast elkaar · Fout / Onzeker / Match · koppelt niets</div></div><div class="go">›</div></a></div>';
  },

  sisu(q) {
    const total = allSecRows().length + BOOK.bookpages.reduce((a, b) => a + b.row_count, 0);
    let h = top('Sisu', esc(BOOK.book), '#/') +
      '<p class="hint">' + Object.keys(BOOK.pages).length + ' boekpagina\'s · ' + total + ' regels · ' + reviewTag + '</p>' +
      '<input class="search" id="q" type="search" placeholder="Zoek bestelnummer of naam…" value="' + esc(q || '') + '">';
    if (q) {
      const s = q.toLowerCase().replace(/\s+/g, '');
      const hits = PARTS.map((r, i) => [r, i]).filter(([r]) => (r.part_number + r.name_en + r.name_fi + r.name_de + r.name_sv).toLowerCase().replace(/\s+/g, '').includes(s)).map(([, i]) => i);
      return h + '<div class="card"><h2>' + hits.length + ' gevonden</h2>' + partsTable(hits.slice(0, 200)) + '</div>';
    }
    h += '<div class="card"><h2>Onderdelen per sectie</h2><p class="hint">In de volgorde van het boek (paginacode), niet in fotovolgorde.</p><ul class="secs">' +
      BOOK.sections.map((s) => '<li data-href="#/sisu/sectie/' + enc(s.page_code) + '"><span class="code">' + esc(s.page_code) + '</span><span class="t">' + esc(s.title) +
        '<small>' + (s.sheets.length > 1 ? s.sheets.length + ' bladen · ' : '') + s.row_count + ' regels</small></span><span class="muted">›</span></li>').join('') + '</ul></div>';
    h += '<div class="card"><h2>📦 Ongekoppeld bij Sisu</h2><p class="muted">Nog niets. Inventarisfoto\'s staan in de gedeelde stapel zonder machine.</p><a class="btn small" href="#/onbekend">Naar ongekoppeld</a></div>';
    h += placeholderJobs('Sisu');
    h += '<div class="card"><h2>Boekpagina\'s zonder onderdelenlijst</h2><p class="hint">Tekst- en tekeningpagina\'s. Te bekijken als boekpagina, het zijn geen onderdelensecties.</p><ul class="secs">' +
      BOOK.bookpages.map((b) => '<li data-href="#/sisu/pagina/' + enc(b.photo) + '"><span class="code">' + (b.page_code ? 'p. ' + esc(b.page_code) : '<span class="muted">—</span>') + '</span><span class="t">' + esc(b.title) +
        '<small>' + (b.page_code ? '' : 'geen paginacode gedrukt · ') + (b.row_count ? b.row_count + ' gedrukte onderdeelregel' + (b.row_count > 1 ? 's' : '') : 'geen onderdeelregels') + '</small></span><span class="muted">›</span></li>').join('') + '</ul></div>';
    return h;
  },

  sectie(code) {
    const s = BOOK.sections.find((x) => x.page_code === code);
    if (!s) return top('Niet gevonden', '', '#/sisu');
    return top(esc(s.page_code) + ' · ' + esc(s.title), 'Sisu · ' + s.row_count + ' regels', '#/sisu') + '<p>' + reviewTag + '</p>' +
      s.sheets.map((sh) => '<div class="card"><div class="row" style="justify-content:space-between"><div class="sheethead" style="flex:1">' + sheetLabel(sh) + '<br><small>foto ' + esc(sh.photo) + '</small></div>' +
        '<a class="btn small" style="flex:none" href="#/sisu/pagina/' + enc(sh.photo) + '">📄 Boekpagina</a></div>' + partsTable(sh.rows) + '</div>').join('');
  },

  onderdeel(i) {
    i = Number(i); const r = PARTS[i]; if (!r) return top('Niet gevonden', '', '#/sisu');
    const sec = BOOK.sections.find((s) => s.sheets.some((sh) => sh.rows.includes(i)));
    const back = sec ? '#/sisu/sectie/' + enc(sec.page_code) : '#/sisu/pagina/' + enc(r.source_photo);
    const list = sec ? sec.sheets.flatMap((sh) => sh.rows) : [i]; const k = list.indexOf(i);
    const sh = sec && sec.sheets.find((x) => x.photo === r.source_photo);
    return top(esc(r.part_number_printed) || '<span class="muted">geen bestelnummer gedrukt</span>', esc(r.page_code || 'geen paginacode') + ' · ' + esc(r.group_or_assembly) + (r.pos ? ' · pos ' + esc(r.pos) : ''), back) +
      '<p><span class="tag code">' + (esc(r.page_code) || '—') + '</span> ' + reviewTag + '</p>' +
      '<div class="side">' +
        '<div class="pane"><h3>📄 Boekpagina (origineel)</h3><a href="#/foto/sisu/' + enc(r.source_photo) + '"><img src="' + viewImg(r.source_photo) + '" alt="Sisu boekpagina ' + esc(r.source_photo) + '"></a>' +
          '<p class="hint" style="margin:6px 4px 0">' + esc(r.source_photo) + (sh && sh.sheets_total > 1 ? ' · ' + sheetLabel(sh) : '') + '<br>Tik om te vergroten.</p></div>' +
        sparePane('sisu', i) +
      '</div>' +
      '<div class="card"><h2>' + esc(r.name_en) + '</h2><dl class="kv">' +
        '<dt>Positie</dt><dd>' + (esc(r.pos) || '<span class="muted">leeg (niet gedrukt)</span>') + '</dd>' +
        '<dt>Bestelnummer</dt><dd>' + (esc(r.part_number_printed) || '<span class="muted">leeg (niet gedrukt)</span>') + '</dd>' +
        '<dt>Engels</dt><dd>' + esc(r.name_en) + '</dd><dt>Duits</dt><dd>' + esc(r.name_de) + '</dd><dt>Fins</dt><dd>' + esc(r.name_fi) + '</dd><dt>Zweeds</dt><dd>' + esc(r.name_sv) + '</dd>' +
        '<dt>Opmerking</dt><dd>' + (esc(r.notes) || '—') + '</dd>' +
        '<dt>Hoort bij samenstelling erboven (+)</dt><dd>' + (r.included_in_assembly === 'yes' ? 'ja' : 'nee') + '</dd>' +
        '<dt>Aantal in samenstelling (catalogus)</dt><dd>' + (esc(r.qty) || '<span class="muted">niet gedrukt</span>') + ' <span class="muted small">— geen voorraad</span></dd>' +
        aboardRow('sisu', i) +
        '<dt>Controle</dt><dd>' + esc(r.check_status) + '</dd></dl></div>' +
      '<div class="row">' + (k > 0 ? '<a class="btn" href="#/sisu/onderdeel/' + list[k - 1] + '">‹ Vorige</a>' : '<span></span>') + (k < list.length - 1 ? '<a class="btn" href="#/sisu/onderdeel/' + list[k + 1] + '">Volgende ›</a>' : '<span></span>') + '</div>';
  },

  pagina(photo) {
    const p = BOOK.pages[photo]; if (!p) return top('Niet gevonden', '', '#/sisu');
    const sec = BOOK.sections.find((s) => s.sheets.some((sh) => sh.photo === photo));
    const bp = BOOK.bookpages.find((b) => b.photo === photo);
    const rows = sec ? sec.sheets.find((sh) => sh.photo === photo).rows : bp.rows;
    return top(esc(p.group_or_assembly), 'Sisu · ' + (sec ? 'sectie ' + esc(p.page_code) : pageLabel(p)) + ' · ' + esc(photo), sec ? '#/sisu/sectie/' + enc(sec.page_code) : '#/sisu') +
      '<a href="#/foto/sisu/' + enc(photo) + '"><img class="big" src="' + viewImg(photo) + '" alt="Boekpagina ' + esc(photo) + '"></a><p class="hint">Originele paginafoto, rechtop getoond. Tik om te vergroten.</p>' +
      (rows.length ? '<div class="card"><h2>Gedrukte onderdeelregels op deze pagina</h2>' + partsTable(rows) + '</div>' : '<div class="card"><p class="muted">Geen onderdeelregels op deze pagina.</p></div>');
  },

  foto(kind, file) {
    const src = kind === 'sisu' ? fullImg(file) : kind === 'deutz' ? 'data/deutz-pages/zoom/' + enc(file) : 'data/inventaris/' + file;
    return '<div id="zoom"><a class="btn close" href="javascript:history.back()">✕ Sluiten</a><img src="' + esc(src) + '" alt="' + esc(file) + '"></div>';
  },

  deutz(q) {
    let h = top('Deutz', esc(DZ.book), '#/') +
      '<p class="hint" data-testid="deutz-status">' + DZ.pages.length + ' paginafoto\'s · ' + DZ.sections.length + ' secties · ' + DZP.length + ' regels op ' + DZ.part_pages_count + ' pagina\'s · ' + reviewTag + '</p>' +
      '<input class="search" id="q" data-key="qdz" type="search" placeholder="Zoek bestelnummer of naam…" value="' + esc(q || '') + '">';
    if (q) {
      const s = q.toLowerCase().replace(/\s+/g, '');
      const hits = DZP.map((r, i) => [r, i]).filter(([r]) => (r.part_number + r.part_number_printed + r.name_en + r.name_de + r.name_fr + r.name_es + r.page_code).toLowerCase().replace(/\s+/g, '').includes(s)).map(([, i]) => i);
      return h + '<div class="card" data-testid="deutz-search"><h2>' + hits.length + ' gevonden</h2>' + partsTable(hits.slice(0, 200), 'deutz') + '</div>';
    }
    h += '<div class="card" data-testid="deutz-sections"><h2>Onderdelen per sectie</h2><p class="hint">Groepscode en titel zoals gedrukt. Volgorde: eerste foto van de groep in fotovolgorde; de gedrukte groepsnummers lopen daarin op van 01 tot 90. Een echte boekvolgorde is niet gedrukt en dus niet bevestigd.</p><ul class="secs">' +
      DZ.sections.map((s) => '<li data-href="#/deutz/sectie/' + s.nr + '"><span class="code">' + esc(s.page_code) + '</span><span class="t">' + esc(s.title) +
        '<small>' + (s.sheets.length > 1 ? s.sheets.length + ' foto\'s · ' : '') + s.row_count + ' regels' + (s.non_contiguous ? ' · zelfde code ook verderop gefotografeerd' : '') + '</small></span><span class="muted">›</span></li>').join('') + '</ul></div>';
    h += '<div class="card"><h2>📦 Ongekoppeld bij Deutz</h2><p class="muted">Nog niets. Geen enkele inventarisfoto is aan Deutz toegewezen.</p><p class="hint">Mogelijke kandidaten uit de proef staan apart in Matching (niet bevestigd).</p><div class="row"><a class="btn small" href="#/onbekend">Naar ongekoppeld</a><a class="btn small" href="#/match">🧩 Matching (proef)</a></div></div>';
    h += placeholderJobs('Deutz');
    h += '<div class="card"><h2>Boekpagina\'s zonder onderdelenlijst</h2><p class="hint">De gedrukte index "Teileverwendung / Parts Cross Reference" (45 bladen). Te openen als boekpagina.</p><ul class="secs">' +
      DZ.pages.filter((p) => p.kind === 'cross_reference').map((p) => '<li data-href="#/boek/deutz/' + p.nr + '"><span class="code">' + esc(p.sheet_in_group) + '</span><span class="t">Parts Cross Reference<small>foto ' + p.nr + ' · ' + esc(p.photo) + '</small></span><span class="muted">›</span></li>').join('') + '</ul></div>';
    h += '<div class="card"><h2>Alle paginafoto\'s</h2><p class="hint">In fotovolgorde (tijdstip van de foto). Tik om te openen en te vergroten.</p>' +
      '<div class="grid" data-testid="deutz-grid">' + DZ.pages.map((p) => '<a class="ph" href="#/deutz/pagina/' + enc(p.photo) + '"><img loading="lazy" src="' + dzThumb(p.photo) + '" alt=""><small>' + p.nr + ' · ' + esc(p.page_code || p.sheet_in_group) + '</small></a>').join('') + '</div></div>';
    return h;
  },

  dzSectie(nr) {
    const s = DZ.sections[Number(nr) - 1]; if (!s) return top('Niet gevonden', '', '#/deutz');
    return top(esc(s.page_code) + ' · ' + esc(s.title), 'Deutz · ' + s.row_count + ' regels', '#/deutz') + '<p>' + reviewTag + '</p>' +
      (s.non_contiguous ? '<p class="hint">Deze groepscode staat op meer dan één plek in de foto\'s (herhaalde foto of vervolgblad). Alle foto\'s staan hieronder, ieder met de eigen regels.</p>' : '') +
      s.sheets.map((sh) => '<div class="card"><div class="row" style="justify-content:space-between"><div class="sheethead" style="flex:1">' + (sh.sheet_in_group ? 'Blad ' + esc(sh.sheet_in_group) : 'Blad (geen bladnummer op de foto)') + (sh.pos_range ? ' · pos ' + esc(sh.pos_range[0]) + '–' + esc(sh.pos_range[1]) : '') + '<br><small>foto ' + sh.photo_nr + ' · ' + esc(sh.photo) + '</small></div>' +
        '<a class="btn small" style="flex:none" href="#/deutz/pagina/' + enc(sh.photo) + '">📄 Boekpagina</a></div>' + partsTable(sh.rows, 'deutz') + '</div>').join('');
  },

  dzOnderdeel(i) {
    i = Number(i); const r = DZP[i]; if (!r) return top('Niet gevonden', '', '#/deutz');
    const pg = DZ.pages.find((p) => p.photo === r.source_photo); const sec = DZ.sections[pg.section_nr - 1];
    const list = sec.sheets.flatMap((sh) => sh.rows); const k = list.indexOf(i);
    const na = (v) => esc(v) || '<span class="muted">leeg (niet gedrukt)</span>';
    return top(esc(r.part_number_printed) || '<span class="muted">geen bestelnummer gedrukt</span>', esc(r.page_code) + ' · ' + esc(sec.title) + (r.pos ? ' · pos ' + esc(r.pos) : ''), '#/deutz/sectie/' + sec.nr) +
      '<p><span class="tag code">' + esc(r.page_code) + '</span> ' + reviewTag + '</p>' +
      '<div class="side" data-testid="dz-part-detail">' +
        '<div class="pane"><h3>📄 Boekpagina (origineel)</h3><a href="#/foto/deutz/' + enc(r.source_photo) + '"><img data-testid="dz-manual-page" src="' + dzView(r.source_photo) + '" alt="Deutz boekpagina ' + esc(r.source_photo) + '"></a>' +
          '<p class="hint" style="margin:6px 4px 0">foto ' + pg.nr + ' · ' + esc(r.source_photo) + (pg.sheet_in_group ? ' · blad ' + esc(pg.sheet_in_group) : '') + '<br>Tik om te vergroten.</p></div>' +
        sparePane('deutz', i) +
      '</div>' +
      '<div class="card"><h2>' + (esc(r.name_en) || esc(r.name_de)) + '</h2><dl class="kv">' +
        '<dt>Positie</dt><dd>' + na(r.pos) + '</dd><dt>Bestelnummer</dt><dd>' + na(r.part_number_printed) + '</dd>' +
        '<dt>Engels</dt><dd>' + na(r.name_en) + '</dd><dt>Duits</dt><dd>' + na(r.name_de) + '</dd><dt>Frans</dt><dd>' + na(r.name_fr) + '</dd><dt>Spaans</dt><dd>' + na(r.name_es) + '</dd>' +
        '<dt>Opmerking</dt><dd>' + (esc(r.notes) || '—') + '</dd>' +
        '<dt>Hoort bij samenstelling erboven (+)</dt><dd>' + (r.included_in_assembly === 'yes' ? 'ja' : 'nee') + '</dd>' +
        '<dt>Aantal in samenstelling (catalogus)</dt><dd>' + (esc(r.qty) || '<span class="muted">niet gedrukt</span>') + ' <span class="muted small">— geen voorraad</span></dd>' +
        aboardRow('deutz', i) +
        '<dt>Controle</dt><dd>' + esc(r.check_status) + '</dd></dl></div>' +
      '<div class="row">' + (k > 0 ? '<a class="btn" href="#/deutz/onderdeel/' + list[k - 1] + '">‹ Vorige</a>' : '<span></span>') + (k < list.length - 1 ? '<a class="btn" href="#/deutz/onderdeel/' + list[k + 1] + '">Volgende ›</a>' : '<span></span>') + '</div>';
  },

  deutzPagina(photo) {
    const k = DZ.pages.findIndex((p) => p.photo === photo); if (k < 0) return top('Niet gevonden', '', '#/deutz');
    const p = DZ.pages[k], pv = DZ.pages[k - 1], nx = DZ.pages[k + 1];
    const rows = DZP.map((r, i) => r.source_photo === photo ? i : -1).filter((i) => i >= 0);
    const xr = DZX.filter((x) => x.idxp === photo);
    return top('Deutz · foto ' + (k + 1) + ' van ' + DZ.pages.length, esc(p.page_code || 'Parts Cross Reference ' + p.sheet_in_group) + ' · ' + esc(photo), p.section_nr ? '#/deutz/sectie/' + p.section_nr : '#/index/deutz') +
      '<a href="#/foto/deutz/' + enc(photo) + '"><img class="big" data-testid="deutz-page" src="' + dzView(photo) + '" alt="Deutz boekpagina ' + esc(photo) + '"></a>' +
      '<p class="hint">Paginafoto, rechtop getoond. Tik om te vergroten. Nummer ' + (k + 1) + ' is de plek in fotovolgorde, geen gedrukt paginanummer.</p>' +
      (rows.length ? '<div class="card"><h2>Gedrukte onderdeelregels op deze pagina</h2>' + partsTable(rows, 'deutz') + '</div>'
        : '<div class="card"><p>Indexblad ' + esc(p.sheet_in_group) + ' van de Parts Cross Reference · ' + xr.length + ' regels in de index.</p><a class="btn small" href="#/index/deutz">☰ Naar de index</a></div>') +
      '<div class="row">' + (pv ? '<a class="btn" href="#/deutz/pagina/' + enc(pv.photo) + '">‹ Vorige</a>' : '<span></span>') + (nx ? '<a class="btn" href="#/deutz/pagina/' + enc(nx.photo) + '">Volgende ›</a>' : '<span></span>') + '</div>';
  },

  onbekend() {
    const q = sessionStorage.getItem('qinv') || '', g = sessionStorage.getItem('ginv') || '';
    const cnt = (k) => MT.filter((x) => x.group === k).length;
    const bar = '<div class="cbar" data-testid="inv-countbar" role="group" aria-label="Aantallen per proefgroep (filter)"><button class="cb all' + (!g ? ' on' : '') + '" data-ginv="" data-g=""><b>' + INV.shared.length + '</b><span>Alle</span></button>' +
      GKEYS.map((k) => '<button class="cb g-' + k + (g === k ? ' on' : '') + '" data-ginv="' + k + '" data-testid="cb-' + k + '"><b>' + cnt(k) + '</b><span>' + GSHORT[k] + '</span></button>').join('') + '</div>';
    return top('Ongekoppeld', INV.shared.length + ' inventarisfoto\'s · geen machine', '#/') +
      bar + '<p class="hint" data-testid="inv-note">Kleurstreep = proefgroep, <b>proef, niet bevestigd</b>. Niets is gekoppeld. Alleen foto\'s met ✅ Voorraad zijn door Rio goedgekeurd als voorraad aan boord.</p>' +
      '<input class="search invq" type="search" autocomplete="off" placeholder="Zoek nummer of labeltekst…" value="' + esc(q) + '" data-testid="inv-search"><p class="hint invcount" data-testid="inv-count"></p>' +
      '<div class="grid wall" data-testid="inv-grid">' + INV.shared.map((it) => { const r = INVR[it.file] || {}, t = trialOf(it.file), b = bigNum(r);
        const key = norm(it.file + ' ' + (r.label_text_as_written || '') + ' ' + (r.numbers_as_written || '') + ' ' + (r.notes || ''));
        return '<a class="ph wc" data-k="' + esc(key) + '" data-g="' + (t ? t.group : '') + '" href="#/onbekend/' + enc(it.file) + '"><span class="stripe g-' + (t ? t.group : 'geen') + '" title="proefgroep, niet bevestigd"></span>' +
          '<img loading="lazy" src="data/inventaris-thumbs/' + enc(it.file) + '" alt="Inventarisfoto ' + esc(b.n || 'zonder nummer') + '">' +
          '<span class="wnum">' + (b.n ? esc(b.n) : '<span class="muted">geen nummer</span>') + '</span>' +
          '<span class="wname">' + esc(shortName(r)) + (b.more ? ' · +' + b.more : '') + '</span>' +
          '<span class="wg g-' + (t ? t.group : 'geen') + '">' + esc(t ? GSHORT[t.group] : '') + ' · proef</span>' + (t && VRBY[t.id] ? '<span class="vbadge" data-testid="vbadge">✅ Voorraad</span>' : '') + '</a>'; }).join('') + '</div>' +
      '<h3 class="sec">Per machine</h3>' +
      MACHINES.map((m) => '<div class="card"><h2>' + m.ico + ' Ongekoppeld bij ' + m.name + '</h2><p class="muted">' + (INV.per_machine[m.id] || []).length + ' – nog niets</p></div>').join('') +
      '<p class="hint">Alle foto\'s hierboven staan in de gedeelde stapel zonder machine. Tik op een foto om hem te openen; daar staat ook de bestandsnaam.</p>';
  },

  onbekendItem(file) {
    const it = INV.shared.find((x) => x.file === file); if (!it) return top('Niet gevonden', '', '#/onbekend');
    const r = INVR[file] || {}; const m = MT.find((x) => x.photo === file);
    return top(esc(file), 'Gedeelde stapel', '#/onbekend') +
      '<a href="#/foto/inv/' + enc(file) + '"><img class="big" src="data/inventaris/' + enc(file) + '" alt="' + esc(file) + '"></a>' +
      '<div class="card"><dl class="kv"><dt>Bestand</dt><dd>' + esc(file) + '</dd><dt>Machine</dt><dd>geen</dd><dt>Status</dt><dd>ongekoppeld</dd><dt>Gekoppeld onderdeel</dt><dd>geen</dd><dt>Aan boord</dt><dd data-testid="inv-aboard">' + (m && VRBY[m.id] ? vrTag(VRBY[m.id]) + ' <a href="#/voorraad/' + m.id + '">Open ›</a> <span class="muted small">aantal onbekend</span>' : '<span class="muted">niet geteld</span>') + '</dd></dl></div>' +
      '<div class="card" data-testid="inv-transcript"><h2>Op het label (overgetypt)</h2><dl class="kv"><dt>Labeltekst</dt><dd>' + (esc(r.label_text_as_written) || '<span class="muted">—</span>') + '</dd><dt>Nummers</dt><dd>' + (esc(r.numbers_as_written) || '<span class="muted">geen nummer</span>') + '</dd>' +
        '<dt>Leesbaar</dt><dd>' + esc(r.readable) + '</dd><dt>Opmerking</dt><dd>' + (esc(r.notes) || '—') + '</dd><dt>Controle</dt><dd>' + esc(r.check_status) + '</dd></dl><p class="hint">Zoals geschreven, uit inventory-records/out/' + esc(r.slice) + '/records.csv. Tekst op een label is geen telling aan boord.</p></div>' +
      (m ? '<div class="card"><h2>🧩 Matchingproef</h2><p>' + (m.group === 'geen' ? '<span class="tag nomatch">' : candTag.replace('KANDIDAAT · niet bevestigd · geen voorraad', '')) + esc(MT_GROUPS[m.group].t) + ' · ' + esc(MT_SUBS[m.sub]) + '</span></p><p class="hint">Proef, niet bevestigd. Deze foto blijft ongekoppeld.</p><a class="btn small" href="#/match/item/' + m.id + '">Bekijk in Matching ›</a></div>' : '');
  },

  voorraad() {
    const q = sessionStorage.getItem('qvr') || '', g = sessionStorage.getItem('gvr') || '';
    const bar = '<div class="cbar vr4" data-testid="vr-countbar" role="group" aria-label="Aantallen per verdict (filter)"><button class="cb all' + (!g ? ' on' : '') + '" data-gvr="" data-testid="vr-cb-all"><b>' + VR.length + '</b><span>Alle</span></button>' +
      [['BEVESTIGD', 'Bevestigd'], ['KANDIDAAT', 'Kandidaat'], ['MEERDERE', 'Meerdere']].map(([k, l]) => '<button class="cb vc-' + k + (g === k ? ' on' : '') + '" data-gvr="' + k + '" data-testid="vr-cb-' + k + '"><b>' + vrCount(k) + '</b><span>' + l + '</span></button>').join('') + '</div>';
    if (VRERR) return top('✅ Voorraad aan boord', 'niet geladen', '#/') + '<p class="warnbox">' + esc(VRERR) + '</p>';
    return top('✅ Voorraad aan boord (' + VR.length + ')', 'Goedgekeurd door ' + esc(VRMETA.by) + ' · ' + esc(String(VRMETA.at).slice(0, 10) + ' ' + String(VRMETA.at).slice(11, 16)), '#/') +
      '<div class="vrbanner" data-testid="vr-banner"><b>' + VR.length + ' onderdelen = ' + vrCount('BEVESTIGD') + ' bevestigd + ' + vrCount('KANDIDAAT') + ' kandidaat + ' + vrCount('MEERDERE') + ' meerdere</b><br><span class="small">Aantallen aan boord zijn onbekend: de lijst geeft geen aantallen (het catalogusaantal is geen voorraad). Bij <b>meerdere</b> is het exacte catalogusnummer nog onbekend.</span></div>' +
      bar + '<input class="search vrq" type="search" autocomplete="off" placeholder="Zoek nummer of naam…" value="' + esc(q) + '" data-testid="vr-search"><p class="hint vrcount" data-testid="vr-count"></p>' +
      '<ul class="secs vrlist" data-testid="vr-list">' + VR.map(vrRow).join('') + '</ul>' +
      '<details class="info" data-testid="vr-info"><summary>ⓘ Uitleg</summary><div><p><b>Bevestigd</b>: Rio heeft dit onderdeel goedgekeurd als voorraad, met één catalogusnummer. <b>Kandidaat</b>: ook goedgekeurd als voorraad, maar het verdict van de lijst is kandidaat (WA0039, WA0085). <b>Meerdere</b>: voorraad, maar het exacte nummer is onbekend; alle mogelijke nummers staan erbij en worden nergens als exacte match gemarkeerd.</p><p>Alle andere inventarisfoto\'s blijven ongekoppeld en tellen niet als voorraad.</p></div></details>';
  },

  voorraadItem(id) {
    const e = VRBY[id]; if (!e) return top('Niet gevonden', '', '#/voorraad');
    const k = VR.indexOf(e), prev = VR[k - 1], next = VR[k + 1], rec = INVR[e.photo] || {};
    return top(esc(vrCode(e)), esc(e.id) + ' · ' + esc(e.machine) + ' · voorraad', '#/voorraad') +
      '<p class="mtlabels">' + vrTag(e) + '</p>' +
      (e.verdict === 'MEERDERE' ? '<div class="vrbanner warn" data-testid="vr-unknown"><b>exact nummer onbekend</b><br><span class="small">Rio heeft dit als voorraad goedgekeurd, maar het exacte catalogusnummer staat niet vast. Alle ' + e.opts.length + ' opties staan hieronder; geen enkel catalogusonderdeel is als exacte match gemarkeerd.</span></div>' : '') +
      (e.verdict === 'KANDIDAAT' ? '<div class="vrbanner" data-testid="vr-kand"><b>Goedgekeurd als voorraad · verdict: kandidaat</b><br><span class="small">Het verdict in de lijst is kandidaat (nog geen volledige bevestiging van het nummer).</span></div>' : '') +
      '<a href="#/foto/inv/' + enc(e.photo) + '"><img class="big" data-testid="vr-photo" src="data/inventaris/' + enc(e.photo) + '" alt="Inventarisfoto ' + esc(e.id) + '"></a>' +
      '<div class="card"><h2>' + (e.verdict === 'MEERDERE' ? 'Mogelijke catalogusnummers (' + e.opts.length + ')' : 'Catalogusnummer' + (e.opts.length > 1 ? 's' : '')) + '</h2><ul class="secs vropts" data-testid="vr-opts">' + e.opts.map((o) => vrOptHtml(o, e)).join('') + '</ul></div>' +
      '<div class="card" data-testid="vr-facts"><dl class="kv"><dt>Naam (catalogus)</dt><dd>' + (e.names.length > 1 ? e.names.map(esc).join('<br>') : esc(e.name) || '—') + '</dd><dt>Machine</dt><dd>' + esc(e.machine) + '</dd><dt>Pagina</dt><dd>' + esc(e.page) + '</dd>' +
        '<dt>Verdict</dt><dd>' + esc(e.verdict.toLowerCase()) + '</dd><dt>Aan boord</dt><dd>voorraad (door ' + esc(VRMETA.by) + ' goedgekeurd) · <span class="muted">aantal onbekend</span></dd>' +
        '<dt>Inventarisfoto</dt><dd>' + esc(e.photo) + '</dd><dt>Op het label</dt><dd>' + (esc(rec.label_text_as_written) || '—') + '</dd></dl>' +
        '<a class="btn small" href="#/match/item/' + e.id + '">Bekijk in Matching ›</a> <a class="btn small" href="#/onbekend/' + enc(e.photo) + '">Fotokaart ›</a></div>' +
      '<details class="info"><summary>Notitie uit de lijst</summary><div><p class="small" data-testid="vr-note">' + (esc(e.note) || '—') + '</p></div></details>' +
      '<div class="row">' + (prev ? '<a class="btn" href="#/voorraad/' + prev.id + '">‹ ' + prev.id + '</a>' : '<span></span>') + (next ? '<a class="btn" href="#/voorraad/' + next.id + '">' + next.id + ' ›</a>' : '<span></span>') + '</div>';
  },

  match(g, n) {
    if (!g || !MT_GROUPS[g]) {
      return top('🧩 Matching', 'Proef · alleen kandidaten', '#/') +
        '<div class="mtbanner" data-testid="match-banner"><b>PROEF – niet bevestigd, geen voorraad</b><br><span class="small">Uitzondering: de ' + VR.length + ' door Rio goedgekeurde voorraad-items (✅) · <a href="#/voorraad">Voorraad ›</a></span></div>' +
        '<div class="tiles" data-testid="mt-tiles">' + GKEYS.map((k) => { const G = MT_GROUPS[k]; const c = MT.filter((x) => x.group === k).length;
          return '<a class="tile g-' + k + '" data-testid="mt-group-' + k + '" href="#/match/' + k + '"><span class="tn">' + c + '</span><span class="tt">' + G.t + '</span><span class="ts">' + (k === 'geen' ? 'ongekoppeld' : 'proef · niet bevestigd') + '</span></a>'; }).join('') + '</div>' +
        sendBtn('match') +
        rcList() +
        '<details class="info" data-testid="mt-info"><summary>ⓘ Uitleg</summary><div>' +
          '<p>Uit matching-trial/trial-candidates.csv (9 dec). Niets is gekoppeld, geen machine toegewezen, niets telt als voorraad aan boord. Alle 113 inventarisfoto\'s blijven ongekoppeld.</p>' +
          GKEYS.map((k) => '<p><b>' + MT_GROUPS[k].t + '</b>: ' + esc(MT_GROUPS[k].d) + '</p>').join('') +
          '<p class="hint">WA0016 ("SISU DIESEL" / 8368 67391) staat bij Geen match: het bekende voorbeeld van een foute match.</p></div></details>';
    }
    const xs = MT.filter((x) => x.group === g); const k = Math.min(Math.max(1, parseInt(n, 10) || 1), xs.length) - 1;
    return screens.matchItem(xs[k].id, 0);
  },

  matchItem(id, k) {
    const x = MT.find((y) => y.id === id); if (!x) return screens.match();
    const G = MT_GROUPS[x.group]; const xs = MT.filter((y) => y.group === x.group); const pos = xs.indexOf(x);
    k = Math.min(Number(k) || 0, Math.max(0, x.lines.length - 1)); const L = x.lines[k];
    const href = (j) => '#/match/item/' + xs[j].id;
    const lineHref = (l) => '#/' + (l.machine === 'Sisu' ? 'sisu' : 'deutz') + '/onderdeel/' + l.part_index;
    const pageImg = (l) => l.machine === 'Sisu' ? viewImg(l.source_photo) : dzView(l.source_photo);
    const E = VRBY[x.id], tag = E ? vrTag(E) : x.group === 'geen' ? '<span class="tag nomatch">GEEN MATCH · blijft ongekoppeld</span>' : candTag;
    const rec = INVR[x.photo] || {}, b = bigNum(rec);
    const tabs = '<div class="mttabs" data-testid="mt-tabs"><a class="iconbtn back" href="#/match" aria-label="Matching-tegels" style="display:flex;align-items:center;justify-content:center;text-decoration:none">←</a>' +
      GKEYS.map((gk) => '<a class="mttab g-' + gk + (gk === x.group ? ' on' : '') + '" data-testid="mt-tab-' + gk + '" href="#/match/' + gk + '"><b>' + MT.filter((y) => y.group === gk).length + '</b><span>' + GSHORT[gk] + '</span></a>').join('') + '</div>';
    return tabs + '<div class="mtswipe" data-testid="mt-swipe" data-prev="' + (pos > 0 ? href(pos - 1) : '') + '" data-next="' + (pos < xs.length - 1 ? href(pos + 1) : '') + '">' +
      '<div class="mtnav"><a class="btn small' + (pos > 0 ? '' : ' dis') + '" data-testid="mt-prev" href="' + (pos > 0 ? href(pos - 1) : '#/match/' + x.group) + '">‹</a><div class="mtpos" data-testid="mt-pos"><b>' + esc(b.n || x.id) + '</b><small>' + (pos + 1) + ' van ' + xs.length + ' · ' + esc(x.id) + ' · ← swipe →</small></div><a class="btn small' + (pos < xs.length - 1 ? '' : ' dis') + '" data-testid="mt-next" href="' + (pos < xs.length - 1 ? href(pos + 1) : '#/match/' + x.group) + '">›</a></div>' +
      '<p class="mtlabels" data-testid="mt-item-tag">' + tag + ' <span class="tag reason" data-testid="mt-reason">' + esc(MT_SUBS[x.sub]) + '</span></p>' +
      (x.known_bad_example ? '<div class="warnbox"><b>Bekend voorbeeld van een foute match.</b> 8368 67391 staat in geen van beide catalogi. Blijft ongekoppeld.</div>' : '') +
      '<div class="side big">' +
        '<div class="pane"><h3>📦 Inventarisfoto</h3><a href="#/foto/inv/' + enc(x.photo) + '"><img data-testid="mt-inv-photo" src="data/inventaris/' + enc(x.photo) + '" alt="Inventarisfoto ' + esc(x.id) + '"></a><p class="hint" style="margin:6px 4px 0">' + esc(shortName(rec)) + '<br>Tik: groot + bestandsnaam</p></div>' +
        (L ? '<div class="pane"><h3>📄 Catalogus' + (x.lines_kind === 'near' ? ' (bijna-nummer)' : '') + '</h3><a href="#/foto/' + (L.machine === 'Sisu' ? 'sisu' : 'deutz') + '/' + enc(L.source_photo) + '"><img data-testid="mt-cat-page" src="' + pageImg(L) + '" alt="Catalogusbladzijde ' + esc(L.page_code) + '"></a><p class="hint" style="margin:6px 4px 0">' + esc(L.machine + ' ' + L.page_code) + '<br>pos ' + esc(L.pos || '—') + ' · ' + esc(L.part_number_printed) + (x.lines.length > 1 ? '<br><a href="#/match/item/' + x.id + '/' + ((k + 1) % x.lines.length) + '">regel ' + (k + 1) + '/' + x.lines.length + ' · volgende ›</a>' : '') + '</p></div>'
           : '<div class="pane"><h3>📄 Catalogus</h3><div class="empty-photo"><div style="font-size:2rem">—</div><b>Geen regel genoemd</b><span class="small">De proef noemde geen catalogusregel.</span></div></div>') +
      '</div>' + (E ? vrBox(E) : '') + rcBox(x) +
      '<details class="info more" data-testid="mt-more"><summary>Meer over dit item</summary><div>' +
        '<div class="card"><h2>Op het label (zoals geschreven)</h2><dl class="kv"><dt>Nummers</dt><dd>' + (esc(x.numbers_as_written) || '<span class="muted">geen nummer</span>') + '</dd><dt>Labeltekst</dt><dd>' + (esc(x.label_text_as_written) || '—') + '</dd></dl></div>' +
        '<div class="card"><h2>Uitkomst proef</h2><dl class="kv"><dt>Proefresultaat</dt><dd>' + esc(TRIAL_TXT[x.trial_result] || x.trial_result) + (x.machine ? ' · ' + esc(x.machine) : '') + '</dd>' +
          (x.matched_number ? '<dt>Gevonden nummer</dt><dd>' + esc(x.matched_number) + '</dd>' : '') +
          '<dt>Groep</dt><dd>' + esc(G.t) + ' · ' + esc(MT_SUBS[x.sub]) + '</dd><dt>Notitie proef</dt><dd>' + (esc(x.reason_or_note) || '—') + '</dd></dl></div>' +
        (x.lines.length ? '<div class="card" data-testid="mt-lines"><h2>' + (x.lines_kind === 'near' ? 'Regel die de proef als bijna-nummer noemt' : 'Catalogusregel' + (x.lines.length > 1 ? 's' : '') + ' die de proef noemt') + '</h2><ul class="secs">' +
          x.lines.map((l, j) => '<li' + (j === k ? ' style="background:var(--chip)"' : '') + ' data-href="#/match/item/' + x.id + '/' + j + '"><span class="code">' + esc(l.part_number_printed) + '</span><span class="t">' + esc(l.name_en) + '<small>' + esc(l.machine + ' ' + l.page_code + ' · pos ' + (l.pos || '—')) + (j === k ? ' · staat hierboven' : ' · tik om naast de foto te zetten') + '</small></span><a class="btn small" style="flex:none;min-height:40px" href="' + lineHref(l) + '">Regel</a></li>').join('') +
          '</ul><p class="hint">Catalogusaantal is geen voorraad aan boord.</p></div>' : '') +
        (E ? '<div class="card" style="background:var(--bg)" data-testid="mt-status"><b class="small">Stand van de inventarisfoto</b><dl class="kv"><dt>Status</dt><dd>ongekoppeld (niet aan een catalogusregel gekoppeld)</dd><dt>Aan boord</dt><dd>voorraad – door Rio goedgekeurd · aantal onbekend</dd></dl></div>' : '<div class="card" style="background:var(--bg)" data-testid="mt-status"><b class="small">Stand van de inventarisfoto (onveranderd)</b><dl class="kv"><dt>Status</dt><dd>ongekoppeld</dd><dt>Machine</dt><dd>geen</dd><dt>Aan boord</dt><dd><span class="muted">niet geteld</span></dd></dl></div>') +
      '</div></details>' +
      '<details class="info more" data-testid="mt-all"><summary>Alle ' + xs.length + ' in ' + esc(G.t.toLowerCase()) + '</summary><ul class="mtlist">' + xs.map((y, j) => { const bb = bigNum(INVR[y.photo] || {}); return '<li data-href="' + href(j) + '"' + (j === pos ? ' style="background:var(--chip)"' : '') + '><img loading="lazy" src="data/inventaris-thumbs/' + enc(y.photo) + '" alt=""><div><b>' + (esc(bb.n) || 'geen nummer') + '</b><small>' + esc(y.id) + (VRBY[y.id] ? ' · ✅ voorraad' : '') + ' · ' + esc(MT_SUBS[y.sub]) + rcSavedBadge(y.id) + '</small></div><span class="muted">›</span></li>'; }).join('') + '</ul></details>' +
      '</div>';
  },

  klussen() {
    return top('Klussen', 'Komt later', '#/') + '<p class="hint">Ruimte voor later. Er zijn nog geen klussen of minimums ingesteld.</p>' + MACHINES.map((m) => placeholderJobs(m.name)).join('');
  },
};



// --- Boek en index (v0.2.0): bladeren als een echt boek, 2 pagina's per scherm, index bij openen. ---
// Index komt alleen uit de boeken zelf: Sisu = de overgetypte secties (paginacode + titel) uit sisu-book.json;
// gedrukte index (sisu-index.json / deutz-index.json) wordt gebruikt zodra Data Merger Bot die schrijft in ../index-search/.
let PIDX = { sisu: null, deutz: null }; const PIDX_SRC = {};
const SEQ = {};
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/[\s\-–._/·,]+/g, '');

async function loadIndexes() {
  for (const m of ['sisu', 'deutz']) {
    try {
      const r = await fetch('data/index-search/' + m + '-index.json', { cache: 'no-store' });
      if (r.ok) { PIDX[m] = await r.json(); PIDX_SRC[m] = 'data/index-search/' + m + '-index.json'; }
    } catch (e) { /* nog niet aanwezig */ }
  }
}
// Gedrukte index lezen zonder iets aan te vullen: we pakken alleen velden die er echt in staan.
function printedEntries(m) {
  const d = PIDX[m]; if (!d) return [];
  const arr = Array.isArray(d) ? d : (d.entries || d.index || d.items || d.rows || []);
  if (!Array.isArray(arr)) return [];
  const pick = (o, ks) => { for (const k of ks) if (o[k] != null && String(o[k]).trim() !== '') return String(o[k]); return ''; };
  return arr.map((o) => {
    if (typeof o !== 'object' || !o) return null;
    const title = pick(o, ['title', 'name', 'label', 'text', 'entry', 'group_or_assembly', 'name_en', 'name_de', 'benennung']);
    const page = pick(o, ['page_code', 'page', 'printed_page', 'page_number', 'code', 'group', 'seite']);
    const photo = pick(o, ['photo', 'source_photo', 'page_photo', 'target_photo', 'file']);
    let pos = -1;
    if (photo) pos = SEQ[m].findIndex((p) => p.photo === photo);
    if (pos < 0 && page && m === 'sisu') pos = SEQ[m].findIndex((p) => p.code === page);
    return title || page ? { title, page, photo, pos, raw: o } : null;
  }).filter(Boolean);
}

function buildSeq() {
  const s = [];
  BOOK.sections.forEach((sec) => sec.sheets.forEach((sh) => s.push({ photo: sh.photo, code: sec.page_code, title: sec.title, section: sec.page_code,
    sheet: sh.sheets_total > 1 ? sheetLabel(sh) : '', rows: sh.rows.length, kind: 'sectie' })));
  BOOK.bookpages.forEach((b) => s.push({ photo: b.photo, code: b.page_code, title: b.title, section: null, sheet: '', rows: b.row_count, kind: 'tekst' }));
  SEQ.sisu = s;
  SEQ.deutz = DZ.pages.map((p) => ({ photo: p.photo, nr: p.nr, code: p.page_code, title: p.kind === 'parts' ? DZ.sections[p.section_nr - 1].title : 'Teileverwendung / Parts Cross Reference',
    sheet: p.sheet_in_group, kind: p.kind, section_nr: p.section_nr || 0, rows: p.row_count }));
  const posOf = {}; SEQ.deutz.forEach((p, i) => { posOf[p.photo] = i; });
  const ents = PIDX.deutz ? (PIDX.deutz.entries || []) : [];
  DZIS = ents.filter((e) => e.kind === 'section').map((e) => ({ label: e.label, code: e.code, src: e.source_photo, pos: e.source_photo in posOf ? posOf[e.source_photo] : -1,
    sec: DZ.sections.find((s) => norm(s.page_code) === norm(e.code)) }));
  // Kruisverwijzing: met source_photo → die catalogusbladzijde; zonder source_photo → het gedrukte indexblad (index_photo). Er wordt geen doelpagina verzonnen.
  DZX = ents.filter((e) => e.kind === 'cross_reference').map((e, k) => ({ k, tn: e.label, etl: e.code, sheet: e.printed_page, src: e.source_photo, idxp: e.index_photo,
    via: e.source_photo ? 'catalogus' : (e.index_photo in posOf ? 'indexblad' : 'geen'),
    pos: e.source_photo ? (e.source_photo in posOf ? posOf[e.source_photo] : -1) : (e.index_photo in posOf ? posOf[e.index_photo] : -1) }));
  window.__dzxStats = { total: DZX.length, catalogus: DZX.filter((x) => x.via === 'catalogus' && x.pos >= 0).length, indexblad: DZX.filter((x) => x.via === 'indexblad' && x.pos >= 0).length, geen: DZX.filter((x) => x.pos < 0).length, sections: DZIS.length };
}

// v0.5.0: de eigen gedrukte regels van één boekpagina (dezelfde regels als op de losse paginaweergave), niet de hele sectie.
function pageRowIdx(m, photo) {
  if (m === 'sisu') {
    const sec = BOOK.sections.find((s) => s.sheets.some((sh) => sh.photo === photo));
    if (sec) return sec.sheets.find((sh) => sh.photo === photo).rows;
    const bp = BOOK.bookpages.find((b) => b.photo === photo); return bp ? bp.rows : [];
  }
  return DZP.map((r, i) => r.source_photo === photo ? i : -1).filter((i) => i >= 0);
}
function pageRowsList(m, p, k, isTarget) {
  const rows = pageRowIdx(m, p.photo); const SRC = m === 'sisu' ? PARTS : DZP;
  const lab = m === 'sisu' ? 'Sisu ' + (p.code ? esc(p.code) : 'geen code') + (p.sheet ? ' · ' + esc(p.sheet) : '') : 'Foto ' + (k + 1) + (p.code ? ' · ' + esc(p.code) : ' · index ' + esc(p.sheet));
  const head = '<h3>' + lab + (rows.length ? ' · ' + rows.length + ' regels' : '') + '</h3>';
  if (!rows.length) return '<div class="card pagerows norows" data-testid="pagerows" data-photo="' + esc(p.photo) + '">' + head + '<p class="muted small">' + (m === 'deutz' && p.kind !== 'parts' ? 'Indexblad (Parts Cross Reference): geen onderdeelregels op deze pagina.' : 'Geen onderdeelregels op deze pagina.') + '</p></div>';
  return '<div class="card pagerows' + (isTarget ? ' target' : '') + '" data-testid="pagerows" data-photo="' + esc(p.photo) + '" data-count="' + rows.length + '">' + head +
    '<table class="parts mini"><thead><tr><th>Pos</th><th>Bestelnr.</th><th>Omschrijving</th></tr></thead><tbody>' +
    rows.map((i) => { const r = SRC[i];
      return '<tr data-href="#/' + m + '/onderdeel/' + i + '"><td class="pos">' + esc(r.pos) + '</td><td class="pn">' + (esc(r.part_number_printed) || '<span class="muted">—</span>') + ((VRPART[m + ':' + i] || { exact: [] }).exact.length ? ' <span class="tag vr sm" title="voorraad aan boord">✅</span>' : '') + '</td><td>' +
        (r.included_in_assembly === 'yes' ? '<span class="plus">+ </span>' : '') + (esc(r.name_en) || '<span class="muted">(geen Engelse naam gedrukt)</span>') + '</td></tr>'; }).join('') +
    '</tbody></table></div>';
}
const bookRowsBlock = (m, ks, i) => '<div class="pagerowswrap" data-testid="pagerows-wrap"><p class="hint" style="margin:10px 2px 2px">Gedrukte onderdeelregels per pagina, onder het opengeslagen boek. Elke lijst hoort alleen bij de pagina met hetzelfde nummer. Tik op een regel voor details; het catalogusaantal is geen voorraad.</p>' +
  ks.filter((k) => SEQ[m][k]).map((k) => pageRowsList(m, SEQ[m][k], k, k === i)).join('') + '</div>';
const bookImg = (m, photo) => m === 'sisu' ? viewImg(photo) : dzView(photo);
const zoomHref = (m, photo) => '#/foto/' + m + '/' + enc(photo);
const pageCaption = (m, p, i) => m === 'sisu'
  ? '<b>' + (p.code ? esc(p.code) : '<span class="muted">geen code</span>') + '</b> · ' + esc(p.title) + (p.sheet ? '<br><small>' + esc(p.sheet) + '</small>' : '')
  : '<b>Foto ' + (i + 1) + '</b>' + (p.code ? ' · ' + esc(p.code) : ' · index ' + esc(p.sheet)) + '<br><small>' + esc(p.title) + (p.kind === 'parts' && p.sheet ? ' · blad ' + esc(p.sheet) : '') + '</small>';

// Zoek-suggesties (autofill), alleen uit wat in het boek staat.
function suggestions(m) {
  if (SEQ['_sg_' + m]) return SEQ['_sg_' + m];
  const out = [];
  if (m !== 'deutz') printedEntries(m).forEach((e) => out.push({ label: e.title || e.page, sub: 'gedrukte index' + (e.page ? ' · ' + e.page : '') + (e.pos < 0 ? ' · pagina niet aan een foto gekoppeld' : ''), key: norm(e.title + e.page), pos: e.pos, kind: 'idx' }));
  if (m === 'sisu') {
    SEQ.sisu.forEach((p, i) => { if (p.kind === 'sectie' && p.sheet && !p.sheet.startsWith('Blad 1')) return;
      out.push({ label: p.title, sub: (p.code ? p.code : 'geen paginacode') + (p.kind === 'tekst' ? ' · boekpagina' : ' · sectie'), key: norm(p.title + p.code), pos: i, kind: 'sec' }); });
    PARTS.forEach((r, k) => { const i = SEQ.sisu.findIndex((p) => p.photo === r.source_photo); if (!r.name_en && !r.part_number) return;
      out.push({ label: (r.name_en || r.name_fi) + (r.part_number_printed ? ' · ' + r.part_number_printed : ''), sub: (r.page_code || 'geen code') + (r.pos ? ' pos ' + r.pos : '') + ' · ' + r.name_fi + ' · ' + r.name_de,
        key: norm(r.name_en + r.name_fi + r.name_de + r.name_sv + r.part_number + r.page_code), pos: i, part: k, kind: 'part' }); });
  }
  if (m === 'deutz') {
    DZIS.forEach((e) => out.push({ label: e.label, sub: 'sectie · ' + e.code + (e.sec ? ' · ' + e.sec.row_count + ' regels' : ''), key: norm(e.label + e.code), pos: e.pos, kind: 'sec' }));
    DZP.forEach((r, k) => { const i = SEQ.deutz.findIndex((p) => p.photo === r.source_photo);
      out.push({ label: (r.name_en || r.name_de) + (r.part_number_printed ? ' · ' + r.part_number_printed : ''), sub: r.page_code + (r.pos ? ' pos ' + r.pos : '') + ' · ' + r.name_de,
        key: norm(r.name_en + r.name_de + r.name_fr + r.name_es + r.part_number + r.page_code), pos: i, part: k, kind: 'part', m: 'deutz' }); });
    DZX.forEach((x) => out.push({ label: x.tn, sub: 'Parts Cross Reference · ETL ' + x.etl + ' · blad ' + x.sheet + (x.via === 'catalogus' ? ' · opent catalogusbladzijde' : ' · opent indexblad (geen catalogusbladzijde gefotografeerd)'),
      key: norm(x.tn + ' ' + x.etl), pos: x.pos, href: xrefHref(x), kind: 'idx' }));
  }
  return (SEQ['_sg_' + m] = out);
}
function findSugg(m, q, n) {
  const s = norm(q); if (!s) return [];
  const all = suggestions(m); const starts = [], has = [];
  all.forEach((x) => { const lk = norm(x.label); if (lk.startsWith(s)) starts.push(x); else if (x.key.includes(s)) has.push(x); });
  if (!starts.length && !has.length && s.length >= 3) { // kleine typfouten: letters in volgorde, max 2 ertussen
    const re = new RegExp(s.split('').map((c) => c.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')).join('.{0,2}'));
    all.forEach((x) => { if (re.test(x.key)) has.push(x); });
  }
  return starts.concat(has).slice(0, n || 10);
}
const suggHref = (m, x) => x.href || (x.pos >= 0 ? '#/boek/' + m + '/' + (x.pos + 1) : '');
const xrefHref = (x) => x.pos < 0 ? '' : '#/boek/deutz/' + (x.pos + 1) + (x.via === 'indexblad' ? '/x' + x.k : '');
function suggList(m, q) {
  const xs = findSugg(m, q, 10);
  if (!q) return '';
  if (!xs.length) return '<div class="sugg"><div class="si muted">' + (m === 'deutz' && !PIDX.deutz ? 'Niets gevonden. De gedrukte Deutz-index is nog niet geladen; zoeken op naam kan pas daarna.' : 'Niets gevonden.') + '</div></div>';
  return '<div class="sugg" role="listbox">' + xs.map((x) => '<div class="si" role="option" data-href="' + suggHref(m, x) + '">' +
    '<span>' + esc(x.label) + '</span><small>' + esc(x.sub) + '</small>' + (x.kind === 'part' ? '<a class="small" href="#/' + m + '/onderdeel/' + x.part + '">onderdeel ›</a>' : '') + '</div>').join('') + '</div>';
}

// Paginanummer → positie. Sisu: gedrukte paginacode (exact). Deutz: fotonummer in bestandsvolgorde.
function jumpTarget(m, v) {
  v = String(v || '').trim(); if (!v) return -1;
  if (m === 'sisu') {
    const i = SEQ.sisu.findIndex((p) => p.code && p.code.toLowerCase() === v.toLowerCase());
    if (i >= 0) return i;
    return SEQ.sisu.findIndex((p) => p.code && norm(p.code) === norm(v));
  }
  if (/^(foto\s*)?\d{1,3}$/i.test(v)) { const n = parseInt(v.replace(/^foto\s*/i, ''), 10); return n >= 1 && n <= SEQ.deutz.length ? n - 1 : -1; }
  const s = norm(v); if (s.length < 4) return -1;
  let i = SEQ.deutz.findIndex((p) => p.code && norm(p.code) === s); if (i >= 0) return i;
  return SEQ.deutz.findIndex((p) => p.code && norm(p.code).endsWith(s));
}
const jumpHint = (m) => m === 'sisu' ? 'Gedrukte paginacode, bijv. 21-15-54 of 45' : 'Fotonummer 1–' + SEQ.deutz.length + ' (fotovolgorde) of groepscode, bijv. 01 - 0502 5921 of 0502 5921';

function toolbar(m) {
  return '<div class="booktools" data-m="' + m + '">' +
    '<div class="row" style="margin:0"><a class="btn small" style="flex:none" href="#/index/' + m + '" data-testid="to-index">☰ Index</a>' +
    '<form class="jump" data-m="' + m + '" style="display:flex;gap:6px;flex:1;margin:0"><input name="p" inputmode="text" placeholder="' + (m === 'sisu' ? 'Pagina / code' : 'Fotonr. of code') + '" aria-label="' + esc(jumpHint(m)) + '" style="min-height:44px;margin:0"><button class="btn small primary" style="flex:none">Ga</button></form></div>' +
    '<div class="sbox"><input class="bq" data-m="' + m + '" type="search" autocomplete="off" placeholder="' + (m === 'sisu' ? 'Zoek naam of bestelnummer…' : (PIDX.deutz ? 'Zoek naam, bestelnummer of indexnummer…' : 'Zoek naam of bestelnummer…')) + '" style="min-height:44px"><div class="sres"></div></div>' +
    '<div class="jmsg hint" style="margin:2px 0 0"></div></div>';
}

function deutzIndexHtml() {
  if (!DZIS.length && !DZX.length) return '<div class="card placeholder" data-testid="printed-index-missing"><h2>Index nog niet geladen</h2></div>';
  const st = window.__dzxStats;
  let h = '<div class="card" data-testid="deutz-index-sections"><h2>Secties (koppen uit het boek)</h2><p class="hint">Het boek heeft geen gedrukte inhoudsopgave. Dit zijn de ' + DZIS.length + ' groepskoppen zoals gedrukt (uit ' + esc(PIDX_SRC.deutz) + '). Tik om het boek op die plek te openen, of "Lijst" voor de onderdeelregels.</p><ul class="secs">' +
    DZIS.map((e) => '<li' + (e.pos >= 0 ? ' data-href="#/boek/deutz/' + (e.pos + 1) + '"' : '') + '><span class="code">' + esc(e.code) + '</span><span class="t">' + esc(e.label) + '<small>foto ' + (e.pos + 1) + (e.sec ? ' · ' + e.sec.row_count + ' regels' : '') + '</small></span>' +
      (e.sec ? '<a class="btn small" style="flex:none;min-height:40px" href="#/deutz/sectie/' + e.sec.nr + '">Lijst</a>' : '') + '</li>').join('') + '</ul></div>';
  const sheets = [...new Set(DZX.map((x) => x.idxp))];
  h += '<details class="info xmain" data-testid="deutz-xref"><summary>Teileverwendung / Parts Cross Reference · ' + st.total + ' nummers · zoek op nummer</summary><div><p class="hint">De gedrukte onderdeelnummer-index achter in het boek: ' + st.total + ' regels op ' + sheets.length + ' bladen. ' +
    st.catalogus + ' regels openen de catalogusbladzijde van hun groep. ' + st.indexblad + ' regels hebben geen gefotografeerde catalogusbladzijde: die openen het gedrukte indexblad waar de regel staat. Er wordt geen doelpagina verzonnen.' + (st.geen ? ' ' + st.geen + ' regels openen niets.' : '') + '</p>' +
    '<input class="search xq" type="search" autocomplete="off" placeholder="Zoek TN/PN of ETL-nummer…" data-testid="xref-search"><div class="xqres" data-testid="xref-results"></div>' +
    '<p class="hint">Of blader per indexblad (nummer = TN/PN zoals gedrukt; bij een vervolgregel het nummer erboven).</p>' +
    sheets.map((ph) => { const xs = DZX.filter((x) => x.idxp === ph); const p = SEQ.deutz.findIndex((q) => q.photo === ph);
      return '<details class="xs" data-xsheet="' + esc(ph) + '"><summary>Blad ' + esc(xs[0].sheet) + ' · ' + xs.length + ' regels · foto ' + (p + 1) + '</summary><ul class="secs"></ul></details>'; }).join('') + '</div></details>';
  return h;
}
function xrefItem(x) { const sec = x.via === 'catalogus' ? DZ.sections.find((s) => s.sheets.some((sh) => sh.photo === x.src)) : null;
  return '<li class="xrow" data-xref="' + x.k + '"' + (x.pos >= 0 ? ' data-href="' + xrefHref(x) + '"' : '') + '><span class="code">' + esc(x.tn) + '</span><span class="t">ETL ' + esc(x.etl) + ' · blad ' + esc(x.sheet) +
    (x.via === 'catalogus' ? '<small>→ ' + esc(sec ? sec.page_code + ' · ' + sec.title : x.src) + ' (catalogusbladzijde)</small>' : '<small class="via-idx">opent het indexblad · geen catalogusbladzijde voor ETL ' + esc(x.etl) + ' gefotografeerd</small>') + '</span><span class="muted">›</span></li>'; }
document.addEventListener('input', (e) => { const q = e.target.closest && e.target.closest('.xq'); if (!q) return; const s = norm(q.value); const box = q.parentElement.querySelector('.xqres');
  if (s.length < 3) { box.innerHTML = s ? '<p class="hint">Typ minstens 3 tekens.</p>' : ''; return; }
  const hits = DZX.filter((x) => norm(x.tn + ' ' + x.etl).includes(s));
  box.innerHTML = '<p class="hint">' + hits.length + ' gevonden' + (hits.length > 40 ? ' (eerste 40)' : '') + '</p><ul class="secs">' + hits.slice(0, 40).map(xrefItem).join('') + '</ul>'; });
function xrefRows(ph) {
  return DZX.filter((x) => x.idxp === ph).map((x) => { const sec = x.via === 'catalogus' ? DZ.sections.find((s) => s.sheets.some((sh) => sh.photo === x.src)) : null;
    return '<li class="xrow" data-xref="' + x.k + '"' + (x.pos >= 0 ? ' data-href="' + xrefHref(x) + '"' : '') + '><span class="code">' + esc(x.tn) + '</span><span class="t">ETL ' + esc(x.etl) +
      (x.via === 'catalogus' ? '<small>→ ' + esc(sec ? sec.page_code + ' · ' + sec.title : x.src) + ' (catalogusbladzijde)</small>' : '<small class="via-idx">opent dit indexblad · geen catalogusbladzijde voor ETL ' + esc(x.etl) + ' gefotografeerd</small>') + '</span><span class="muted">›</span></li>'; }).join('');
}
document.addEventListener('toggle', (e) => { const d = e.target; if (!d.matches || !d.matches('details[data-xsheet]') || !d.open) return; const ul = d.querySelector('ul'); if (!ul.children.length) ul.innerHTML = xrefRows(d.dataset.xsheet); }, true);

const screensBook = {
  index(m) {
    const M = MACHINES.find((x) => x.id === m); if (!M) return screens.home();
    const last = Number(sessionStorage.getItem('boek.' + m) || 0);
    let h = top(M.ico + ' ' + M.name + ' · index', m === 'sisu' ? esc(BOOK.book) : 'Deutz onderdelenboek · ' + SEQ.deutz.length + ' paginafoto\'s', '#/') + toolbar(m) +
      '<div class="row"><a class="btn primary" href="#/boek/' + m + '/1" data-testid="open-book">📖 Boek openen</a>' + (last > 1 ? '<a class="btn" href="#/boek/' + m + '/' + last + '">↩ Verder bij ' + (m === 'sisu' ? esc(SEQ.sisu[last - 1].code || SEQ.sisu[last - 1].title) : 'foto ' + last) + '</a>' : '') + '</div>';
    const pe = m === 'deutz' ? [] : printedEntries(m);
    if (m === 'deutz') { h += deutzIndexHtml(); } else if (pe.length) {
      h += '<div class="card" data-testid="printed-index"><h2>Gedrukte index</h2><p class="hint">Uit ' + esc(PIDX_SRC[m]) + ' · ' + pe.length + ' regels, zoals gelezen uit het boek.</p><ul class="secs">' +
        pe.map((e) => '<li' + (e.pos >= 0 ? ' data-href="#/boek/' + m + '/' + (e.pos + 1) + '"' : '') + '><span class="code">' + esc(e.page || '—') + '</span><span class="t">' + esc(e.title) + (e.pos < 0 ? '<small>pagina niet aan een foto gekoppeld</small>' : '') + '</span>' + (e.pos >= 0 ? '<span class="muted">›</span>' : '') + '</li>').join('') + '</ul></div>';
    } else {
      h += '<div class="card placeholder" data-testid="printed-index-missing"><h2>Gedrukte index nog niet geladen</h2><p class="muted">De index uit het ' + M.name + '-boek wordt nog uitgelezen. Zodra die er is, verschijnt hij hier.</p></div>';
    }
    if (m === 'sisu') {
      h += '<div class="card" data-testid="sisu-sections"><h2>Secties in het boek</h2><p class="hint">Paginacodes en titels zoals overgetypt uit het boek, in boekvolgorde. Tik om het boek op die plek te openen.</p><ul class="secs">' +
        BOOK.sections.map((s) => { const i = SEQ.sisu.findIndex((p) => p.section === s.page_code);
          return '<li data-href="#/boek/sisu/' + (i + 1) + '"><span class="code">' + esc(s.page_code) + '</span><span class="t">' + esc(s.title) + '<small>' + (s.sheets.length > 1 ? s.sheets.length + ' bladen · ' : '') + s.row_count + ' regels</small></span><a class="btn small" style="flex:none;min-height:40px" href="#/sisu/sectie/' + enc(s.page_code) + '">Lijst</a></li>'; }).join('') + '</ul></div>' +
        '<div class="card"><h2>Boekpagina\'s zonder onderdelenlijst</h2><p class="hint">In het boek-bladeren achter de secties gezet. Hun plek in het papieren boek is niet uit de paginacodes af te leiden.</p><ul class="secs">' +
        SEQ.sisu.map((p, i) => p.kind !== 'tekst' ? '' : '<li data-href="#/boek/sisu/' + (i + 1) + '"><span class="code">' + (p.code ? 'p. ' + esc(p.code) : '—') + '</span><span class="t">' + esc(p.title) + '<small>' + (p.code ? '' : 'geen paginacode gedrukt · ') + (p.rows ? p.rows + ' onderdeelregel' : 'geen onderdeelregels') + '</small></span><span class="muted">›</span></li>').join('') + '</ul></div>';
    } else {
      h += '<div class="card"><h2>Bladeren op fotovolgorde</h2><p>Spring op <b>fotonummer</b> of op een gedrukte <b>groepscode</b>.</p><p class="hint">Fotonummer = plek in de bestandsvolgorde (tijdstip van de foto). De groepsnummers lopen daarin op van 01 tot 90, maar het boek heeft geen gedrukt paginanummer of inhoudsopgave: de boekvolgorde is niet bevestigd.</p>' +
        '<div class="chips">' + [1, 50, 100, 150, 200, 250, 275, 300].filter((n) => n <= SEQ.deutz.length).map((n) => '<a class="chip" href="#/boek/deutz/' + n + '" style="text-decoration:none">foto ' + n + '</a>').join('') + '</div></div>';
    }
    h += '<div class="row"><a class="btn" href="#/' + m + '">' + (m === 'sisu' ? '🔧 Onderdelen, ongekoppeld & klussen' : '🗂 Machinepagina (alle foto\'s)') + '</a></div>';
    return h;
  },

  boek(m, n) {
    const S = SEQ[m]; if (!S) return screens.home();
    const [nn, extra] = String(n || '').split('/'); const xr = extra && /^x\d+$/.test(extra) ? DZX[Number(extra.slice(1))] : null;
    const i = Math.min(Math.max(1, parseInt(nn, 10) || 1), S.length) - 1;
    sessionStorage.setItem('boek.' + m, i + 1);
    const L = i - (i % 2), R = L + 1; // spreads: 1-2, 3-4, …
    const side = (k, cls) => { const p = S[k];
      if (!p) return '<div class="bp ' + cls + ' blank"><div class="bimg"><span class="muted small">einde</span></div></div>';
      return '<div class="bp ' + cls + (k === i ? ' target' : '') + '" data-pos="' + (k + 1) + '"><div class="bimg"><img src="' + bookImg(m, p.photo) + '" alt="' + esc(p.photo) + '"></div>' +
        '<div class="bcap">' + pageCaption(m, p, k) + '</div></div>'; };
    const pre = [L - 2, L - 1, R + 1, R + 2].filter((k) => S[k]).map((k) => '<link rel="prefetch" href="' + bookImg(m, S[k].photo) + '">').join('');
    const where = m === 'sisu' ? 'Blad ' + (L + 1) + (S[R] ? '–' + (R + 1) : '') + ' van ' + S.length + ' (boekvolgorde)' : 'Foto ' + (L + 1) + (S[R] ? '–' + (R + 1) : '') + ' van ' + S.length + ' · fotovolgorde (boekvolgorde niet bevestigd)';
    const links = [L, R].filter((k) => S[k]).map((k) => { const p = S[k];
      return '<div class="pane-links"><a class="btn small" href="' + zoomHref(m, p.photo) + '">🔍 Vergroot</a>' + (m === 'sisu' && p.section ? '<a class="btn small" href="#/sisu/sectie/' + enc(p.section) + '">Onderdelen</a>' : m === 'sisu' ? '<a class="btn small" href="#/sisu/pagina/' + enc(p.photo) + '">Pagina</a>' : p.section_nr ? '<a class="btn small" href="#/deutz/sectie/' + p.section_nr + '">Onderdelen</a>' : '<a class="btn small" href="#/deutz/pagina/' + enc(p.photo) + '">Indexblad</a>') + '</div>'; }).join('');
    const xb = xr && m === 'deutz' ? '<div class="card xbanner" data-testid="xref-banner"><b>Index: ' + esc(xr.tn) + ' · ETL ' + esc(xr.etl) + '</b><br><span class="small">Deze regel staat op indexblad ' + esc(xr.sheet) + ' (foto ' + (xr.pos + 1) + ', omlijnd). Voor ETL ' + esc(xr.etl) + ' is geen catalogusbladzijde gefotografeerd, dus je ziet het gedrukte indexblad. Er is geen doelpagina verzonnen.</span></div>' : '';
    return top((m === 'sisu' ? 'Sisu' : 'Deutz') + ' · boek', where, '#/index/' + m) + toolbar(m) + xb + pre +
      '<div class="spread" data-m="' + m + '" data-l="' + (L + 1) + '" data-testid="spread">' + side(L, 'left') + side(R, 'right') +
        '<div class="turn prev" aria-hidden="true">' + (L > 0 ? '‹' : '') + '</div><div class="turn next" aria-hidden="true">' + (S[R + 1] ? '›' : '') + '</div></div>' +
      '<p class="hint" style="text-align:center">Tik rechts = volgende twee pagina\'s · tik links = terug</p>' +
      '<div class="spreadlinks">' + links + '</div>' +
      '<div class="row"><button class="btn" data-turn="-1" ' + (L > 0 ? '' : 'disabled') + '>‹ Terug</button><button class="btn primary" data-turn="1" ' + (S[R + 1] ? '' : 'disabled') + '>Verder ›</button></div>' +
      bookRowsBlock(m, [L, R], i);
  },
};

function turnBook(dir) {
  const sp = document.querySelector('.spread'); if (!sp) return;
  const m = sp.dataset.m, L = Number(sp.dataset.l), n = L + dir * 2;
  if (n < 1 || n > SEQ[m].length) return;
  location.hash = '#/boek/' + m + '/' + n;
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-turn]'); if (t) { turnBook(Number(t.dataset.turn)); return; }
  const sp = e.target.closest('.spread'); if (!sp) return;
  const r = sp.getBoundingClientRect(); turnBook(e.clientX - r.left > r.width / 2 ? 1 : -1);
});
let tx = null;
document.addEventListener('touchstart', (e) => { if (e.target.closest('.spread')) tx = e.touches[0].clientX; }, { passive: true });
document.addEventListener('touchend', (e) => { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; tx = null; if (Math.abs(dx) > 50) { e.preventDefault(); turnBook(dx < 0 ? 1 : -1); } });
document.addEventListener('keydown', (e) => { if (!document.querySelector('.spread') || /INPUT/.test(document.activeElement.tagName)) return; if (e.key === 'ArrowRight') turnBook(1); if (e.key === 'ArrowLeft') turnBook(-1); });
document.addEventListener('input', (e) => {
  const q = e.target.closest && e.target.closest('.bq'); if (!q) return;
  q.parentElement.querySelector('.sres').innerHTML = suggList(q.dataset.m, q.value);
});
document.addEventListener('keydown', (e) => {
  const q = e.target.closest && e.target.closest('.bq'); if (!q || e.key !== 'Enter') return;
  const first = q.parentElement.querySelector('.si[data-href]:not([data-href=""])'); if (first) { e.preventDefault(); location.hash = first.dataset.href; }
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form.jump'); if (!f) return; e.preventDefault();
  const m = f.dataset.m, v = f.elements.p.value, i = jumpTarget(m, v);
  const msg = f.closest('.booktools').querySelector('.jmsg');
  if (i < 0) { msg.innerHTML = '<span class="warnbox" style="display:inline-block;padding:4px 8px">“' + esc(v) + '” niet gevonden. ' + esc(jumpHint(m)) + '.</span>'; return; }
  location.hash = '#/boek/' + m + '/' + (i + 1);
});

// --- Controlescherm (TEST): mens beslist, niets wordt gekoppeld. Keuzes staan apart in localStorage, nooit in inventaris.json. ---
const REVIEW_KEY = 'onderdelen.review-test.v1';
const reviewChoices = () => { try { return JSON.parse(localStorage.getItem(REVIEW_KEY) || '{}'); } catch (e) { return {}; } };
const CHOICE_TXT = {
  wrong: ['Fout', 'Keuze "Fout" genoteerd (test). Blijft ongekoppeld.'],
  unsure: ['Onzeker', 'Keuze "Onzeker" genoteerd (test). Blijft ongekoppeld.'],
  match: ['Match', 'Keuze "Match" alleen genoteerd als test. Er is niets gekoppeld, geen machine toegewezen en niets als aan boord geteld.'],
};
const rvBtn = (c, cls, label, en, id) => '<button class="btn big ' + cls + '" data-review="' + c + '" data-id="' + esc(id) + '"><span>' + label + '</span><small style="font-weight:400;font-size:.7rem">' + en + '</small></button>';
async function renderReview() {
  let R;
  try { R = await fetch('data/review-test.json').then((r) => { if (!r.ok) throw new Error('review'); return r.json(); }); } catch (e) { R = { items: [] }; }
  const items = (R.items || []);
  let h = top('Controle', 'TEST · mens beslist · geen koppeling', '#/');
  h += '<div class="banner"><b>Testscherm – geen echte match</b><br><span class="small">Hier kijk je zelf naar de foto van het onderdeel en de boekpagina. Er is nog geen lijst met goedgekeurde kandidaten. Wat je kiest, koppelt niets en telt niets als voorraad aan boord.</span></div>';
  if (!items.length) {
    return h + '<div class="card placeholder" data-testid="review-empty"><h2>🗒 Niets te controleren</h2><p class="muted">Er staan geen kandidaten in de wachtrij. Er is dus ook niets om goed of af te keuren.</p><p class="hint">Er wordt niets verzonnen: zonder goedgekeurde kandidaten blijft deze lijst leeg. Alle ' + INV.shared.length + ' inventarisfoto\'s blijven ongekoppeld.</p></div>';
  }
  const ch = reviewChoices();
  h += '<p class="hint">' + items.length + ' testitem' + (items.length > 1 ? 's' : '') + ' in de wachtrij</p>';
  items.forEach((it) => {
    const row = PARTS[it.sisu_part_index]; const inv = INV.shared.find((x) => x.file === it.inventory_file);
    const mine = ch[it.id];
    h += '<div class="card" data-testid="review-item"><span class="tag review">TEST · geen bevestigde match</span>' +
      '<div class="side">' +
        '<div class="pane"><h3>📦 Foto onderdeel (hele foto)</h3><a href="#/foto/inv/' + enc(it.inventory_file) + '"><img data-testid="rv-part-photo" src="data/inventaris/' + enc(it.inventory_file) + '" alt="Inventarisfoto ' + esc(it.inventory_file) + '"></a><p class="hint" style="margin:6px 4px 0">' + esc(it.inventory_file) + '<br>Tik om te vergroten.</p></div>' +
        '<div class="pane"><h3>📄 Boekpagina</h3><a href="#/foto/sisu/' + enc(it.manual_photo) + '"><img data-testid="rv-manual-page" src="' + viewImg(it.manual_photo) + '" alt="Sisu boekpagina ' + esc(it.manual_photo) + '"></a><p class="hint" style="margin:6px 4px 0">' + esc(it.manual_photo) + ' · ' + esc(it.page_code) + '<br>Tik om te vergroten.</p></div>' +
      '</div>' +
      '<dl class="kv"><dt>Boek</dt><dd>' + esc(it.page_code) + ' · pos ' + esc(it.pos) + ' · ' + esc(it.part_number_printed) + (row ? ' · ' + esc(row.name_en) : '') + '</dd>' +
      '<dt>Vraag</dt><dd>Is dit hetzelfde onderdeel als op de boekpagina?</dd></dl>' +
      '<p class="hint">' + esc(it.why) + '</p>' +
      '<div class="rvbtns" role="group" aria-label="Jouw keuze">' + rvBtn('wrong', 'danger', '✗ Fout', 'wrong', it.id) + rvBtn('unsure', '', '? Onzeker', 'unsure', it.id) + rvBtn('match', 'primary', '✓ Match', 'match', it.id) + '</div>' +
      '<div class="warnbox" data-testid="review-result" style="margin-top:8px;' + (mine ? '' : 'display:none') + '">' + (mine ? '<b>' + esc(CHOICE_TXT[mine.choice][0]) + '</b> – ' + esc(CHOICE_TXT[mine.choice][1]) : '') + '</div>' +
      '<div class="card" style="background:var(--bg)" data-testid="review-status"><b class="small">Stand van het onderdeel (onveranderd)</b><dl class="kv"><dt>Status</dt><dd>' + esc(inv ? inv.status : '?') + '</dd><dt>Machine</dt><dd>' + (inv && inv.machine ? esc(inv.machine) : 'geen') + '</dd><dt>Aan boord</dt><dd><span class="muted">niet geteld</span></dd></dl></div>' +
      '<div class="row"><button class="btn ghost small" data-review="reset" data-id="' + esc(it.id) + '">Testkeuze wissen</button></div></div>';
  });
  return h;
}
function showReview() {
  renderReview().then((html) => { if (!/^#\/review/.test(location.hash)) return; $main.innerHTML = html; });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-review]'); if (!b) return;
  const ch = reviewChoices(), id = b.dataset.id, c = b.dataset.review;
  if (c === 'reset') delete ch[id]; else ch[id] = { choice: c, at: new Date().toISOString(), test: true, is_inventory_match: false };
  localStorage.setItem(REVIEW_KEY, JSON.stringify(ch));
  showReview();
});

// Inventarisfoto's zoeken op bestandsnaam, labeltekst en nummers (overgetypt). Zoeken koppelt niets.
function filterInv(inp) {
  const s = norm(inp.value), g = sessionStorage.getItem('ginv') || ''; sessionStorage.setItem('qinv', inp.value); let n = 0;
  document.querySelectorAll('[data-testid=inv-grid] .ph').forEach((el) => { const hit = (!s || el.dataset.k.includes(s)) && (!g || el.dataset.g === g); el.classList.toggle('hide', !hit); if (hit) n++; });
  document.querySelectorAll('[data-ginv]').forEach((b) => b.classList.toggle('on', b.dataset.ginv === g));
  const c = document.querySelector('.invcount'); if (c) c.textContent = (s || g) ? n + ' van ' + INV.shared.length + ' foto\'s getoond' + (g ? ' · groep ' + GSHORT[g] + ' (proef)' : '') + (s ? ' · "' + inp.value + '"' : '') : INV.shared.length + ' foto\'s · alle doorzoekbaar';
}
document.addEventListener('input', (e) => { const q = e.target.closest && e.target.closest('.invq'); if (q) filterInv(q); });
window.__test = { VR: () => VR, VRPART: () => VRPART, filterInv: (i) => filterInv(i), xrefRows: (p) => xrefRows(p), xrefItem: (x) => xrefItem(x), DZX: () => DZX, shortName: (r) => shortName(r), bigNum: (r) => bigNum(r) }; // alleen voor tools/screenshots_v03.py

// Home-zoeken, telbalk-filter, swipe in Matching.
document.addEventListener('input', (e) => { const q = e.target.closest && e.target.closest('.hq'); if (!q) return; sessionStorage.setItem('qhome', q.value);
  document.querySelector('.hres').innerHTML = homeResults(q.value); document.querySelector('.hrest').style.display = q.value ? 'none' : ''; });
document.addEventListener('click', (e) => {
  const mo = e.target.closest('[data-hmore]'); if (mo) { const q = sessionStorage.getItem('qhome') || ''; const k = mo.dataset.hmore;
    if (k === 'vr') { sessionStorage.setItem('qvr', q); sessionStorage.removeItem('gvr'); location.hash = '#/voorraad'; return; }
    if (k === 'sisu') sessionStorage.setItem('q', q); if (k === 'deutz') sessionStorage.setItem('qdz', q); if (k === 'inv') { sessionStorage.setItem('qinv', q); sessionStorage.removeItem('ginv'); }
    location.hash = k === 'sisu' ? '#/sisu' : k === 'deutz' ? '#/deutz' : '#/onbekend'; return; }
  const cb = e.target.closest('[data-ginv]'); if (cb) { const cur = sessionStorage.getItem('ginv') || ''; const v = cb.dataset.ginv;
    if (v && v === cur) sessionStorage.removeItem('ginv'); else if (v) sessionStorage.setItem('ginv', v); else sessionStorage.removeItem('ginv');
    const iq = document.querySelector('.invq'); if (iq) filterInv(iq); }
});
let msx = null, msy = null;
document.addEventListener('touchstart', (e) => { if (e.target.closest('.mtswipe') && !e.target.closest('.rcbox')) { msx = e.touches[0].clientX; msy = e.touches[0].clientY; } else msx = null; }, { passive: true });
document.addEventListener('touchend', (e) => { if (msx == null) return; const dx = e.changedTouches[0].clientX - msx, dy = e.changedTouches[0].clientY - msy; msx = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { const s = document.querySelector('.mtswipe'); const h = s && (dx < 0 ? s.dataset.next : s.dataset.prev); if (h) location.hash = h; } });
document.addEventListener('keydown', (e) => { const s = document.querySelector('.mtswipe'); if (!s || /INPUT/.test(document.activeElement.tagName)) return; const h = e.key === 'ArrowRight' ? s.dataset.next : e.key === 'ArrowLeft' ? s.dataset.prev : ''; if (h) location.hash = h; });

function route() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const [a, b, ...rest] = h.split('/'); const c = rest.join('/');
  let html, tab = a || 'home';
  if (!a) html = screens.home();
  else if (a === 'index') { html = screensBook.index(b); tab = b; }
  else if (a === 'boek') { html = screensBook.boek(b, c); tab = b; }
  else if (a === 'sisu' && b === 'sectie') html = screens.sectie(c);
  else if (a === 'sisu' && b === 'onderdeel') html = screens.onderdeel(c);
  else if (a === 'sisu' && b === 'pagina') html = screens.pagina(c);
  else if (a === 'sisu') html = screens.sisu(new URLSearchParams(location.search).get('q') || sessionStorage.getItem('q') || '');
  else if (a === 'foto') { html = screens.foto(b, c); tab = b === 'sisu' ? 'sisu' : b === 'deutz' ? 'deutz' : 'onbekend'; }
  else if (a === 'deutz' && b === 'pagina') html = screens.deutzPagina(c);
  else if (a === 'deutz' && b === 'sectie') html = screens.dzSectie(c);
  else if (a === 'deutz' && b === 'onderdeel') html = screens.dzOnderdeel(c);
  else if (a === 'deutz') html = screens.deutz(sessionStorage.getItem('qdz') || '');
  else if (a === 'match' && b === 'item') { const [id, k] = c.split('/'); html = screens.matchItem(id, k); tab = 'match'; }
  else if (a === 'match') { html = screens.match(b, c); tab = 'match'; }
  else if (a === 'onbekend' && b) html = screens.onbekendItem([b, c].filter(Boolean).join('/'));
  else if (a === 'onbekend') html = screens.onbekend();
  else if (a === 'voorraad') { html = b ? screens.voorraadItem(b) : screens.voorraad(); tab = 'home'; }
  else if (a === 'klussen') html = screens.klussen();
  else if (a === 'export') { html = exportScreen(); tab = 'home'; }
  else if (a === 'review') { $main.innerHTML = '<p class="loading">Laden…</p>'; document.querySelectorAll('#nav button').forEach((x) => x.classList.remove('on')); window.scrollTo(0, 0); showReview(); return; }
  else html = screens.home();
  $main.innerHTML = html; window.scrollTo(0, 0);
  const iq = document.querySelector('.invq'); if (iq) filterInv(iq);
  const vq = document.querySelector('.vrq'); if (vq) filterVr(vq);
  document.querySelectorAll('#nav button').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab));
  const q = document.getElementById('q');
  if (q) q.addEventListener('input', () => { sessionStorage.setItem(q.dataset.key || 'q', q.value); const pos = q.selectionStart; route(); const q2 = document.getElementById('q'); q2.focus(); q2.setSelectionRange(pos, pos); });
}

document.addEventListener('click', (e) => { const t = e.target.closest('[data-href]'); if (!t) return; const an = e.target.closest('a[href]'); if (an && t.contains(an)) return; if (t.dataset.href) location.hash = t.dataset.href; });
document.querySelectorAll('#nav button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.tab === 'sisu') sessionStorage.removeItem('q'); if (b.dataset.tab === 'deutz') sessionStorage.removeItem('qdz'); location.hash = b.dataset.tab === 'home' ? '#/' : (b.dataset.tab === 'sisu' || b.dataset.tab === 'deutz') ? '#/index/' + b.dataset.tab : '#/' + b.dataset.tab; }));
window.addEventListener('hashchange', route);
load().then(route).catch((e) => { $main.innerHTML = '<p class="warnbox">Laden mislukt: ' + esc(e.message) + '</p>'; });
if ('serviceWorker' in navigator && !self.__NOSW) navigator.serviceWorker.register('sw.js').catch(() => {});
