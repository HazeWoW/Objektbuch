'use strict';
/* =====================================================================
   MSR-Objektbuch – Infosammlung für Objekte, Kunden und Anlagen
   Daten liegen nur lokal im Browser (IndexedDB). Abgleich per Exportdatei.
   ===================================================================== */

/* ===== HIER ANPASSEN – Standardwerte =====
   Alles hier lässt sich später in der App unter „Verwaltung“ ändern.
   Diese Werte gelten nur beim allerersten Start bzw. nach „Alle Daten löschen“. */
const STANDARD = {
  bezirke: ['Mitte', 'Friedrichshain-Kreuzberg', 'Pankow', 'Charlottenburg-Wilmersdorf', 'Spandau',
    'Steglitz-Zehlendorf', 'Tempelhof-Schöneberg', 'Neukölln', 'Treptow-Köpenick',
    'Marzahn-Hellersdorf', 'Lichtenberg', 'Reinickendorf', 'Umland'],
  staedte: ['Berlin'],
  objektarten: ['Büro', 'Wohnanlage', 'Klinik / Pflege', 'Schule / Kita', 'Industrie', 'Handel', 'Hotel', 'Öffentlich', 'Privat'],
  anlagentypen: ['Lüftung (RLT)', 'Heizung', 'Kälte', 'Klima', 'Wärmepumpe', 'Fernwärme', 'Trinkwasser',
    'Sanitär / Hebeanlage', 'GLT / DDC', 'Elektro / Schaltschrank', 'Sonstiges'],
  fabrikate: ['Siemens', 'Sauter', 'Kieback&Peter', 'Honeywell', 'Johnson Controls', 'Schneider Electric',
    'Beckhoff', 'WAGO', 'Priva', 'Distech', 'Danfoss', 'Viessmann', 'Buderus', 'Sonstige'],
  tags: ['Schlüssel nötig', 'Anmeldung Pförtner', 'Leiter nötig', 'Hund'],
  zusatzfelderObjekt: [],        // eigene Felder für Objekte, z. B. 'Kostenstelle'
  wartungVorwarnTage: 30,        // so viele Tage vor Fälligkeit erscheint ein Objekt unter „Wartung“
  autoSperreMin: 5,              // automatische Sperre nach X Minuten ohne Bedienung (0 = aus)
  backupErinnerungTage: 14,      // Hinweis auf der Startseite, wenn so lange nicht exportiert wurde
  backupNachAenderungen: 20,     // Hinweis auf der Startseite nach so vielen ungesicherten Änderungen (0 = aus)
};
const APP_VERSION = '1.1.0';
/* ===== Ende HIER ANPASSEN ===== */

const PLZ_BEZIRKE = ['Mitte','Friedrichshain-Kreuzberg','Pankow','Charlottenburg-Wilmersdorf','Spandau','Steglitz-Zehlendorf','Tempelhof-Schöneberg','Neukölln','Treptow-Köpenick','Marzahn-Hellersdorf','Lichtenberg','Reinickendorf'];
// Berliner PLZ → Bezirk(e); Ziffern/Buchstaben = Index in PLZ_BEZIRKE (a=10, b=11). Quelle: in-berlin-brandenburg.com, Stand 2026
const PLZ_BERLIN_RAW = '10115:0 10117:0 10119:02 10178:10 10179:10 10243:1 10245:1 10247:12 10249:12 10315:a 10317:1a 10318:a8 10319:a 10365:a 10367:a 10369:a2 10405:2 10407:2 10409:2 10435:02 10437:2 10439:2 10551:0 10553:0 10555:0 10557:0 10559:0 10585:3 10587:3 10589:3 10623:30 10625:3 10627:3 10629:3 10707:3 10709:3 10711:3 10713:3 10715:3 10717:3 10719:3 10777:36 10779:36 10781:6 10783:6 10785:106 10787:306 10789:36 10823:6 10825:36 10827:6 10829:6 10961:1 10963:10 10965:176 10967:17 10969:1 10997:1 10999:1 12043:7 12045:7 12047:7 12049:7 12051:7 12053:7 12055:7 12057:7 12059:7 12099:76 12101:6 12103:6 12105:6 12107:76 12109:6 12157:56 12159:6 12161:56 12163:56 12165:5 12167:5 12169:5 12203:5 12205:5 12207:5 12209:5 12247:5 12249:56 12277:56 12279:56 12305:76 12307:6 12309:6 12347:7 12349:7 12351:7 12353:7 12355:7 12357:7 12359:7 12435:8 12437:8 12439:8 12459:8 12487:8 12489:8 12524:8 12526:8 12527:8 12555:98 12557:8 12559:8 12587:8 12589:8 12619:9 12621:9 12623:98 12627:9 12629:9 12679:9 12681:a9 12683:9 12685:9 12687:9 12689:9 13051:a2 13053:a 13055:a 13057:a 13059:a 13086:2 13088:2 13089:2 13125:2 13127:2 13129:2 13156:2 13158:2 13159:2 13187:2 13189:2 13347:0 13349:0 13351:0 13353:30 13355:0 13357:0 13359:0 13403:b 13405:0b 13407:0b 13409:0b 13435:b 13437:b 13439:b 13465:b 13467:b 13469:b 13503:b 13505:b 13507:b 13509:b 13581:4 13583:4 13585:4 13587:4 13589:4 13591:4 13593:4 13595:4 13597:4 13599:b4 13627:34 13629:3b4 14050:3 14052:34 14053:3 14055:3 14057:3 14059:3 14089:4 14109:5 14129:5 14163:5 14165:5 14167:5 14169:5 14193:35 14195:35 14197:356 14199:35';
const PLZ_BERLIN = Object.fromEntries(PLZ_BERLIN_RAW.split(' ').map(x => { const [p, v] = x.split(':'); return [p, [...v].map(c => PLZ_BEZIRKE[parseInt(c, 16)])]; }));
const VERIFY = 'MSR-OBJEKTBUCH-OK';
const LIST_KEYS = ['bezirke', 'staedte', 'objektarten', 'anlagentypen', 'fabrikate', 'tags', 'zusatzfelderObjekt'];
const LIST_NAMES = {
  bezirke: 'Bezirke', staedte: 'Städte', objektarten: 'Objektarten', anlagentypen: 'Anlagentypen',
  fabrikate: 'Fabrikate', tags: 'Tags', zusatzfelderObjekt: 'Zusatzfelder für Objekte'
};

let DB = emptyDB();
let CFG = defaultCfg();
let KEY = null;            // AES-Schlüssel nach Entsperren
let OPEN = new Set();      // aufgeklappte Abschnitte
const FOTO_CACHE = new Map();
let lastAct = Date.now();
let listState = { q: '', bezirk: '', betr: '', glt: '', art: '', sort: 'name', gq: '', nTab: 'offen' };

function emptyDB() { return { objekte: [], glt: [], kunden: [], nacharbeit: [], inbox: [], tombstones: [] }; }
function defaultCfg() {
  const c = JSON.parse(JSON.stringify(STANDARD));
  c.pin = null; c.lastExport = null; c.recent = []; c.plz = {}; c.aenderungen = 0;
  return c;
}

/* ---------- Helfer ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => Date.now();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').toLowerCase();
const digits = s => String(s ?? '').replace(/\D/g, '');
const todayISO = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
function fmtDate(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; }
function fmtShort(iso) { if (!iso) return ''; const [, m, d] = iso.split('-'); return `${d}.${m}.`; }
function daysBetween(aISO, bISO) { return Math.round((new Date(bISO) - new Date(aISO)) / 86400000); }
function addMonths(iso, m) { const d = new Date(iso + 'T12:00:00'); d.setMonth(d.getMonth() + Number(m)); return d.toISOString().slice(0, 10); }
function touch(o) { o.updated = now(); CFG.aenderungen = (CFG.aenderungen || 0) + 1; return o; }
function sortBy(arr, f) { return [...arr].sort((a, b) => String(f(a)).localeCompare(String(f(b)), 'de', { numeric: true })); }

const ICONS = {
  home: 'M5 12H3l9-9 9 9h-2M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7M9 21v-6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6',
  building: 'M3 21h18M5 21V7l8-4v18M19 21V11l-6-4M9 9v.01M9 12v.01M9 15v.01M9 18v.01',
  users: 'M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0-3-3.85',
  settings: 'M4 6h8M16 6h4M4 12h2M10 12h10M4 18h11M19 18h1M12 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  search: 'M3 10a7 7 0 1 0 14 0a7 7 0 1 0-14 0M21 21l-6-6',
  plus: 'M12 5v14M5 12h14',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  eye: 'M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M21 12c-2.4 4-5.4 6-9 6s-6.6-2-9-6c2.4-4 5.4-6 9-6s6.6 2 9 6',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  pin: 'M9 11a3 3 0 1 0 6 0a3 3 0 1 0-6 0M17.66 16.66L13.41 20.9a2 2 0 0 1-2.83 0l-4.24-4.24a8 8 0 1 1 11.32 0z',
  cpu: 'M5 5h14v14H5zM9 9h6v6H9zM3 10h2M3 14h2M10 3v2M14 3v2M21 10h-2M21 14h-2M14 21v-2M10 21v-2',
  network: 'M9 3h6v5H9zM12 8v4M4 12h16M4 12v4M20 12v4M12 12v4M2 16h4v5H2zM10 16h4v5h-4zM18 16h4v5h-4z',
  key: 'M4 15a4 4 0 1 0 8 0a4 4 0 1 0-8 0M10.8 12.2L20 3M16 7l3 3M18 5l2 2',
  alert: 'M12 9v4M12 17v.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  notes: 'M5 3h14v18H5zM9 7h6M9 11h6M9 15h4',
  wrench: 'M7 10h3V7L6.5 3.5a6 6 0 0 1 8 8l6 6a2 2 0 0 1-3 3l-6-6a6 6 0 0 1-8-8L7 10',
  check: 'M5 12l5 5L20 7',
  right: 'M9 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
  mail: 'M3 5h18v14H3zM3 7l9 6 9-6',
  star: 'M12 17.75l-6.17 3.24 1.18-6.87-5-4.87 6.9-1 3.09-6.25 3.09 6.25 6.9 1-5 4.87 1.18 6.87z',
  ext: 'M12 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6M11 13l9-9M15 4h5v5',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  edit: 'M4 20h4L18.5 9.5a2.8 2.8 0 0 0-4-4L4 16v4M13.5 6.5l4 4',
  bolt: 'M13 3v7h6l-8 11v-7H5l8-11',
  x: 'M18 6L6 18M6 6l12 12',
  down: 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 11l5 5 5-5M12 4v12',
  up: 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 9l5-5 5 5M12 4v12',
  share: 'M6 12a3 3 0 1 0 0 .01M18 6a3 3 0 1 0 0 .01M18 18a3 3 0 1 0 0 .01M8.7 10.7l6.6-3.4M8.7 13.3l6.6 3.4',
  link: 'M9 15l6-6M11 6l.5-.5a5 5 0 0 1 7 7l-.5.5M13 18l-.4.5a5 5 0 0 1-7-7l.5-.5',
};
function ic(n, cls = '') { return `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n] || ''}"/></svg>`; }

function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms);
}
async function copyText(v, label = 'Kopiert') {
  try { await navigator.clipboard.writeText(v); }
  catch { const ta = document.createElement('textarea'); ta.value = v; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  toast(label);
}

/* ---------- Speicher (IndexedDB) ---------- */
const idb = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('msr-objektbuch', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('fotos'); };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  req(store, mode, fn) {
    return new Promise((res, rej) => {
      const tx = this.db.transaction(store, mode); const r = fn(tx.objectStore(store));
      tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error);
    });
  },
  get(s, k) { return this.req(s, 'readonly', st => st.get(k)); },
  put(s, k, v) { return this.req(s, 'readwrite', st => st.put(v, k)); },
  del(s, k) { return this.req(s, 'readwrite', st => st.delete(k)); },
  all(s) { return this.req(s, 'readonly', st => st.getAll()); },
  clear(s) { return this.req(s, 'readwrite', st => st.clear()); },
};
let saveP = Promise.resolve();
function save() {
  saveP = saveP.then(() => Promise.all([idb.put('kv', 'db', DB), idb.put('kv', 'cfg', CFG)]))
    .catch(e => { console.error(e); toast('Speichern fehlgeschlagen!'); });
  return saveP;
}

/* ---------- Verschlüsselung (PIN) ---------- */
const enc = s => new TextEncoder().encode(s);
const b64e = u8 => btoa(String.fromCharCode(...u8));
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const cryptoOK = () => !!(window.crypto && crypto.subtle);
async function deriveKey(pin, saltB64) {
  const base = await crypto.subtle.importKey('raw', enc(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64d(saltB64), iterations: 250000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encStr(key, s) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc(s));
  return b64e(iv) + ':' + b64e(new Uint8Array(c));
}
async function decStr(key, v) {
  const [iv, c] = v.split(':');
  const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(iv) }, key, b64d(c));
  return new TextDecoder().decode(p);
}
async function checkPin(pin, pinCfg) {
  try { const k = await deriveKey(pin, pinCfg.salt); return (await decStr(k, pinCfg.verifier)) === VERIFY ? k : null; }
  catch { return null; }
}
function allLogins(db = DB) { const r = []; for (const o of db.objekte) for (const l of (o.logins || [])) r.push([o, l]); return r; }
async function setPin(newPin) {
  const salt = b64e(crypto.getRandomValues(new Uint8Array(16)));
  const k = await deriveKey(newPin, salt);
  const verifier = await encStr(k, VERIFY);
  for (const [o, l] of allLogins()) {
    if (l.pwEnc && KEY) { l.pwEnc = await encStr(k, await decStr(KEY, l.pwEnc)); touch(o); }
  }
  CFG.pin = { salt, verifier }; KEY = k;
  await save();
}

/* ---------- Sperre ---------- */
function lock() {
  if (!CFG.pin) return;
  KEY = null; closeModal(); $('#main').innerHTML = '';
  const l = $('#lock');
  l.innerHTML = `<form class="lockbox" id="lockForm">
    <div class="stripe"></div>
    ${ic('lock', 'gold')}
    <h1>Objektbuch</h1>
    <div class="meta">Gesperrt</div>
    <input type="password" id="lockPin" inputmode="numeric" autocomplete="off" placeholder="PIN" aria-label="PIN">
    <div class="err" id="lockErr"></div>
    <button class="btn primary block" type="submit">Entsperren</button>
  </form>`;
  l.hidden = false;
  let fails = 0;
  setTimeout(() => $('#lockPin').focus(), 50);
  $('#lockForm').onsubmit = async e => {
    e.preventDefault();
    const pin = $('#lockPin').value;
    const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Prüfe…';
    const k = await checkPin(pin, CFG.pin);
    if (k) { KEY = k; l.hidden = true; l.innerHTML = ''; lastAct = now(); render(); return; }
    fails++;
    $('#lockErr').textContent = 'Falsche PIN';
    $('#lockPin').value = '';
    const wait = fails >= 5 ? 5000 : 0;
    setTimeout(() => { btn.disabled = false; btn.textContent = 'Entsperren'; $('#lockPin').focus(); }, wait);
  };
}
function isLocked() { return !!CFG.pin && !KEY; }
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { lastAct = now(); }, { passive: true }));
function autoLockCheck() {
  if (!CFG.pin || !KEY || !CFG.autoSperreMin) return;
  if (now() - lastAct > CFG.autoSperreMin * 60000) lock();
}
setInterval(autoLockCheck, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) autoLockCheck(); });

/* ---------- Daten-Zugriff ---------- */
const getObj = id => DB.objekte.find(o => o.id === id);
const getKunde = id => DB.kunden.find(k => k.id === id);
const kundeName = id => (getKunde(id) || {}).name || '';
function parentOf(kind, id) { return kind === 'k' ? getKunde(id) : kind === 'g' ? getGlt(id) : getObj(id); }
function tomb(id) { DB.tombstones.push({ id, updated: now() }); CFG.aenderungen = (CFG.aenderungen || 0) + 1; }
const getGlt = id => DB.glt.find(g => g.id === id);
const gltName = g => g ? [g.hersteller, g.software].filter(Boolean).join(' ') || 'GLT-System' : '';
function gltProg(progId) { for (const g of DB.glt) { const p = (g.programmierer || []).find(x => x.id === progId); if (p) return [g, p]; } return [null, null]; }
function objsWithGlt(gid) { return DB.objekte.filter(o => (o.gltSysteme || []).some(z => z.systemId === gid)); }
function objsWithProg(pid) { return DB.objekte.filter(o => (o.gltSysteme || []).some(z => (z.progIds || []).includes(pid))); }
function betreiberListe() { return [...new Set(DB.objekte.map(o => o.betreiber).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')); }
function plzLookup(plz) {
  if (!/^\d{5}$/.test(plz || '')) return null;
  const l = CFG.plz && CFG.plz[plz];
  if (l) return { bezirke: [l.b], stadt: l.s || '', gelernt: true };
  const b = PLZ_BERLIN[plz];
  if (b) return { bezirke: b, stadt: 'Berlin' };
  return { bezirke: [], stadt: '', unbekannt: true };
}
function openNach(objId) { return DB.nacharbeit.filter(n => !n.erledigt && (!objId || n.objektId === objId)); }
function nextWartung(o) {
  if (!Number(o.wartungIntervall)) return null;
  return o.letzteWartung ? addMonths(o.letzteWartung, o.wartungIntervall) : todayISO();
}
function wartungStatus(o) {
  const nx = nextWartung(o); if (!nx) return null;
  const d = daysBetween(todayISO(), nx);
  return { next: nx, days: d, due: d <= Number(CFG.wartungVorwarnTage || 0), over: d < 0, nie: !o.letzteWartung };
}
function addRecent(id) { CFG.recent = [id, ...CFG.recent.filter(x => x !== id)].slice(0, 8); save(); }
function adresse(o) { return [o.strasse, [o.plz, o.stadt].filter(Boolean).join(' ')].filter(Boolean).join(', '); }
function mapsUrl(q) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q); }
function telHref(t) { return 'tel:' + String(t).replace(/[^\d+]/g, ''); }
function ipHref(n) {
  if (n.url) return /^https?:\/\//i.test(n.url) ? n.url : 'http://' + n.url;
  if (n.ip) return 'http://' + n.ip + (n.port ? ':' + n.port : '');
  return '';
}

/* ---------- Fotos ---------- */
function readImg(file) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1600; const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Bild nicht lesbar')); };
    img.src = url;
  });
}
async function storeFotos(files) {
  const ids = [];
  for (const f of files) {
    try { const data = await readImg(f); const id = uid(); await idb.put('fotos', id, { id, data }); FOTO_CACHE.set(id, data); ids.push(id); }
    catch { toast('Ein Bild konnte nicht gelesen werden'); }
  }
  return ids;
}
async function deleteFotos(ids) { for (const id of ids || []) { await idb.del('fotos', id); FOTO_CACHE.delete(id); } }
async function hydrateFotos(root = document) {
  for (const img of root.querySelectorAll('img[data-foto]')) {
    if (img.src) continue; const id = img.dataset.foto;
    let d = FOTO_CACHE.get(id);
    if (!d) { const r = await idb.get('fotos', id); d = r && r.data; if (d) FOTO_CACHE.set(id, d); }
    if (d) img.src = d;
  }
}
function thumbs(ids) { return ids && ids.length ? `<div class="thumbs">${ids.map(id => `<img data-foto="${esc(id)}" data-act="viewFoto" alt="Foto">`).join('')}</div>` : ''; }

/* ---------- Sub-Listen (Felder je Bereich) ---------- */
const SUB = {
  anlagen: {
    titel: 'Anlagen', einzel: 'Anlage', icon: 'cpu',
    fields: () => [
      { k: 'bezeichnung', l: 'Bezeichnung', t: 'text', req: 1, ph: 'RLT-01 Büro EG' },
      { k: 'typ', l: 'Anlagentyp', t: 'select', opts: CFG.anlagentypen },
      { k: 'fabrikat', l: 'Fabrikat', t: 'select', opts: CFG.fabrikate },
      { k: 'regler', l: 'Regler / Steuerung', t: 'text', ph: 'PXC5.E003, Unigyr, …' },
      { k: 'standort', l: 'Standort Schaltschrank', t: 'text', ph: 'Technikzentrale DG' },
      { k: 'notiz', l: 'Notiz', t: 'textarea' },
      { k: 'star', l: 'Im Schnellzugriff anzeigen', t: 'check' }],
  },
  netz: {
    titel: 'Netzwerk / IPs', einzel: 'IP-Adresse', icon: 'network',
    fields: () => [
      { k: 'bezeichnung', l: 'Bezeichnung', t: 'text', req: 1, ph: 'GLT-Server, Router, AS-01 …' },
      { k: 'ip', l: 'IP-Adresse', t: 'text', ph: '192.168.10.20', im: 'decimal', mono: 1 },
      { k: 'port', l: 'Port (optional)', t: 'text', im: 'numeric' },
      { k: 'url', l: 'Web-Adresse (optional)', t: 'url', ph: 'https://…' },
      { k: 'notiz', l: 'Notiz', t: 'textarea', ph: 'Subnetz, Gateway, VLAN …' },
      { k: 'star', l: 'Im Schnellzugriff anzeigen', t: 'check' }],
  },
  logins: {
    titel: 'Zugänge / Logins', einzel: 'Login', icon: 'key',
    fields: () => [
      { k: 'bezeichnung', l: 'Bezeichnung', t: 'text', req: 1, ph: 'GLT Desigo CC, Router …' },
      { k: 'url', l: 'Adresse / IP', t: 'text', ph: '192.168.10.20 oder https://…', mono: 1 },
      { k: 'benutzer', l: 'Benutzer', t: 'text' },
      { k: 'passwort', l: 'Passwort', t: 'secret' },
      { k: 'notiz', l: 'Notiz', t: 'textarea' },
      { k: 'star', l: 'Im Schnellzugriff anzeigen', t: 'check' }],
  },
  kontakte: {
    titel: 'Ansprechpartner', einzel: 'Ansprechpartner', icon: 'users',
    fields: () => [
      { k: 'name', l: 'Name', t: 'text', req: 1, ph: 'Hr. Becker' },
      { k: 'rolle', l: 'Funktion', t: 'text', ph: 'Haustechnik, Hausmeister, Verwaltung …' },
      { k: 'telefon', l: 'Telefon', t: 'tel' },
      { k: 'mobil', l: 'Mobil', t: 'tel' },
      { k: 'email', l: 'E-Mail', t: 'email' },
      { k: 'notiz', l: 'Notiz', t: 'textarea', ph: 'Erreichbarkeit, Vertretung …' },
      { k: 'star', l: 'Im Schnellzugriff anzeigen', t: 'check' }],
  },
  stoerungen: {
    titel: 'Störungshistorie', einzel: 'Störung', icon: 'alert',
    fields: o => [
      { k: 'datum', l: 'Datum', t: 'date', def: todayISO() },
      { k: 'anlage', l: 'Anlage', t: 'combo', opts: (o.anlagen || []).map(a => a.bezeichnung) },
      { k: 'problem', l: 'Problem / Fehlerbild', t: 'textarea', req: 1 },
      { k: 'ursache', l: 'Ursache', t: 'textarea' },
      { k: 'loesung', l: 'Lösung / was geholfen hat', t: 'textarea' },
      { k: 'fotos', l: 'Fotos', t: 'fotos' }],
  },
  notizen: {
    titel: 'Notizen / Fotos', einzel: 'Notiz', icon: 'notes',
    fields: () => [
      { k: 'datum', l: 'Datum', t: 'date', def: todayISO() },
      { k: 'text', l: 'Notiz', t: 'textarea' },
      { k: 'fotos', l: 'Fotos', t: 'fotos' }],
  },
  programmierer: {
    titel: 'Programmierer', einzel: 'Programmierer', icon: 'users',
    fields: (p, kind) => {
      const f = [
        { k: 'firma', l: 'Firma', t: 'text', ph: 'Siemens SI, Integrator XY …' },
        { k: 'name', l: 'Name', t: 'text', ph: 'Hr. Lange' },
        { k: 'telefon', l: 'Telefon', t: 'tel' },
        { k: 'mobil', l: 'Mobil', t: 'tel' },
        { k: 'email', l: 'E-Mail', t: 'email' },
        { k: 'zustaendig', l: 'Zuständig für', t: 'text', ph: 'Programmierung, Inbetriebnahme, Region Nord …' },
        { k: 'notiz', l: 'Notiz', t: 'textarea', ph: 'Erreichbarkeit, Tipps …' }];
      if (kind === 'o') {
        const sys = sortBy(DB.glt, gltName).map(g => ({ v: g.id, l: gltName(g) }));
        f.unshift({ k: 'systemId', l: 'Für GLT-System', t: 'select', opts: sys, leer: '– ohne System –' });
        f.push({ k: 'auchSystem', l: 'Auch beim GLT-System speichern (für andere Objekte nutzbar)', t: 'check' });
      }
      return f;
    },
  },
  wartungCheck: {
    titel: 'Wartungs-Checkliste', einzel: 'Prüfpunkt', icon: 'check',
    fields: o => [
      { k: 'text', l: 'Prüfpunkt', t: 'text', req: 1, ph: 'Filter RLT-01 prüfen / tauschen' },
      { k: 'anlage', l: 'Anlage (optional)', t: 'combo', opts: (o.anlagen || []).map(a => a.bezeichnung) }],
  },
};
function objektFields() {
  return [
    { k: 'name', l: 'Objektname', t: 'text', req: 1, ph: 'Bürohaus Friedrichstr. 120' },
    { k: 'betreiber', l: 'Betreiber / Verwaltung', t: 'combo', opts: betreiberListe(), ph: 'Firma / Hausverwaltung' },
    { k: 'strasse', l: 'Straße + Nr.', t: 'text' },
    { k: 'plz', l: 'PLZ', t: 'text', im: 'numeric', hint: 'Bezirk und Stadt werden automatisch ausgefüllt' },
    { k: 'bezirk', l: 'Bezirk / Ort', t: 'combo', opts: CFG.bezirke },
    { k: 'stadt', l: 'Stadt', t: 'combo', opts: CFG.staedte },
    { k: 'art', l: 'Objektart', t: 'select', opts: CFG.objektarten },
    { k: 'zugang', l: 'Zugang / Schlüssel', t: 'textarea', ph: 'Pförtner, Schlüssel Nr. 14, Technik im DG …' },
    { k: 'parken', l: 'Parken', t: 'text', ph: 'TG Ebene −2, Hof …' },
    { k: 'wartungIntervall', l: 'Wartungsintervall (Monate)', t: 'number', hint: 'Leer lassen, wenn keine Wartung' },
    { k: 'letzteWartung', l: 'Letzte Wartung', t: 'date' },
    { k: 'tags', l: 'Tags', t: 'tags' },
    { k: 'info', l: 'Allgemeine Infos', t: 'textarea' },
    ...CFG.zusatzfelderObjekt.map(z => ({ k: 'z:' + z, l: z, t: 'text' })),
  ];
}
/* ---------- Formular (Modal) ---------- */
function showModal(html) { const m = $('#modal'); m.innerHTML = html; m.hidden = false; document.body.style.overflow = 'hidden'; }
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; document.body.style.overflow = ''; }
function optList(opts) { return (opts || []).map(o => typeof o === 'object' ? o : { v: o, l: o }); }
function fieldHtml(f, val) {
  const id = 'f_' + f.k.replace(/[^\w]/g, '_');
  const v = val ?? f.def ?? '';
  const ph = f.ph ? ` placeholder="${esc(f.ph)}"` : '';
  const im = f.im ? ` inputmode="${f.im}"` : '';
  const hint = f.hint ? `<small class="hint">${esc(f.hint)}</small>` : '';
  const lab = `<span>${esc(f.l)}${f.req ? ' *' : ''}</span>`;
  const mono = f.mono ? ' style="font-family:var(--mono)"' : '';
  switch (f.t) {
    case 'textarea': return `<label class="fld">${lab}<textarea id="${id}" name="${esc(f.k)}"${ph}>${esc(v)}</textarea>${hint}</label>`;
    case 'select': {
      const opts = optList(f.opts); if (v && !opts.some(o => o.v === v)) opts.unshift({ v, l: v });
      return `<label class="fld">${lab}<select id="${id}" name="${esc(f.k)}">${f.noEmpty ? '' : `<option value="">${esc(f.leer || '–')}</option>`}${opts.map(o => `<option value="${esc(o.v)}"${o.v === v ? ' selected' : ''}>${esc(o.l)}</option>`).join('')}</select>${hint}</label>`;
    }
    case 'combo': return `<label class="fld">${lab}<input type="text" id="${id}" name="${esc(f.k)}" list="${id}_dl" value="${esc(v)}"${ph} autocomplete="off"><datalist id="${id}_dl">${(f.opts || []).map(o => `<option value="${esc(o)}">`).join('')}</datalist>${hint}</label>`;
    case 'multi': {
      const sel = new Set(v || []);
      return `<div class="fld" id="${id}">${lab}<div class="multi">${(f.opts || []).map(o => `<label class="cbox" data-grp="${esc(o.grp || '')}"><input type="checkbox" name="${esc(f.k)}" value="${esc(o.v)}"${sel.has(o.v) ? ' checked' : ''}> ${esc(o.l)}</label>`).join('')}</div>${f.leerText ? `<small class="hint multi-leer">${esc(f.leerText)}</small>` : ''}</div>`;
    }
    case 'check': return `<label class="cbox"><input type="checkbox" name="${esc(f.k)}"${v ? ' checked' : ''}> ${esc(f.l)}</label>`;
    case 'secret': {
      if (!CFG.pin) return `<label class="fld">${lab}<input type="password" disabled placeholder="Erst PIN in Verwaltung setzen"><small class="hint">Passwörter werden nur verschlüsselt gespeichert – dafür wird eine PIN benötigt.</small></label>`;
      return `<label class="fld">${lab}<div class="pwwrap"><input type="password" id="${id}" name="${esc(f.k)}" value="${esc(v)}" autocomplete="new-password" style="font-family:var(--mono)"><button type="button" class="icon-btn" data-act="togglePw" data-for="${id}" aria-label="Anzeigen">${ic('eye')}</button></div><small class="hint">Wird mit deiner PIN verschlüsselt gespeichert.</small></label>`;
    }
    case 'tags': {
      const sel = new Set(v || []);
      const all = [...new Set([...CFG.tags, ...sel])];
      return `<div class="fld">${lab}<div class="tagpick">${all.map(t => `<label><input type="checkbox" name="${esc(f.k)}" value="${esc(t)}"${sel.has(t) ? ' checked' : ''}>${esc(t)}</label>`).join('')}</div><input type="text" name="${esc(f.k)}__neu" placeholder="Neue Tags, mit Komma getrennt"></div>`;
    }
    case 'fotos': {
      const ids = v || [];
      return `<div class="fld">${lab}<div class="fotoedit">${ids.map(fid => `<div class="f" data-fid="${esc(fid)}"><img data-foto="${esc(fid)}" alt=""><button type="button" data-act="rmFoto" aria-label="Entfernen">${ic('x')}</button></div>`).join('')}</div><input type="file" name="${esc(f.k)}" accept="image/*" multiple></div>`;
    }
    default: return `<label class="fld">${lab}<input type="${f.t}" id="${id}" name="${esc(f.k)}" value="${esc(v)}"${ph}${im}${mono}>${hint}</label>`;
  }
}
function openForm({ title, fields, values = {}, onSave, onDelete, saveLabel = 'Speichern', afterRender }) {
  showModal(`<form class="sheet" id="frm" novalidate>
    <div class="sheet-head"><span class="serif">${esc(title)}</span><button type="button" class="icon-btn" data-act="closeModal" aria-label="Schließen">${ic('x')}</button></div>
    <div class="sheet-body">${fields.map(f => fieldHtml(f, values[f.k])).join('')}<div class="err" id="frmErr"></div></div>
    <div class="sheet-foot">${onDelete ? `<button type="button" class="btn danger" id="frmDel">${ic('trash')} Löschen</button>` : ''}<button type="submit" class="btn primary">${esc(saveLabel)}</button></div>
  </form>`);
  const frm = $('#frm');
  hydrateFotos(frm);
  if (afterRender) afterRender(frm);
  const first = frm.querySelector('input:not([type=checkbox]):not([type=file]):not([disabled]),textarea,select');
  if (first && matchMedia('(min-width:900px)').matches) first.focus();
  frm.onsubmit = async e => {
    e.preventDefault();
    const vals = {};
    for (const f of fields) {
      const els = frm.querySelectorAll(`[name="${CSS.escape(f.k)}"]`);
      if (f.t === 'check') vals[f.k] = !!(els[0] && els[0].checked);
      else if (f.t === 'multi') vals[f.k] = [...els].filter(x => x.checked && !x.closest('.hidden')).map(x => x.value);
      else if (f.t === 'tags') {
        const s = [...els].filter(x => x.checked).map(x => x.value);
        const neu = (frm.querySelector(`[name="${CSS.escape(f.k + '__neu')}"]`).value || '').split(',').map(x => x.trim()).filter(Boolean);
        for (const t of neu) { if (!CFG.tags.includes(t)) CFG.tags.push(t); if (!s.includes(t)) s.push(t); }
        vals[f.k] = s;
      } else if (f.t === 'fotos') {
        const kept = [...frm.querySelectorAll('.fotoedit .f:not(.rm)')].map(x => x.dataset.fid);
        const removed = [...frm.querySelectorAll('.fotoedit .f.rm')].map(x => x.dataset.fid);
        vals[f.k] = { kept, removed, files: els[0] ? [...els[0].files] : [] };
      } else if (f.t === 'secret' && !els.length) { /* keine PIN */ }
      else vals[f.k] = els[0] ? els[0].value.trim() : '';
      if (f.req && !vals[f.k]) { $('#frmErr').textContent = `Bitte „${f.l}“ ausfüllen.`; return; }
    }
    const btn = frm.querySelector('button[type=submit]'); btn.disabled = true;
    try { const r = await onSave(vals); if (r !== false) closeModal(); }
    catch (err) { console.error(err); $('#frmErr').textContent = 'Fehler: ' + err.message; btn.disabled = false; }
  };
  if (onDelete) $('#frmDel').onclick = async () => { if (confirm('Wirklich löschen?')) { await onDelete(); closeModal(); } };
}
async function applyFotos(target, key, fv) {
  if (!fv) return;
  await deleteFotos(fv.removed);
  const neu = await storeFotos(fv.files);
  target[key] = [...fv.kept, ...neu];
}
function askPin(title, hint = '') {
  return new Promise(res => {
    showModal(`<form class="sheet" id="pinFrm"><div class="sheet-head"><span class="serif">${esc(title)}</span><button type="button" class="icon-btn" id="pinX">${ic('x')}</button></div>
      <div class="sheet-body">${hint ? `<p class="muted small">${esc(hint)}</p>` : ''}<label class="fld"><span>PIN</span><input type="password" id="pinIn" inputmode="numeric" autocomplete="off"></label></div>
      <div class="sheet-foot"><button class="btn primary" type="submit">OK</button></div></form>`);
    setTimeout(() => $('#pinIn').focus(), 50);
    $('#pinX').onclick = () => { closeModal(); res(null); };
    $('#pinFrm').onsubmit = e => { e.preventDefault(); const v = $('#pinIn').value; closeModal(); res(v || null); };
  });
}

/* ---------- Bearbeiten ---------- */
function editObjekt(id, preset = {}) {
  const o = id ? getObj(id) : null;
  const values = o ? { ...o } : { ...preset };
  if (o && o.zusatz) for (const [k, v] of Object.entries(o.zusatz)) values['z:' + k] = v;
  openForm({
    title: o ? 'Objekt bearbeiten' : 'Neues Objekt', fields: objektFields(), values,
    onSave: v => {
      const t = o || { id: uid(), anlagen: [], netz: [], logins: [], kontakte: [], stoerungen: [], notizen: [], wartungCheck: [], erstellt: now() };
      t.zusatz = t.zusatz || {};
      for (const [k, val] of Object.entries(v)) { if (k.startsWith('z:')) t.zusatz[k.slice(2)] = val; else t[k] = val; }
      learnPlz(t.plz, t.bezirk, t.stadt);
      touch(t); if (!o) { DB.objekte.push(t); }
      save(); if (!o) location.hash = '#/objekt/' + t.id; else render();
    },
    afterRender: plzAutofill,
    onDelete: o && (async () => {
      for (const n of o.notizen || []) await deleteFotos(n.fotos);
      for (const s of o.stoerungen || []) await deleteFotos(s.fotos);
      DB.objekte = DB.objekte.filter(x => x !== o); tomb(o.id);
      for (const n of DB.nacharbeit.filter(n => n.objektId === o.id)) { tomb(n.id); }
      DB.nacharbeit = DB.nacharbeit.filter(n => n.objektId !== o.id);
      await save(); location.hash = '#/objekte';
    }),
  });
}
function learnPlz(plz, b, st) {
  if (b && !CFG.bezirke.includes(b)) CFG.bezirke.push(b);
  if (st && !CFG.staedte.includes(st)) CFG.staedte.push(st);
  if (!/^\d{5}$/.test(plz || '') || !b) return;
  const bi = PLZ_BERLIN[plz];
  if (bi && bi.length === 1 && bi[0] === b && (!st || st === 'Berlin')) { if (CFG.plz[plz]) delete CFG.plz[plz]; return; }
  CFG.plz[plz] = { b, s: st || '' };
}
function plzAutofill(frm) {
  const plz = frm.querySelector('[name=plz]'), bz = frm.querySelector('[name=bezirk]'), st = frm.querySelector('[name=stadt]');
  if (!plz || !bz) return;
  const box = document.createElement('div'); box.className = 'plzpick'; plz.closest('.fld').appendChild(box);
  const set = (el, val) => { if (el && (!el.value || el.dataset.auto)) { el.value = val; el.dataset.auto = '1'; } };
  [bz, st].forEach(el => el && el.addEventListener('input', () => { delete el.dataset.auto; }));
  const run = () => {
    box.innerHTML = '';
    const r = plzLookup(plz.value.trim()); if (!r) return;
    if (r.stadt) set(st, r.stadt);
    if (r.bezirke.length === 1) set(bz, r.bezirke[0]);
    else if (r.bezirke.length > 1) {
      box.innerHTML = `<small class="hint">Diese PLZ liegt in mehreren Bezirken – bitte wählen:</small><div class="chips">${r.bezirke.map(b => `<button type="button" class="chip${bz.value === b ? ' on' : ''}" data-b="${esc(b)}">${esc(b)}</button>`).join('')}</div>`;
      box.querySelectorAll('[data-b]').forEach(btn => { btn.onclick = () => { bz.value = btn.dataset.b; bz.dataset.auto = '1'; run(); }; });
    } else if (r.unbekannt) box.innerHTML = '<small class="hint">PLZ noch unbekannt – Bezirk/Ort und Stadt eintragen, wird für die Zukunft gemerkt.</small>';
  };
  plz.addEventListener('input', run); run();
}
async function editSub(kind, pid, key, itemId) {
  const p = parentOf(kind, pid); if (!p) return;
  const def = SUB[key]; p[key] = p[key] || [];
  const item = itemId ? p[key].find(x => x.id === itemId) : null;
  const values = item ? { ...item } : {};
  if (key === 'logins' && item && item.pwEnc && KEY) { try { values.passwort = await decStr(KEY, item.pwEnc); } catch { values.passwort = ''; } }
  openForm({
    title: (item ? '' : 'Neu: ') + def.einzel, fields: def.fields(p, kind), values,
    onSave: async v => {
      const t = item || { id: uid() };
      if ('fotos' in v) { await applyFotos(t, 'fotos', v.fotos); delete v.fotos; }
      if (key === 'logins' && 'passwort' in v) { t.pwEnc = v.passwort && KEY ? await encStr(KEY, v.passwort) : ''; delete v.passwort; }
      Object.assign(t, v);
      if (!item) p[key].push(t);
      if (key === 'programmierer' && kind === 'o') {
        const mv = t.auchSystem; delete t.auchSystem;
        const g = mv && t.systemId && getGlt(t.systemId);
        if (g) {
          const np = { ...t }; delete np.systemId;
          g.programmierer = g.programmierer || []; g.programmierer.push(np); touch(g);
          p.programmierer = p.programmierer.filter(x => x !== t);
          p.gltSysteme = p.gltSysteme || [];
          let z = p.gltSysteme.find(x => x.systemId === g.id);
          if (!z) { z = { id: uid(), systemId: g.id, progIds: [] }; p.gltSysteme.push(z); }
          z.progIds = [...new Set([...(z.progIds || []), np.id])];
          toast('Auch bei „' + gltName(g) + '“ gespeichert');
        }
      }
      touch(p); await save(); OPEN.add(key === 'programmierer' && kind === 'o' ? 'glt' : key); render();
    },
    onDelete: item && (async () => {
      await deleteFotos(item.fotos);
      p[key] = p[key].filter(x => x !== item); touch(p);
      if (kind === 'g' && key === 'programmierer') for (const o of DB.objekte) for (const z of o.gltSysteme || []) if ((z.progIds || []).includes(item.id)) { z.progIds = z.progIds.filter(x => x !== item.id); touch(o); }
      await save(); render();
    }),
  });
}
function editGlt(id, forObjId) {
  const g = id ? getGlt(id) : null;
  openForm({
    title: g ? 'GLT-System bearbeiten' : 'Neues GLT-System',
    fields: [
      { k: 'hersteller', l: 'Hersteller / Marke', t: 'combo', opts: CFG.fabrikate, ph: 'Siemens, Sauter, Kieback&Peter …' },
      { k: 'software', l: 'Software / Produkt', t: 'text', req: 1, ph: 'Desigo CC, novaPro, Neutrino …' },
      { k: 'version', l: 'Versionen', t: 'text', ph: 'V5.1, V6 …' },
      { k: 'hinweise', l: 'Hinweise / Tipps', t: 'textarea', ph: 'Standardports, Eigenheiten, typische Fehler …' },
      { k: 'links', l: 'Links (eine Adresse pro Zeile)', t: 'textarea', ph: 'https://…' }],
    values: g ? { ...g } : {},
    onSave: async v => {
      const t = g || { id: uid(), programmierer: [], erstellt: now() };
      Object.assign(t, v); touch(t);
      if (v.hersteller && !CFG.fabrikate.includes(v.hersteller)) CFG.fabrikate.push(v.hersteller);
      if (!g) DB.glt.push(t);
      await save();
      if (forObjId) { render(); setTimeout(() => editZuord(forObjId, null, t.id), 60); }
      else if (!g) location.hash = '#/glt/' + t.id; else render();
    },
    onDelete: g && (async () => {
      const objs = objsWithGlt(g.id);
      if (objs.length && !confirm(`${objs.length} Objekt(e) nutzen dieses System. Die Zuordnung wird dort entfernt, objekteigene Programmierer bleiben erhalten. Fortfahren?`)) return;
      for (const o of DB.objekte) {
        let ch = false;
        if ((o.gltSysteme || []).some(z => z.systemId === g.id)) { o.gltSysteme = o.gltSysteme.filter(z => z.systemId !== g.id); ch = true; }
        for (const pr of o.programmierer || []) if (pr.systemId === g.id) { pr.systemId = ''; ch = true; }
        if (ch) touch(o);
      }
      DB.glt = DB.glt.filter(x => x !== g); tomb(g.id); await save(); location.hash = '#/glt';
    }),
  });
}
function editZuord(objId, zid, presetSys) {
  const o = getObj(objId); if (!o) return;
  if (!DB.glt.length) { if (confirm('Es gibt noch kein GLT-System. Jetzt eins anlegen?')) editGlt(null, objId); return; }
  o.gltSysteme = o.gltSysteme || [];
  const z = zid ? o.gltSysteme.find(x => x.id === zid) : null;
  const sysOpts = sortBy(DB.glt, gltName).map(g => ({ v: g.id, l: gltName(g) }));
  const progOpts = DB.glt.flatMap(g => (g.programmierer || []).map(pr => ({ v: pr.id, grp: g.id, l: [pr.firma, pr.name].filter(Boolean).join(' – ') + (pr.zustaendig ? ` (${pr.zustaendig})` : '') })));
  openForm({
    title: z ? 'GLT-Zuordnung' : 'GLT-System zuordnen',
    fields: [
      { k: 'systemId', l: 'GLT-System', t: 'select', opts: sysOpts, req: 1, leer: '– wählen –' },
      { k: 'progIds', l: 'Zuständige Programmierer', t: 'multi', opts: progOpts, leerText: 'Für dieses System sind noch keine Programmierer hinterlegt. Leg sie im Bereich GLT an – oder hier im Objekt als eigenen Programmierer.' },
      { k: 'notiz', l: 'Notiz zu diesem Objekt', t: 'textarea', ph: 'Version vor Ort, Server-Standort, Besonderheiten …' }],
    values: z ? { ...z } : { systemId: presetSys || '' },
    afterRender: frm => {
      const sel = frm.querySelector('[name=systemId]');
      const upd = () => {
        let n = 0;
        frm.querySelectorAll('.multi label').forEach(l => { const on = l.dataset.grp === sel.value; l.classList.toggle('hidden', !on); if (on) n++; });
        const h = frm.querySelector('.multi-leer'); if (h) h.classList.toggle('hidden', n > 0 || !sel.value);
      };
      sel.addEventListener('change', upd); upd();
    },
    onSave: async v => {
      const t = z || { id: uid() };
      Object.assign(t, v); if (!z) o.gltSysteme.push(t);
      touch(o); await save(); OPEN.add('glt'); render();
    },
    onDelete: z && (async () => { o.gltSysteme = o.gltSysteme.filter(x => x !== z); touch(o); await save(); render(); }),
  });
}
function editNach(id, objektId = '') {
  const n = id ? DB.nacharbeit.find(x => x.id === id) : null;
  const objOpts = sortBy(DB.objekte, o => o.name).map(o => ({ v: o.id, l: o.name }));
  openForm({
    title: n ? 'Nacharbeit' : 'Neue Nacharbeit',
    fields: [
      { k: 'text', l: 'Was ist zu tun?', t: 'textarea', req: 1, ph: 'Fühler tauschen, Angebot schicken, Rückruf …' },
      { k: 'objektId', l: 'Objekt', t: 'select', opts: objOpts, leer: '– ohne Objekt –' },
      { k: 'faellig', l: 'Fällig am (optional)', t: 'date' },
      { k: 'notiz', l: 'Notiz (mit wem abgesprochen …)', t: 'textarea' }],
    values: n ? { ...n } : { objektId },
    onSave: v => {
      const t = n || { id: uid(), erstellt: now(), erledigt: false };
      Object.assign(t, v); touch(t); if (!n) DB.nacharbeit.push(t); save(); render();
    },
    onDelete: n && (async () => { DB.nacharbeit = DB.nacharbeit.filter(x => x !== n); tomb(n.id); await save(); render(); }),
  });
}
function schnellNotiz(inboxId) {
  const ib = inboxId ? DB.inbox.find(x => x.id === inboxId) : null;
  const objOpts = sortBy(DB.objekte, o => o.name).map(o => ({ v: o.id, l: o.name }));
  openForm({
    title: ib ? 'Notiz zuordnen' : 'Schnell-Notiz', saveLabel: ib ? 'Zuordnen' : 'Speichern',
    fields: [
      { k: 'text', l: 'Notiz', t: 'textarea', ph: 'Einfach alles rein – sortieren kannst du später' },
      { k: 'objektId', l: 'Objekt', t: 'select', opts: objOpts, leer: '– später zuordnen –' },
      { k: 'fotos', l: 'Fotos', t: 'fotos' }],
    values: ib ? { text: ib.text, fotos: ib.fotos } : {},
    onSave: async v => {
      const t = ib || { id: uid(), datum: todayISO() };
      await applyFotos(t, 'fotos', v.fotos);
      t.text = v.text;
      if (!t.text && !(t.fotos || []).length) { $('#frmErr').textContent = 'Notiz ist leer.'; $('#frm button[type=submit]').disabled = false; return false; }
      if (v.objektId) {
        const o = getObj(v.objektId);
        o.notizen = o.notizen || []; o.notizen.push({ id: t.id, datum: t.datum, text: t.text, fotos: t.fotos || [] }); touch(o);
        if (ib) { DB.inbox = DB.inbox.filter(x => x !== ib); tomb(ib.id); }
        toast('Bei „' + o.name + '“ gespeichert');
      } else { touch(t); if (!ib) DB.inbox.push(t); toast('In „Unsortiert“ gespeichert'); }
      await save(); render();
    },
    onDelete: ib && (async () => { await deleteFotos(ib.fotos); DB.inbox = DB.inbox.filter(x => x !== ib); tomb(ib.id); await save(); render(); }),
  });
}

/* ---------- Bausteine ---------- */
function head(title, meta, acts = '', back = '') {
  return `<div class="stripe"></div>${back}<div class="top"><h1>${title}</h1><div class="acts">${acts}${CFG.pin ? `<button class="icon-btn" data-act="lock" aria-label="Sperren">${ic('lock')}</button>` : ''}</div></div>${meta ? `<div class="meta">${meta}</div>` : '<div style="height:12px"></div>'}`;
}
function backLink(href, text) { return `<a class="back" href="${href}">${ic('left')} ${esc(text)}</a>`; }
function objRow(o, extraSub = '') {
  const na = openNach(o.id).length; const ws = wartungStatus(o);
  let tag = '';
  if (na) tag = `<span class="tag r">NACHARBEIT ${na}</span>`;
  else if (ws && ws.over) tag = `<span class="tag r">WARTUNG</span>`;
  else if (ws && ws.due) tag = `<span class="tag g">WARTUNG</span>`;
  const sub = [o.betreiber, o.bezirk || o.stadt, (o.anlagen || []).slice(0, 2).map(a => a.bezeichnung).join(', ')].filter(Boolean).join(' / ');
  return `<div class="row"><div class="main" data-go="#/objekt/${o.id}"><div class="ti"><span>${esc(o.name)}</span>${tag}</div><div class="su">${esc(sub)}${extraSub}</div></div></div>`;
}
function kontaktRow(c, kind, pid, src = '') {
  const tel = c.mobil || c.telefon;
  return `<div class="row"><div class="main" data-act="editSub" data-kind="${kind}" data-pid="${pid}" data-key="kontakte" data-id="${c.id}">
    <div class="ti"><span>${c.star ? ic('star', 'gold') + ' ' : ''}${esc(c.name)}</span></div>
    <div class="su">${esc([c.rolle, src].filter(Boolean).join(' · '))}</div>
    <div class="mono small muted">${esc([c.telefon, c.mobil].filter(Boolean).join(' / '))}${c.email ? ' · ' + esc(c.email) : ''}</div></div>
    ${c.email ? `<a class="icon-btn sm" href="mailto:${esc(c.email)}" aria-label="E-Mail">${ic('mail')}</a>` : ''}
    ${tel ? `<a class="icon-btn fill" href="${esc(telHref(tel))}" aria-label="Anrufen">${ic('phone')}</a>` : ''}</div>`;
}

/* ---------- Ansichten ---------- */
function viewStart() {
  const nOpen = openNach().length;
  const nW = DB.objekte.filter(o => { const s = wartungStatus(o); return s && s.due; }).length;
  const nWover = DB.objekte.filter(o => { const s = wartungStatus(o); return s && s.over; }).length;
  const d = new Date();
  const wd = ['SO', 'MO', 'DI', 'MI', 'DO', 'FR', 'SA'][d.getDay()];
  const meta = `${wd} ${fmtShort(todayISO())} / ${DB.objekte.length} Objekte / ${DB.glt.length} GLT-Systeme`;
  return head('Objektbuch', meta) + backupBanner() + `
    <div class="search">${ic('search')}<input id="q" type="search" placeholder="Objekt, IP, Telefon, GLT…" autocomplete="off" value="${esc(listState.startQ || '')}"></div>
    <div id="startDyn">${startDyn(nOpen, nW, nWover)}</div>`;
}
function startDyn(nOpen, nW, nWover) {
  const q = (listState.startQ || '').trim();
  if (q.length >= 2) return searchResults(q);
  const recent = CFG.recent.map(getObj).filter(Boolean);
  return `<div class="tiles">
      <a class="tile${nOpen ? ' alarm' : ''}" href="#/nacharbeit"><div class="t">NACHARBEIT</div><div class="n">${String(nOpen).padStart(2, '0')}</div></a>
      <a class="tile" href="#/objekte"><div class="t">OBJEKTE</div><div class="n">${String(DB.objekte.length).padStart(2, '0')}</div></a>
      <a class="tile" href="#/glt"><div class="t">GLT-SYSTEME</div><div class="n">${String(DB.glt.length).padStart(2, '0')}</div></a>
      <a class="tile${nWover ? ' alarm' : ''}" href="#/wartung"><div class="t">WARTUNG FÄLLIG</div><div class="n">${String(nW).padStart(2, '0')}</div></a>
    </div>
    ${DB.inbox.length ? `<div class="label">Unsortiert (${DB.inbox.length})</div><div class="rows">${sortBy(DB.inbox, x => x.datum).reverse().map(ib => `
      <div class="row"><div class="main" data-act="inbox" data-id="${ib.id}"><div class="su">${fmtDate(ib.datum)}</div><div class="tx">${esc(ib.text)}</div>${thumbs(ib.fotos)}</div>
      <button class="btn gold" data-act="inbox" data-id="${ib.id}" style="min-height:36px;padding:6px 12px;font-size:13px">Zuordnen</button></div>`).join('')}</div>` : ''}
    <div class="label">Zuletzt angesehen</div>
    ${recent.length ? `<div class="rows">${recent.map(o => objRow(o)).join('')}</div>` : `<div class="empty">Noch nichts angesehen. ${DB.objekte.length ? '' : 'Leg dein erstes Objekt an oder lade unter Verwaltung Beispieldaten.'}</div>`}
    <div class="btnrow"><button class="btn primary" style="flex:1" data-act="schnell">${ic('bolt')} Schnell-Notiz</button><button class="btn gold" style="flex:1" data-act="newObj">${ic('plus')} Neues Objekt</button></div>`;
}
function backupBanner() {
  const hasData = DB.objekte.length || DB.glt.length;
  if (!hasData) return '';
  const days = CFG.lastExport ? Math.floor((now() - CFG.lastExport) / 86400000) : null;
  const n = CFG.aenderungen || 0, lim = Number(CFG.backupNachAenderungen || 0);
  const zuAlt = days === null || days >= Number(CFG.backupErinnerungTage || 14);
  const zuViel = lim > 0 && n >= lim;
  if (!zuAlt && !zuViel) return '';
  const txt = zuViel ? `${n} Änderungen ungesichert${days === null ? ' – noch nie gesichert' : ''}.` : `Letzte Sicherung: ${days === null ? 'noch nie' : 'vor ' + days + ' Tagen'}.`;
  return `<div class="banner">${ic('alert', 'red')}<div class="main">${txt} Daten liegen nur auf diesem Gerät.</div><button class="btn gold" data-act="export" style="min-height:36px;padding:6px 12px;font-size:13px">Sichern</button></div><div style="height:12px"></div>`;
}

/* Suche über alles */
function searchResults(q) {
  const ql = norm(q);
  const qd = /^[\d\s/+\-()]+$/.test(q) ? digits(q) : '';
  const m = (...vals) => vals.some(v => v && (norm(v).includes(ql) || (qd.length >= 3 && digits(v).includes(qd))));
  const hits = [];
  const add = (type, html) => hits.push(`<div class="row"><span class="hit-type">${type}</span>${html}</div>`);
  const go = (o, sec) => `data-go="#/objekt/${o.id}${sec ? '?s=' + sec : ''}"`;
  for (const o of DB.objekte) {
    const kn = o.betreiber || '';
    if (m(o.name, o.strasse, o.plz, o.stadt, o.bezirk, o.art, kn, o.zugang, o.parken, o.info, ...(o.tags || []), ...Object.values(o.zusatz || {})))
      add('OBJEKT', `<div class="main" ${go(o)}><div class="ti"><span>${esc(o.name)}</span></div><div class="su">${esc([kn, adresse(o)].filter(Boolean).join(' / '))}</div></div>`);
    for (const n of o.netz || []) if (m(n.ip, n.bezeichnung, n.url, n.notiz))
      add('IP', `<div class="main" ${go(o, 'netz')}><div class="ti"><span class="mono">${esc(n.ip || n.url)}</span></div><div class="su">${esc(n.bezeichnung)} · ${esc(o.name)}</div></div>${n.ip ? `<button class="icon-btn" data-act="copy" data-v="${esc(n.ip)}" aria-label="Kopieren">${ic('copy')}</button>` : ''}`);
    for (const l of o.logins || []) if (m(l.bezeichnung, l.url, l.benutzer, l.notiz))
      add('LOGIN', `<div class="main" ${go(o, 'logins')}><div class="ti"><span>${esc(l.bezeichnung)}</span></div><div class="su">${esc([l.url, l.benutzer].filter(Boolean).join(' · '))} · ${esc(o.name)}</div></div>${l.pwEnc ? `<button class="icon-btn" data-act="copyPw" data-o="${o.id}" data-id="${l.id}" aria-label="Passwort kopieren">${ic('key')}</button>` : ''}`);
    for (const a of o.anlagen || []) if (m(a.bezeichnung, a.typ, a.fabrikat, a.regler, a.standort, a.notiz))
      add('ANLAGE', `<div class="main" ${go(o, 'anlagen')}><div class="ti"><span>${esc(a.bezeichnung)}</span></div><div class="su">${esc([a.typ, a.fabrikat, a.regler].filter(Boolean).join(' / '))} · ${esc(o.name)}</div></div>`);
    for (const c of o.programmierer || []) if (m(c.firma, c.name, c.zustaendig, c.telefon, c.mobil, c.email))
      add('PROGR.', `<div class="main" ${go(o, 'glt')}><div class="ti"><span>${esc([c.firma, c.name].filter(Boolean).join(' – '))}</span></div><div class="su">${esc([c.zustaendig, o.name].filter(Boolean).join(' · '))}</div><div class="mono small muted">${esc(c.mobil || c.telefon || '')}</div></div>${(c.mobil || c.telefon) ? `<a class="icon-btn fill" href="${esc(telHref(c.mobil || c.telefon))}">${ic('phone')}</a>` : ''}`);
    for (const c of o.kontakte || []) if (m(c.name, c.rolle, c.telefon, c.mobil, c.email))
      add('KONTAKT', `<div class="main" ${go(o, 'kontakte')}><div class="ti"><span>${esc(c.name)}</span></div><div class="su">${esc([c.rolle, o.name].filter(Boolean).join(' · '))}</div><div class="mono small muted">${esc(c.mobil || c.telefon || '')}</div></div>${(c.mobil || c.telefon) ? `<a class="icon-btn fill" href="${esc(telHref(c.mobil || c.telefon))}">${ic('phone')}</a>` : ''}`);
    for (const s of o.stoerungen || []) if (m(s.problem, s.ursache, s.loesung, s.anlage))
      add('STÖRUNG', `<div class="main" ${go(o, 'stoerungen')}><div class="ti"><span>${esc((s.problem || '').slice(0, 70))}</span></div><div class="su">${fmtDate(s.datum)} · ${esc(o.name)}</div></div>`);
    for (const n of o.notizen || []) if (m(n.text))
      add('NOTIZ', `<div class="main" ${go(o, 'notizen')}><div class="tx">${esc(snip(n.text, ql))}</div><div class="su">${fmtDate(n.datum)} · ${esc(o.name)}</div></div>`);
  }
  for (const g of DB.glt) {
    if (m(g.hersteller, g.software, g.version, g.hinweise, g.links))
      add('GLT', `<div class="main" data-go="#/glt/${g.id}"><div class="ti"><span>${esc(gltName(g))}</span></div><div class="su">${objsWithGlt(g.id).length} Objekte · ${(g.programmierer || []).length} Programmierer</div></div>`);
    for (const c of g.programmierer || []) if (m(c.firma, c.name, c.zustaendig, c.telefon, c.mobil, c.email))
      add('PROGR.', `<div class="main" data-go="#/glt/${g.id}"><div class="ti"><span>${esc([c.firma, c.name].filter(Boolean).join(' – '))}</span></div><div class="su">${esc([gltName(g), c.zustaendig].filter(Boolean).join(' · '))}</div><div class="mono small muted">${esc(c.mobil || c.telefon || '')}</div></div>${(c.mobil || c.telefon) ? `<a class="icon-btn fill" href="${esc(telHref(c.mobil || c.telefon))}">${ic('phone')}</a>` : ''}`);
  }
  for (const n of DB.nacharbeit) if (m(n.text, n.notiz))
    add('NACHARB.', `<div class="main" data-act="editNach" data-id="${n.id}"><div class="tx">${esc(n.text)}</div><div class="su">${n.erledigt ? 'ERLEDIGT · ' : ''}${esc((getObj(n.objektId) || {}).name || '')}</div></div>`);
  for (const ib of DB.inbox) if (m(ib.text))
    add('UNSORT.', `<div class="main" data-act="inbox" data-id="${ib.id}"><div class="tx">${esc(snip(ib.text, ql))}</div></div>`);
  if (!hits.length) return `<div class="empty" style="padding-top:20px">Nichts gefunden für „${esc(q)}“.</div>`;
  return `<div class="label">${hits.length} Treffer</div><div class="rows">${hits.slice(0, 80).join('')}</div>`;
}
function snip(t, ql) {
  t = String(t || ''); const i = norm(t).indexOf(ql);
  if (i < 0 || t.length < 120) return t.slice(0, 160);
  const s = Math.max(0, i - 50); return (s ? '…' : '') + t.slice(s, s + 140) + '…';
}

function viewObjekte() {
  const s = listState;
  const bezirkeUsed = [...new Set(DB.objekte.map(o => o.bezirk).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  const bOpts = betreiberListe();
  const gOpts = sortBy(DB.glt.filter(g => objsWithGlt(g.id).length), gltName);
  const arten = [...new Set(DB.objekte.map(o => o.art).filter(Boolean))].sort();
  return head('Objekte', `${DB.objekte.length} Objekte`, `<button class="icon-btn fill" data-act="newObj" aria-label="Neues Objekt">${ic('plus')}</button>`) + `
    <div class="search">${ic('search')}<input id="oq" type="search" placeholder="Name, Adresse, Betreiber…" value="${esc(s.q)}" autocomplete="off"></div>
    ${bezirkeUsed.length ? `<div class="chips"><button class="chip${!s.bezirk ? ' on' : ''}" data-act="fBezirk" data-v="">Alle</button>${bezirkeUsed.map(b => `<button class="chip${s.bezirk === b ? ' on' : ''}" data-act="fBezirk" data-v="${esc(b)}">${esc(b)}</button>`).join('')}</div>` : ''}
    <div class="filters">
      <select id="fBetr" aria-label="Betreiber"><option value="">Alle Betreiber</option>${bOpts.map(b => `<option${s.betr === b ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>
      <select id="fGlt" aria-label="GLT"><option value="">Alle GLT</option>${gOpts.map(g => `<option value="${g.id}"${s.glt === g.id ? ' selected' : ''}>${esc(gltName(g))}</option>`).join('')}</select>
      <select id="fArt" aria-label="Objektart"><option value="">Alle Arten</option>${arten.map(a => `<option${s.art === a ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>
      <select id="fSort" aria-label="Sortierung">${[['name', 'A–Z'], ['bezirk', 'Bezirk'], ['kunde', 'Betreiber'], ['neu', 'Zuletzt geändert']].map(([v, l]) => `<option value="${v}"${s.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div id="oList" style="margin-top:12px">${objList()}</div>`;
}
function objList() {
  const s = listState; const ql = norm(s.q);
  let list = DB.objekte.filter(o =>
    (!s.bezirk || o.bezirk === s.bezirk) && (!s.betr || o.betreiber === s.betr) && (!s.art || o.art === s.art) &&
    (!s.glt || (o.gltSysteme || []).some(z => z.systemId === s.glt)) &&
    (!ql || [o.name, adresse(o), o.bezirk, o.betreiber, ...(o.tags || [])].some(v => norm(v).includes(ql))));
  if (s.sort === 'neu') list = [...list].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  else if (s.sort === 'bezirk') list = sortBy(list, o => (o.bezirk || 'zzz') + o.name);
  else if (s.sort === 'kunde') list = sortBy(list, o => (o.betreiber || 'zzz') + o.name);
  else list = sortBy(list, o => o.name);
  if (!DB.objekte.length) return `<div class="empty">Noch keine Objekte. Tippe auf + um das erste anzulegen.</div>`;
  if (!list.length) return `<div class="empty">Keine Treffer.</div>`;
  return `<div class="rows">${list.map(o => objRow(o)).join('')}</div>`;
}

function quickAccess(o) {
  const items = [];
  let kontakte = (o.kontakte || []).filter(c => c.star);
  if (!kontakte.length && o.kontakte && o.kontakte[0]) kontakte = [o.kontakte[0]];
  for (const c of kontakte) {
    const tel = c.mobil || c.telefon;
    items.push(`<div class="q"><div class="main"><div class="v">${esc(c.name)}${c.rolle ? ' · ' + esc(c.rolle) : ''}</div><div class="mono small muted">${esc(tel || c.email || '')}</div></div><div class="acts">${tel ? `<button class="icon-btn sm" data-act="copy" data-v="${esc(tel)}" aria-label="Nummer kopieren">${ic('copy')}</button><a class="icon-btn fill" href="${esc(telHref(tel))}" aria-label="Anrufen">${ic('phone')}</a>` : c.email ? `<a class="icon-btn" href="mailto:${esc(c.email)}">${ic('mail')}</a>` : ''}</div></div>`);
  }
  let netz = (o.netz || []).filter(n => n.star); if (!netz.length && o.netz && o.netz[0]) netz = [o.netz[0]];
  for (const n of netz) {
    const h = ipHref(n);
    items.push(`<div class="q"><div class="main"><div class="k">${esc(n.bezeichnung)}</div><div class="v mono">${esc(n.ip || n.url)}${n.port ? ':' + esc(n.port) : ''}</div></div><div class="acts"><button class="icon-btn" data-act="copy" data-v="${esc(n.ip || n.url)}" aria-label="Kopieren">${ic('copy')}</button>${h ? `<a class="icon-btn sm" href="${esc(h)}" target="_blank" rel="noopener" aria-label="Öffnen">${ic('ext')}</a>` : ''}</div></div>`);
  }
  let logins = (o.logins || []).filter(l => l.star); if (!logins.length && o.logins && o.logins[0]) logins = [o.logins[0]];
  for (const l of logins) items.push(loginQ(o, l));
  for (const z of o.gltSysteme || []) {
    const g = getGlt(z.systemId); if (!g) continue;
    const progs = [...(z.progIds || []).map(id => gltProg(id)[1]).filter(Boolean), ...(o.programmierer || []).filter(pr => pr.systemId === g.id)];
    if (!progs.length) items.push(`<div class="q"><div class="main" data-go="#/glt/${g.id}" style="cursor:pointer"><div class="k">GLT-System</div><div class="v">${esc(gltName(g))}</div></div></div>`);
    for (const pr of progs) items.push(progQ(pr, gltName(g)));
  }
  for (const pr of (o.programmierer || []).filter(pr => !pr.systemId || !getGlt(pr.systemId))) items.push(progQ(pr, ''));
  for (const a of (o.anlagen || []).filter(a => a.star))
    items.push(`<div class="q"><div class="main"><div class="k">${esc(a.typ || 'Anlage')}</div><div class="v">${esc(a.bezeichnung)}${a.fabrikat ? ' · ' + esc(a.fabrikat) : ''}</div>${a.standort ? `<div class="small muted">${esc(a.standort)}</div>` : ''}</div></div>`);
  if (o.zugang || o.parken)
    items.push(`<div class="q"><div class="main"><div class="k">Zugang${o.parken ? ' / Parken' : ''}</div><div class="v" style="font-size:14px;white-space:pre-wrap">${esc(o.zugang)}${o.parken ? (o.zugang ? '\n' : '') + 'P: ' + esc(o.parken) : ''}</div></div>${adresse(o) ? `<div class="acts"><a class="icon-btn" href="${mapsUrl(adresse(o))}" target="_blank" rel="noopener" aria-label="Navigation">${ic('pin')}</a></div>` : ''}</div>`);
  if (!items.length) return `<div class="quick"><div class="q"><div class="main small muted">Noch nichts hinterlegt. Kontakte, IPs und Logins erscheinen hier automatisch – oder markiere Einträge mit „Im Schnellzugriff anzeigen“.</div></div></div>`;
  return `<div class="quick">${items.join('')}</div>`;
}
function progQ(pr, sys) {
  const tel = pr.mobil || pr.telefon;
  return `<div class="q"><div class="main"><div class="k">Programmierer${sys ? ' · ' + esc(sys) : ''}</div><div class="v">${esc([pr.firma, pr.name].filter(Boolean).join(' – '))}</div><div class="mono small muted">${esc(tel || pr.email || '')}</div></div><div class="acts">${tel ? `<button class="icon-btn sm" data-act="copy" data-v="${esc(tel)}" aria-label="Nummer kopieren">${ic('copy')}</button><a class="icon-btn fill" href="${esc(telHref(tel))}" aria-label="Anrufen">${ic('phone')}</a>` : pr.email ? `<a class="icon-btn" href="mailto:${esc(pr.email)}">${ic('mail')}</a>` : ''}</div></div>`;
}
function progRow(pr, attrs, extra = '') {
  const tel = pr.mobil || pr.telefon;
  return `<div class="row"><div class="main" data-act="editSub" ${attrs} data-id="${pr.id}">
    <div class="ti"><span>${esc([pr.firma, pr.name].filter(Boolean).join(' – ') || '–')}</span></div>
    <div class="su">${esc(pr.zustaendig || '')}</div>
    <div class="mono small muted">${esc([pr.telefon, pr.mobil].filter(Boolean).join(' / '))}${pr.email ? ' · ' + esc(pr.email) : ''}</div>${extra}${pr.notiz ? `<div class="tx small">${esc(pr.notiz)}</div>` : ''}</div>
    ${pr.email ? `<a class="icon-btn sm" href="mailto:${esc(pr.email)}" aria-label="E-Mail">${ic('mail')}</a>` : ''}
    ${tel ? `<a class="icon-btn fill" href="${esc(telHref(tel))}" aria-label="Anrufen">${ic('phone')}</a>` : ''}</div>`;
}
function loginQ(o, l) {
  return `<div class="q"><div class="main"><div class="k">${esc(l.bezeichnung)}${l.url ? ' · ' + esc(l.url) : ''}</div><div class="v mono"><span data-act="copy" data-v="${esc(l.benutzer || '')}" style="cursor:pointer">${esc(l.benutzer || '–')}</span> / <span id="pw-${l.id}">${l.pwEnc ? '••••••••' : '<span class="muted">kein PW</span>'}</span></div></div>
    <div class="acts">${l.pwEnc ? `<button class="icon-btn" data-act="revealPw" data-o="${o.id}" data-id="${l.id}" aria-label="Anzeigen">${ic('eye')}</button><button class="icon-btn" data-act="copyPw" data-o="${o.id}" data-id="${l.id}" aria-label="Passwort kopieren">${ic('copy')}</button>` : ''}</div></div>`;
}
function section(key, title, icon, count, body, opts = {}) {
  const open = OPEN.has(key);
  return `<div class="sec" id="sec-${key}"><button class="sec-head${opts.alarm ? ' alarm' : ''}" data-act="toggleSec" data-k="${key}">${ic(icon)}<span>${esc(title)}</span><span class="cnt">${count === '' ? '' : count} ${open ? '▾' : '›'}</span></button>${open ? `<div class="sec-body">${body}</div>` : ''}</div>`;
}
function addBtn(act, label, attrs) { return `<button class="add" data-act="${act}" ${attrs}>${ic('plus')} ${esc(label)}</button>`; }
function subAttrs(kind, pid, key) { return `data-kind="${kind}" data-pid="${pid}" data-key="${key}"`; }

function viewObjekt(id, sec) {
  const o = getObj(id);
  if (!o) return head('Nicht gefunden', '', '', backLink('#/objekte', 'Objekte')) + '<div class="empty">Dieses Objekt gibt es nicht (mehr).</div>';
  if (sec) OPEN.add(sec);
  if (CFG.recent[0] !== o.id) addRecent(o.id);
  const meta = [o.betreiber, o.bezirk, [o.plz, o.stadt].filter(Boolean).join(' ')].filter(Boolean).map(esc).join(' / ');
  const A = (key) => subAttrs('o', o.id, key);
  const subRow = (key, x, titel, sub, extra = '', right = '') => `<div class="row"><div class="main" data-act="editSub" ${A(key)} data-id="${x.id}"><div class="ti"><span>${x.star ? ic('star', 'gold') + ' ' : ''}${titel}</span></div>${sub ? `<div class="su">${sub}</div>` : ''}${extra}</div>${right}</div>`;

  const anl = (o.anlagen || []).map(a => subRow('anlagen', a, esc(a.bezeichnung), esc([a.typ, a.fabrikat, a.regler].filter(Boolean).join(' / ')), (a.standort ? `<div class="small muted">${esc(a.standort)}</div>` : '') + (a.notiz ? `<div class="tx small">${esc(a.notiz)}</div>` : ''))).join('');
  const net = (o.netz || []).map(n => subRow('netz', n, `<span class="mono">${esc(n.ip || n.url || '–')}${n.port ? ':' + esc(n.port) : ''}</span>`, esc(n.bezeichnung), n.notiz ? `<div class="tx small">${esc(n.notiz)}</div>` : '',
    `${n.ip || n.url ? `<button class="icon-btn" data-act="copy" data-v="${esc(n.ip || n.url)}" aria-label="Kopieren">${ic('copy')}</button>` : ''}${ipHref(n) ? `<a class="icon-btn sm" href="${esc(ipHref(n))}" target="_blank" rel="noopener">${ic('ext')}</a>` : ''}`)).join('');
  const log = (o.logins || []).map(l => `<div class="row"><div class="main" data-act="editSub" ${A('logins')} data-id="${l.id}"><div class="ti"><span>${l.star ? ic('star', 'gold') + ' ' : ''}${esc(l.bezeichnung)}</span></div><div class="su">${esc(l.url || '')}</div><div class="mono small">${esc(l.benutzer || '–')} / <span id="pw2-${l.id}">${l.pwEnc ? '••••••••' : 'kein PW'}</span></div>${l.notiz ? `<div class="tx small">${esc(l.notiz)}</div>` : ''}</div>
    ${l.benutzer ? `<button class="icon-btn sm" data-act="copy" data-v="${esc(l.benutzer)}" aria-label="Benutzer kopieren">${ic('users')}</button>` : ''}${l.pwEnc ? `<button class="icon-btn" data-act="revealPw" data-o="${o.id}" data-id="${l.id}" aria-label="Anzeigen">${ic('eye')}</button><button class="icon-btn" data-act="copyPw" data-o="${o.id}" data-id="${l.id}" aria-label="Kopieren">${ic('copy')}</button>` : ''}</div>`).join('');
  const kon = (o.kontakte || []).map(c => kontaktRow(c, 'o', o.id)).join('');
  const nKon = (o.kontakte || []).length;
  const zs = o.gltSysteme || [];
  const gltHtml = zs.map(z => {
    const g = getGlt(z.systemId);
    const progs = (z.progIds || []).map(id => gltProg(id)[1]).filter(Boolean);
    const own = (o.programmierer || []).filter(pr => pr.systemId === z.systemId);
    return `<div class="gltbox"><div class="row" style="border-bottom:0"><div class="main" data-act="editZuord" data-o="${o.id}" data-id="${z.id}"><div class="ti"><span class="gold">${esc(gltName(g) || 'Unbekanntes System')}</span></div>${g && g.version ? `<div class="su">${esc(g.version)}</div>` : ''}${z.notiz ? `<div class="tx small">${esc(z.notiz)}</div>` : ''}</div>${g ? `<a class="icon-btn sm" href="#/glt/${g.id}" aria-label="GLT-Seite">${ic('right')}</a>` : ''}</div>
      ${progs.length || own.length ? `<div class="rows">${progs.map(pr => progRow(pr, subAttrs('g', g.id, 'programmierer'))).join('')}${own.map(pr => progRow(pr, subAttrs('o', o.id, 'programmierer'), '<div class="su gold">nur dieses Objekt</div>')).join('')}</div>` : '<div class="small muted" style="padding:0 0 8px">Noch kein Programmierer zugeordnet.</div>'}</div>`;
  }).join('');
  const ownFree = (o.programmierer || []).filter(pr => !pr.systemId || !zs.some(z => z.systemId === pr.systemId));
  const gltSec = gltHtml + (ownFree.length ? `<div class="label">Weitere Programmierer</div><div class="rows">${ownFree.map(pr => progRow(pr, subAttrs('o', o.id, 'programmierer'))).join('')}</div>` : '') +
    `<div class="btnrow" style="margin-top:2px">${addBtn('newZuord', 'GLT-System zuordnen', `data-o="${o.id}"`)}${addBtn('editSub', 'Programmierer (nur Objekt)', A('programmierer'))}</div>`;

  const ws = wartungStatus(o);
  const checks = (o.wartungCheck || []);
  const wart = `${ws ? `<div class="kv"><div class="k">Intervall</div><div class="v">${esc(o.wartungIntervall)} Monate</div>
      <div class="k">Letzte</div><div class="v">${o.letzteWartung ? fmtDate(o.letzteWartung) : 'noch nie erfasst'}</div>
      <div class="k">Nächste</div><div class="v ${ws.over ? 'red' : ws.due ? 'gold' : ''}">${fmtDate(ws.next)} (${ws.days < 0 ? 'seit ' + (-ws.days) + ' Tagen überfällig' : ws.days === 0 ? 'heute' : 'in ' + ws.days + ' Tagen'})</div></div>`
      : `<div class="empty">Kein Wartungsintervall hinterlegt. <a href="#" data-act="editObj" data-id="${o.id}">Im Objekt eintragen</a></div>`}
    ${checks.length ? `<div class="label" style="margin-top:6px">Checkliste</div>${checks.map(c => `<div class="check${c.done ? ' done' : ''}"><input type="checkbox" data-act="checkW" data-o="${o.id}" data-id="${c.id}"${c.done ? ' checked' : ''} aria-label="Erledigt"><div class="main" data-act="editSub" ${A('wartungCheck')} data-id="${c.id}"><div class="tx">${esc(c.text)}</div>${c.anlage ? `<div class="su">${esc(c.anlage)}</div>` : ''}</div></div>`).join('')}` : ''}
    ${addBtn('editSub', 'Prüfpunkt', A('wartungCheck'))}
    ${ws ? `<button class="btn gold block" data-act="wartungDone" data-id="${o.id}">${ic('check')} Wartung heute erledigt</button>` : ''}`;

  const nach = DB.nacharbeit.filter(n => n.objektId === o.id);
  const nachOpen = nach.filter(n => !n.erledigt);
  const nachHtml = nachRows(sortBy(nachOpen, n => n.faellig || '9999')) + (nach.length > nachOpen.length ? `<div class="small muted" style="padding:6px 0">${nach.length - nachOpen.length} erledigt</div>` : '') + addBtn('newNach', 'Nacharbeit', `data-o="${o.id}"`);

  const st = sortBy(o.stoerungen || [], s => s.datum || '').reverse().map(s => `<div class="row"><div class="main" data-act="editSub" ${A('stoerungen')} data-id="${s.id}">
      <div class="su">${fmtDate(s.datum)}${s.anlage ? ' · ' + esc(s.anlage) : ''}</div><div class="tx"><b>Problem:</b> ${esc(s.problem)}</div>${s.ursache ? `<div class="tx"><span class="muted">Ursache:</span> ${esc(s.ursache)}</div>` : ''}${s.loesung ? `<div class="tx"><span class="gold">Lösung:</span> ${esc(s.loesung)}</div>` : ''}${thumbs(s.fotos)}</div></div>`).join('');
  const no = sortBy(o.notizen || [], n => n.datum || '').reverse().map(n => `<div class="row"><div class="main" data-act="editSub" ${A('notizen')} data-id="${n.id}"><div class="su">${fmtDate(n.datum)}</div><div class="tx">${esc(n.text)}</div>${thumbs(n.fotos)}</div></div>`).join('');

  const stamm = `<div class="kv">
      ${o.betreiber ? `<div class="k">Betreiber</div><div class="v">${esc(o.betreiber)}</div>` : ''}
      ${adresse(o) ? `<div class="k">Adresse</div><div class="v"><a href="${mapsUrl(adresse(o))}" target="_blank" rel="noopener">${esc(adresse(o))}</a></div>` : ''}
      ${o.bezirk ? `<div class="k">Bezirk</div><div class="v">${esc(o.bezirk)}</div>` : ''}
      ${o.art ? `<div class="k">Objektart</div><div class="v">${esc(o.art)}</div>` : ''}
      ${o.zugang ? `<div class="k">Zugang</div><div class="v">${esc(o.zugang)}</div>` : ''}
      ${o.parken ? `<div class="k">Parken</div><div class="v">${esc(o.parken)}</div>` : ''}
      ${Object.entries(o.zusatz || {}).filter(([, v]) => v).map(([kk, v]) => `<div class="k">${esc(kk)}</div><div class="v">${esc(v)}</div>`).join('')}
      ${(o.tags || []).length ? `<div class="k">Tags</div><div class="v">${o.tags.map(t => `<span class="chip" style="display:inline-block;margin:0 4px 4px 0">${esc(t)}</span>`).join('')}</div>` : ''}
      ${o.info ? `<div class="k">Infos</div><div class="v">${esc(o.info)}</div>` : ''}
    </div><button class="add" data-act="editObj" data-id="${o.id}">${ic('edit')} Stammdaten bearbeiten</button>`;

  const left = `<div class="label">Schnellzugriff</div>${quickAccess(o)}`;
  const right = `<div class="label">Details</div>
    ${section('stamm', 'Stammdaten', 'building', '', stamm)}
    ${section('anlagen', 'Anlagen', 'cpu', (o.anlagen || []).length, (anl ? `<div class="rows">${anl}</div>` : '') + addBtn('editSub', 'Anlage', A('anlagen')))}
    ${section('netz', 'Netzwerk / IPs', 'network', (o.netz || []).length, (net ? `<div class="rows">${net}</div>` : '') + addBtn('editSub', 'IP-Adresse', A('netz')))}
    ${section('logins', 'Zugänge / Logins', 'key', (o.logins || []).length, (log ? `<div class="rows">${log}</div>` : '') + addBtn('editSub', 'Login', A('logins')))}
    ${section('glt', 'GLT / Programmierer', 'cpu', zs.length ? zs.map(z => (getGlt(z.systemId) || {}).software || '?').join(', ') : '', gltSec)}
    ${section('kontakte', 'Ansprechpartner', 'users', nKon, (kon ? `<div class="rows">${kon}</div>` : '') + addBtn('editSub', 'Ansprechpartner', A('kontakte')))}
    ${section('wartung', 'Wartung', 'wrench', ws ? (ws.over ? 'ÜBERFÄLLIG' : ws.due ? 'FÄLLIG' : fmtShort(ws.next)) : '', wart, { alarm: ws && ws.over })}
    ${section('nacharbeit', 'Nacharbeit', 'bolt', nachOpen.length, nachHtml, { alarm: nachOpen.length > 0 })}
    ${section('stoerungen', 'Störungshistorie', 'alert', (o.stoerungen || []).length, (st ? `<div class="rows">${st}</div>` : '') + addBtn('editSub', 'Störung dokumentieren', A('stoerungen')), { alarm: false })}
    ${section('notizen', 'Notizen / Fotos', 'notes', (o.notizen || []).length, (no ? `<div class="rows">${no}</div>` : '') + addBtn('editSub', 'Notiz / Foto', A('notizen')))}`;

  return head(esc(o.name), meta, `<button class="icon-btn" data-act="editObj" data-id="${o.id}" aria-label="Bearbeiten">${ic('edit')}</button>${adresse(o) ? `<a class="icon-btn" href="${mapsUrl(adresse(o))}" target="_blank" rel="noopener" aria-label="Navigation">${ic('pin')}</a>` : ''}`, backLink('#/objekte', 'Objekte')) +
    `<div class="grid2"><div class="colL">${left}<button class="btn primary block" style="margin-top:14px" data-act="addInfo" data-id="${o.id}">${ic('plus')} Info hinzufügen</button></div><div>${right}</div></div>`;
}
function nachRows(list, showObj = false) {
  const t = todayISO();
  return list.map(n => {
    const over = n.faellig && !n.erledigt && n.faellig < t;
    const o = getObj(n.objektId);
    return `<div class="check${n.erledigt ? ' done' : ''}"><input type="checkbox" data-act="checkN" data-id="${n.id}"${n.erledigt ? ' checked' : ''} aria-label="Erledigt">
      <div class="main" data-act="editNach" data-id="${n.id}"><div class="tx">${esc(n.text)}</div>
      <div class="su">${showObj && o ? esc(o.name) + ' · ' : ''}${n.faellig ? `<span class="${over ? 'red' : ''}">fällig ${fmtDate(n.faellig)}</span>` : ''}${n.notiz ? ' · ' + esc(n.notiz.slice(0, 50)) : ''}</div></div></div>`;
  }).join('');
}

function viewGltList() {
  const ql = norm(listState.gq);
  const list = sortBy(DB.glt.filter(g => !ql || [g.hersteller, g.software, g.version, ...(g.programmierer || []).flatMap(p => [p.firma, p.name])].some(v => norm(v).includes(ql))), gltName);
  return head('GLT-Systeme', `${DB.glt.length} Systeme / ${DB.glt.reduce((a, g) => a + (g.programmierer || []).length, 0)} Programmierer`, `<button class="icon-btn fill" data-act="newGlt" aria-label="Neues GLT-System">${ic('plus')}</button>`) + `
    <div class="search">${ic('search')}<input id="gq" type="search" placeholder="Hersteller, Software, Programmierer…" value="${esc(listState.gq)}" autocomplete="off"></div>
    <div id="gList" style="margin-top:12px">${!DB.glt.length ? '<div class="empty">Noch keine GLT-Systeme. Tippe auf + und leg z. B. „Siemens – Desigo CC“ an. Danach kannst du es in Objekten zuordnen und nach und nach Programmierer anhängen.</div>' : !list.length ? '<div class="empty">Keine Treffer.</div>' :
      `<div class="rows">${list.map(g => `<div class="row"><div class="main" data-go="#/glt/${g.id}"><div class="ti"><span>${esc(gltName(g))}</span><span class="tag g">${objsWithGlt(g.id).length} OBJ.</span></div><div class="su">${esc([g.version, (g.programmierer || []).length + ' Programmierer'].filter(Boolean).join(' / '))}</div></div></div>`).join('')}</div>`}</div>`;
}
function viewGlt(id) {
  const g = getGlt(id);
  if (!g) return head('Nicht gefunden', '', '', backLink('#/glt', 'GLT-Systeme')) + '<div class="empty">Dieses GLT-System gibt es nicht (mehr).</div>';
  const objs = sortBy(objsWithGlt(g.id), o => o.name);
  const ownProgs = DB.objekte.flatMap(o => (o.programmierer || []).filter(pr => pr.systemId === g.id).map(pr => [o, pr]));
  const links = (g.links || '').split('\n').map(x => x.trim()).filter(Boolean);
  const left = `<div class="label">Infos</div><div class="kv">
      ${g.hersteller ? `<div class="k">Hersteller</div><div class="v">${esc(g.hersteller)}</div>` : ''}
      <div class="k">Software</div><div class="v">${esc(g.software || '')}</div>
      ${g.version ? `<div class="k">Versionen</div><div class="v">${esc(g.version)}</div>` : ''}
      ${g.hinweise ? `<div class="k">Hinweise</div><div class="v">${esc(g.hinweise)}</div>` : ''}
      ${links.length ? `<div class="k">Links</div><div class="v">${links.map(l => `<a href="${esc(/^https?:/i.test(l) ? l : 'https://' + l)}" target="_blank" rel="noopener">${esc(l)}</a>`).join('<br>')}</div>` : ''}
    </div><button class="add" data-act="editGlt" data-id="${g.id}">${ic('edit')} Infos bearbeiten</button>`;
  const right = `<div class="label">Programmierer (${(g.programmierer || []).length})</div>
    ${(g.programmierer || []).length ? `<div class="rows">${g.programmierer.map(pr => { const os = objsWithProg(pr.id); return progRow(pr, subAttrs('g', g.id, 'programmierer'), os.length ? `<div class="su gold">betreut: ${esc(os.map(o => o.name).join(', '))}</div>` : ''); }).join('')}</div>` : ''}
    ${addBtn('editSub', 'Programmierer', subAttrs('g', g.id, 'programmierer'))}
    ${ownProgs.length ? `<div class="label">Nur in einzelnen Objekten (${ownProgs.length})</div><div class="rows">${ownProgs.map(([o, pr]) => progRow(pr, subAttrs('o', o.id, 'programmierer'), `<div class="su gold">${esc(o.name)}</div>`)).join('')}</div>` : ''}
    <div class="label">Objekte mit diesem System (${objs.length})</div>
    ${objs.length ? `<div class="rows">${objs.map(o => objRow(o)).join('')}</div>` : '<div class="empty">Noch keinem Objekt zugeordnet. Das machst du im Objekt unter „GLT / Programmierer“.</div>'}`;
  return head(esc(gltName(g)), esc([g.hersteller, g.version].filter(Boolean).join(' / ')) || 'GLT-System', `<button class="icon-btn" data-act="editGlt" data-id="${g.id}" aria-label="Bearbeiten">${ic('edit')}</button>`, backLink('#/glt', 'GLT-Systeme')) +
    `<div class="grid2"><div class="colL">${left}</div><div>${right}</div></div>`;
}
function viewNacharbeit() {
  const tab = listState.nTab;
  const list = DB.nacharbeit.filter(n => tab === 'offen' ? !n.erledigt : n.erledigt);
  const sorted = tab === 'offen' ? sortBy(list, n => (n.faellig || '9999') + n.text) : [...list].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  return head('Nacharbeit', `${openNach().length} offen`, `<button class="icon-btn fill" data-act="newNach" aria-label="Neu">${ic('plus')}</button>`, backLink('#/', 'Start')) + `
    <p class="small muted" style="margin:0 0 6px">Dinge, die du selbst mit Kunden vereinbart hast oder noch erledigen musst.</p>
    <div class="chips"><button class="chip${tab === 'offen' ? ' on' : ''}" data-act="nTab" data-v="offen">Offen</button><button class="chip${tab === 'erledigt' ? ' on' : ''}" data-act="nTab" data-v="erledigt">Erledigt</button></div>
    <div style="margin-top:8px">${sorted.length ? nachRows(sorted, true) : `<div class="empty">${tab === 'offen' ? 'Nichts offen.' : 'Noch nichts erledigt.'}</div>`}</div>
    ${tab === 'erledigt' && sorted.length ? `<button class="add" data-act="clearDone">${ic('trash')} Erledigte löschen</button>` : ''}`;
}
function viewWartung() {
  const withW = DB.objekte.map(o => ({ o, s: wartungStatus(o) })).filter(x => x.s).sort((a, b) => a.s.next.localeCompare(b.s.next));
  const due = withW.filter(x => x.s.due), later = withW.filter(x => !x.s.due);
  const row = x => objRow(x.o, ` · <span class="${x.s.over ? 'red' : x.s.due ? 'gold' : ''}">${x.s.nie ? 'NOCH NIE ERFASST' : (x.s.over ? 'ÜBERFÄLLIG SEIT ' + fmtDate(x.s.next) : 'FÄLLIG ' + fmtDate(x.s.next))}</span>`);
  return head('Wartung', `Vorwarnzeit ${CFG.wartungVorwarnTage} Tage`, '', backLink('#/', 'Start')) + `
    <div class="label">Fällig (${due.length})</div>${due.length ? `<div class="rows">${due.map(row).join('')}</div>` : '<div class="empty">Aktuell nichts fällig.</div>'}
    <div class="label">Später (${later.length})</div>${later.length ? `<div class="rows">${later.map(row).join('')}</div>` : '<div class="empty">–</div>'}
    <p class="small muted" style="margin-top:16px">Objekte erscheinen hier, sobald im Objekt ein Wartungsintervall eingetragen ist.</p>`;
}

function viewVerwaltung() {
  const days = CFG.lastExport ? new Date(CFG.lastExport).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : 'noch nie';
  const canShare = !!(navigator.canShare && window.File);
  return head('Verwaltung', 'Einstellungen / Daten / Listen') + `
    <div class="grid2"><div class="colL">
    <div class="label">Sicherheit</div>
    <div class="quick">
      <div class="q"><div class="main"><div class="k">PIN-Sperre</div><div class="v">${CFG.pin ? 'Aktiv' : 'Aus'}${!cryptoOK() ? ' <span class="red small">(nur über https verfügbar)</span>' : ''}</div></div>
        <div class="acts">${cryptoOK() ? `<button class="btn gold" data-act="pinSet" style="min-height:36px;padding:6px 12px;font-size:13px">${CFG.pin ? 'Ändern' : 'Setzen'}</button>${CFG.pin ? `<button class="icon-btn" data-act="pinRemove" aria-label="PIN entfernen">${ic('trash')}</button>` : ''}` : ''}</div></div>
      <div class="q"><div class="main"><div class="k">Automatisch sperren nach</div><div class="v">${CFG.autoSperreMin ? CFG.autoSperreMin + ' Minuten' : 'aus'}</div></div><div class="acts"><button class="icon-btn" data-act="setNum" data-k="autoSperreMin" data-l="Automatisch sperren nach (Minuten, 0 = aus)">${ic('edit')}</button></div></div>
    </div>
    <div class="label">Daten & Abgleich</div>
    <div class="quick">
      <div class="q"><div class="main"><div class="k">Letzter Export</div><div class="v">${days}</div></div></div>
      <div class="q"><div class="main"><div class="k">Erinnerung zum Sichern nach</div><div class="v">${CFG.backupErinnerungTage} Tagen</div></div><div class="acts"><button class="icon-btn" data-act="setNum" data-k="backupErinnerungTage" data-l="Erinnerung zum Sichern nach (Tagen)">${ic('edit')}</button></div></div>
      <div class="q"><div class="main"><div class="k">… oder nach Änderungen</div><div class="v">${CFG.backupNachAenderungen ? CFG.backupNachAenderungen + ' Änderungen' : 'aus'} <span class="small muted">(aktuell ${CFG.aenderungen || 0} ungesichert)</span></div></div><div class="acts"><button class="icon-btn" data-act="setNum" data-k="backupNachAenderungen" data-l="Erinnerung nach Anzahl Änderungen (0 = aus)">${ic('edit')}</button></div></div>
      <div class="q"><div class="main"><div class="k">Wartung – Vorwarnzeit</div><div class="v">${CFG.wartungVorwarnTage} Tage</div></div><div class="acts"><button class="icon-btn" data-act="setNum" data-k="wartungVorwarnTage" data-l="Wartung – Vorwarnzeit (Tage)">${ic('edit')}</button></div></div>
    </div>
    <div class="btnrow">
      <button class="btn primary" style="flex:1" data-act="export">${ic('down')} Exportieren</button>
      ${canShare ? `<button class="btn gold" style="flex:1" data-act="exportShare">${ic('share')} Teilen</button>` : ''}
      <label class="btn gold" style="flex:1;cursor:pointer">${ic('up')} Importieren<input type="file" id="impFile" accept=".json,application/json" hidden></label>
    </div>
    <p class="small muted">Abgleich Handy ↔ PC: Auf einem Gerät exportieren, Datei rüberschicken (z. B. per Mail an dich), auf dem anderen importieren. Beim Import wird zusammengeführt – pro Eintrag gewinnt die neuere Version.</p>
    <div id="storInfo" class="small muted"></div>
    </div><div>
    <div class="label">Listen</div>
    <div class="quick">${LIST_KEYS.map(k => `<div class="q"><div class="main"><div class="k">${LIST_NAMES[k]} (${CFG[k].length})</div><div class="v small" style="color:#cfc8b8">${CFG[k].length ? CFG[k].map(esc).join(', ') : '<span class="muted">leer</span>'}</div></div><div class="acts"><button class="icon-btn" data-act="editList" data-k="${k}" aria-label="Bearbeiten">${ic('edit')}</button></div></div>`).join('')}</div>
    <div class="label">PLZ → Bezirk</div>
    <div class="quick">
      <div class="q"><div class="main"><div class="k">Eingebaut</div><div class="v">${Object.keys(PLZ_BERLIN).length} Berliner PLZ</div></div></div>
      <div class="q"><div class="main"><div class="k">Eigene / gelernte Zuordnungen (${Object.keys(CFG.plz || {}).length})</div><div class="v small" style="color:#cfc8b8">${Object.keys(CFG.plz || {}).length ? Object.entries(CFG.plz).sort().slice(0, 6).map(([p, x]) => esc(p + ' ' + x.b)).join(', ') + (Object.keys(CFG.plz).length > 6 ? ' …' : '') : '<span class="muted">noch keine – werden beim Speichern von Objekten automatisch gemerkt</span>'}</div></div><div class="acts"><button class="icon-btn" data-act="editPlz" aria-label="Bearbeiten">${ic('edit')}</button></div></div>
    </div>
    <div class="label">Sonstiges</div>
    <div class="btnrow">
      <button class="btn gold" data-act="demo">Beispieldaten laden</button>
      ${DB.objekte.some(o => o.demo) || DB.glt.some(k => k.demo) ? `<button class="btn" data-act="demoDel">Beispieldaten entfernen</button>` : ''}
      <button class="btn danger" data-act="wipe">${ic('trash')} Alle Daten löschen</button>
    </div>
    <div class="vers">MSR-Objektbuch v${APP_VERSION}</div>
    </div></div>`;
}
async function storageInfo() {
  const el = $('#storInfo'); if (!el || !navigator.storage) return;
  try {
    const p = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    const e = navigator.storage.estimate ? await navigator.storage.estimate() : null;
    el.innerHTML = `Speicher: ${e ? (e.usage / 1048576).toFixed(1) + ' MB belegt' : '–'} · ${p ? '<span class="gold">dauerhaft gesichert</span>' : 'nicht dauerhaft (Browser könnte bei Platzmangel löschen – App installieren hilft)'}`;
  } catch { }
}

/* ---------- Export / Import ---------- */
async function exportData(share) {
  const fotos = await idb.all('fotos');
  const listen = {}; for (const k of LIST_KEYS) listen[k] = CFG[k];
  const payload = { app: 'MSR-Objektbuch', format: 1, version: APP_VERSION, exportiert: new Date().toISOString(), data: DB, listen, pin: CFG.pin, fotos };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const name = `MSR-Objektbuch_${todayISO()}.json`;
  if (share && navigator.canShare) {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); }
      catch (e) { if (e.name === 'AbortError') return; toast('Teilen nicht möglich – Datei wird heruntergeladen'); dl(blob, name); }
    } else dl(blob, name);
  } else dl(blob, name);
  CFG.lastExport = now(); CFG.aenderungen = 0; await save(); render();
  toast('Export erstellt');
}
function dl(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function mergeColl(local, incoming) {
  const map = new Map(local.map(x => [x.id, x])); let neu = 0, akt = 0;
  for (const x of incoming || []) {
    const l = map.get(x.id);
    if (!l) { map.set(x.id, x); neu++; }
    else if ((x.updated || 0) > (l.updated || 0)) { map.set(x.id, x); akt++; }
  }
  return { list: [...map.values()], neu, akt };
}
async function importData(file) {
  let p;
  try { p = JSON.parse(await file.text()); } catch { toast('Datei ist kein gültiger Export'); return; }
  if (!p || p.app !== 'MSR-Objektbuch' || !p.data) { toast('Das ist keine MSR-Objektbuch-Datei'); return; }
  const inc = Object.assign({ objekte: [], glt: [], kunden: [], nacharbeit: [], inbox: [], tombstones: [] }, p.data);
  migrateKunden(inc, false);
  const incHasPw = allLogins(inc).some(([, l]) => l.pwEnc);
  let adoptPin = false;
  if (incHasPw && p.pin) {
    if (!CFG.pin) {
      if (!confirm('Die Datei enthält verschlüsselte Passwörter. Dieses Gerät übernimmt die PIN des anderen Geräts. Fortfahren?')) return;
      adoptPin = true;
    } else if (CFG.pin.salt !== p.pin.salt) {
      const pin = await askPin('PIN der Exportdatei', 'Die Datei wurde mit einer anderen PIN erstellt. Gib die PIN des anderen Geräts ein, damit die Passwörter übernommen werden können.');
      if (!pin) return;
      const k = await checkPin(pin, p.pin);
      if (!k) { toast('Falsche PIN – Import abgebrochen'); return; }
      for (const [, l] of allLogins(inc)) if (l.pwEnc) l.pwEnc = await encStr(KEY, await decStr(k, l.pwEnc));
    }
  } else if (incHasPw && !p.pin) {
    for (const [, l] of allLogins(inc)) l.pwEnc = '';
  }
  // Grabsteine (gelöschte Einträge) zusammenführen
  const tmap = new Map(DB.tombstones.map(t => [t.id, t]));
  for (const t of inc.tombstones || []) { const l = tmap.get(t.id); if (!l || t.updated > l.updated) tmap.set(t.id, t); }
  let neu = 0, akt = 0;
  for (const key of ['objekte', 'glt', 'nacharbeit', 'inbox']) {
    const r = mergeColl(DB[key], inc[key]); neu += r.neu; akt += r.akt;
    DB[key] = r.list.filter(x => { const t = tmap.get(x.id); return !t || (x.updated || 0) > t.updated; });
  }
  DB.tombstones = [...tmap.values()];
  if (p.listen) for (const k of LIST_KEYS) if (Array.isArray(p.listen[k])) for (const v of p.listen[k]) if (!CFG[k].includes(v)) CFG[k].push(v);
  const have = new Set((await idb.all('fotos')).map(f => f.id));
  for (const f of p.fotos || []) if (f && f.id && !have.has(f.id)) await idb.put('fotos', f.id, f);
  if (adoptPin) { CFG.pin = p.pin; KEY = null; }
  await save();
  toast(`Import fertig: ${neu} neu, ${akt} aktualisiert`, 3500);
  if (adoptPin) lock(); else render();
}

/* ---------- Umstellung 1.0 → 1.1: Kunden werden zu „Betreiber“ ---------- */
function migrateKunden(db, bump) {
  if (!db.kunden || !db.kunden.length) { for (const o of db.objekte) delete o.kundeId; return false; }
  const ts = now();
  for (const k of db.kunden) {
    const objs = db.objekte.filter(o => o.kundeId === k.id);
    const adr = [k.strasse, [k.plz, k.stadt].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const extra = [k.telefon && 'Tel. ' + k.telefon, k.email, adr, k.info].filter(Boolean).join(' · ');
    for (const o of objs) {
      if (!o.betreiber) o.betreiber = k.name;
      o.kontakte = o.kontakte || [];
      for (const c of k.kontakte || []) o.kontakte.push({ ...c, id: uid(), rolle: [c.rolle, k.name].filter(Boolean).join(' · ') });
      if (extra) o.info = [o.info, 'Betreiber ' + k.name + ': ' + extra].filter(Boolean).join('\n');
      delete o.kundeId;
      if (bump) touch(o);
    }
    if (!objs.length) db.inbox.push({ id: uid(), demo: k.demo, datum: todayISO(), fotos: [], updated: bump ? ts : (k.updated || ts),
      text: 'Ehemaliger Kunde: ' + k.name + (extra ? '\n' + extra : '') + (k.kontakte || []).map(c => '\n• ' + [c.name, c.rolle, c.telefon, c.mobil, c.email].filter(Boolean).join(', ')).join('') });
    db.tombstones = db.tombstones || []; db.tombstones.push({ id: k.id, updated: ts });
  }
  db.kunden = [];
  for (const o of db.objekte) delete o.kundeId;
  return true;
}

/* ---------- Beispieldaten ---------- */
async function loadDemo() {
  const pr1 = { id: uid(), firma: 'Siemens Smart Infrastructure', name: 'Hr. Lange', telefon: '030 3860', mobil: '0172 4445556', email: 'lange@example.com', zustaendig: 'Programmierung Region Mitte/Nord' };
  const g1 = { id: uid(), demo: 1, hersteller: 'Siemens', software: 'Desigo CC', version: 'V5.1 / V6', hinweise: 'Web-Client über https://<IP>/, Standardport 443.\nAS = PXC-Automationsstationen.', links: '', programmierer: [pr1], updated: now() };
  const g2 = { id: uid(), demo: 1, hersteller: 'Sauter', software: 'novaPro Open', version: '', hinweise: '', links: '', programmierer: [{ id: uid(), firma: 'Sauter-Cumulus', name: 'Fr. Brandt', telefon: '030 1112223', zustaendig: 'Service-Hotline' }], updated: now() };
  const pw = KEY ? await encStr(KEY, 'Demo#2026') : '';
  const o1 = { id: uid(), demo: 1, name: 'Bürohaus Friedrichstr. 120', betreiber: 'Muster Immobilien GmbH', strasse: 'Friedrichstraße 120', plz: '10117', stadt: 'Berlin', bezirk: 'Mitte', art: 'Büro',
    zugang: 'Anmeldung beim Pförtner, Schlüssel Nr. 14\nTechnikzentrale im DG, Aufzug bis 6. OG', parken: 'TG Ebene −2, Stellplatz 31', wartungIntervall: '6', letzteWartung: addMonths(todayISO(), -6),
    tags: ['Schlüssel nötig', 'Anmeldung Pförtner'], info: '', zusatz: {},
    gltSysteme: [{ id: uid(), systemId: g1.id, progIds: [pr1.id], notiz: 'Server im Serverraum EG' }], programmierer: [],
    anlagen: [{ id: uid(), bezeichnung: 'RLT-01 Büro EG–3.OG', typ: 'Lüftung (RLT)', fabrikat: 'Siemens', regler: 'PXC5.E003', standort: 'Technikzentrale DG, Schaltschrank SK-1', star: true },
      { id: uid(), bezeichnung: 'HZG Fernwärmestation', typ: 'Fernwärme', fabrikat: 'Siemens', regler: 'RVD145', standort: 'Keller, Raum K12' }],
    netz: [{ id: uid(), bezeichnung: 'GLT Desigo CC', ip: '192.168.10.20', notiz: 'Netz 192.168.10.0/24, GW .1', star: true }, { id: uid(), bezeichnung: 'AS-01 PXC5', ip: '192.168.10.31' }],
    logins: [{ id: uid(), bezeichnung: 'GLT Desigo CC', url: '192.168.10.20', benutzer: 'service', pwEnc: pw, star: true }],
    kontakte: [{ id: uid(), name: 'Hr. Becker', rolle: 'Haustechnik', mobil: '0171 2345678', star: true }, { id: uid(), name: 'Fr. Krüger', rolle: 'Objektverwaltung', telefon: '030 1234561', email: 'krueger@example.com' }],
    stoerungen: [{ id: uid(), datum: addMonths(todayISO(), -1), anlage: 'RLT-01 Büro EG–3.OG', problem: 'RLT-01 Störung Frostschutz, Anlage aus', ursache: 'Frostschutzthermostat ausgelöst, Ventil Heizregister klemmte', loesung: 'Ventil gängig gemacht, Thermostat quittiert. Antrieb beobachten!', fotos: [] }],
    notizen: [{ id: uid(), datum: todayISO(), text: 'Schaltschrankschlüssel liegt beim Pförtner im Kasten links.', fotos: [] }],
    wartungCheck: [{ id: uid(), text: 'Filter RLT-01 prüfen / tauschen', anlage: 'RLT-01 Büro EG–3.OG' }, { id: uid(), text: 'Frostschutz testen' }, { id: uid(), text: 'Fühler plausibilisieren (AUL, ZUL, ABL)' }],
    updated: now() };
  const o2 = { id: uid(), demo: 1, name: 'Klinikum Nord, Haus C', betreiber: 'Klinikverbund Nord', strasse: 'Am Park 3', plz: '13403', stadt: 'Berlin', bezirk: 'Reinickendorf', art: 'Klinik / Pflege',
    zugang: 'Über Zentrale Technik (Haus A, UG) Schlüssel holen', parken: 'Wirtschaftshof', wartungIntervall: '12', letzteWartung: addMonths(todayISO(), -11), tags: [], zusatz: {},
    gltSysteme: [{ id: uid(), systemId: g2.id, progIds: [], notiz: '' }],
    programmierer: [{ id: uid(), systemId: g2.id, firma: 'MSR Technik Nord GmbH', name: 'Hr. Kaya', mobil: '0157 8889990', zustaendig: 'hat Haus C programmiert' }],
    anlagen: [{ id: uid(), bezeichnung: 'HZG Haus C', typ: 'Heizung', fabrikat: 'Sauter', regler: 'EY-modulo 5', standort: 'UG Technik' }],
    netz: [{ id: uid(), bezeichnung: 'Sauter novaPro', ip: '10.20.5.15', star: true }], logins: [],
    kontakte: [{ id: uid(), name: 'Hr. Yilmaz', rolle: 'Leitung Technik', telefon: '030 9988771', mobil: '0160 1112223', star: true }],
    stoerungen: [], notizen: [], wartungCheck: [], updated: now() };
  const o3 = { id: uid(), demo: 1, name: 'Wohnanlage Lindenhof', betreiber: 'HV Schulz', strasse: 'Lindenweg 4', plz: '13585', stadt: 'Berlin', bezirk: 'Spandau', art: 'Wohnanlage',
    zugang: 'Heizungskeller, Zugang über Hof', tags: [], zusatz: {}, gltSysteme: [], programmierer: [], anlagen: [{ id: uid(), bezeichnung: 'Wärmepumpe', typ: 'Wärmepumpe', fabrikat: 'Viessmann' }], netz: [], logins: [], kontakte: [], stoerungen: [], notizen: [], wartungCheck: [], updated: now() };
  DB.glt.push(g1, g2); DB.objekte.push(o1, o2, o3);
  DB.nacharbeit.push({ id: uid(), demo: 1, text: 'Stellantrieb Heizregister RLT-01 tauschen – Angebot an Fr. Krüger', objektId: o1.id, faellig: todayISO(), erledigt: false, updated: now() });
  DB.inbox.push({ id: uid(), demo: 1, datum: todayISO(), text: 'Neuer Ansprechpartner Lindenhof: Hr. Weber, 0151 2223334', fotos: [], updated: now() });
  CFG.recent = [o1.id, o2.id];
  await save(); toast('Beispieldaten geladen' + (KEY ? ' (Demo-Passwort: Demo#2026)' : ''), 3500); location.hash = '#/';
}
async function removeDemo() {
  for (const k of ['objekte', 'glt', 'nacharbeit', 'inbox']) {
    for (const x of DB[k].filter(x => x.demo)) tomb(x.id);
    DB[k] = DB[k].filter(x => !x.demo);
  }
  CFG.recent = CFG.recent.filter(id => getObj(id));
  await save(); toast('Beispieldaten entfernt'); render();
}

/* ---------- Aktionen (Klicks) ---------- */
const ACT = {
  closeModal: () => closeModal(),
  lock: () => lock(),
  newObj: () => editObjekt(null),
  newGlt: () => editGlt(null),
  editGlt: el => editGlt(el.dataset.id),
  newZuord: el => editZuord(el.dataset.o),
  editZuord: el => editZuord(el.dataset.o, el.dataset.id),
  editPlz: () => openForm({
    title: 'PLZ-Zuordnung', fields: [{ k: 'v', l: 'Eine pro Zeile: PLZ | Bezirk/Ort | Stadt', t: 'textarea', hint: 'Eigene Einträge haben Vorrang vor der eingebauten Berlin-Tabelle. Beispiel: 14467 | Potsdam | Potsdam' }],
    values: { v: Object.entries(CFG.plz || {}).sort().map(([p, x]) => `${p} | ${x.b} | ${x.s || ''}`).join('\n') },
    afterRender: frm => { frm.querySelector('textarea').style.minHeight = '260px'; frm.querySelector('textarea').style.fontFamily = 'var(--mono)'; },
    onSave: v => {
      const n = {}; let bad = 0;
      for (const line of v.v.split('\n')) {
        const t = line.split('|').map(x => x.trim()); if (!t[0]) continue;
        if (!/^\d{5}$/.test(t[0]) || !t[1]) { bad++; continue; }
        n[t[0]] = { b: t[1], s: t[2] || '' }; if (!CFG.bezirke.includes(t[1])) CFG.bezirke.push(t[1]);
      }
      CFG.plz = n; save(); render(); if (bad) toast(bad + ' Zeile(n) ignoriert – Format: 12345 | Bezirk | Stadt', 3500);
    },
  }),
  editObj: (el, e) => { e.preventDefault(); editObjekt(el.dataset.id); },
  editSub: el => editSub(el.dataset.kind, el.dataset.pid, el.dataset.key, el.dataset.id),
  newNach: el => editNach(null, el.dataset.o || ''),
  editNach: el => editNach(el.dataset.id),
  schnell: () => schnellNotiz(),
  inbox: el => schnellNotiz(el.dataset.id),
  addInfo: el => {
    const o = el.dataset.id;
    showModal(`<div class="sheet"><div class="sheet-head"><span class="serif">Was hinzufügen?</span><button class="icon-btn" data-act="closeModal">${ic('x')}</button></div><div class="sheet-body"><div class="rows" style="border-top:0">
      ${[['kontakte', 'users', 'Ansprechpartner'], ['netz', 'network', 'IP-Adresse'], ['logins', 'key', 'Login / Passwort'], ['anlagen', 'cpu', 'Anlage'], ['stoerungen', 'alert', 'Störung dokumentieren'], ['notizen', 'notes', 'Notiz / Foto']]
        .map(([k, i, l]) => `<div class="row"><div class="main" data-act="pickAdd" data-o="${o}" data-k="${k}"><div class="ti"><span>${ic(i, 'gold')} &nbsp;${l}</span></div></div></div>`).join('')}
      <div class="row"><div class="main" data-act="pickNach" data-o="${o}"><div class="ti"><span>${ic('bolt', 'gold')} &nbsp;Nacharbeit</span></div></div></div>
    </div></div></div>`);
  },
  pickAdd: el => { closeModal(); editSub('o', el.dataset.o, el.dataset.k); },
  pickNach: el => { closeModal(); editNach(null, el.dataset.o); },
  toggleSec: el => { const k = el.dataset.k; OPEN.has(k) ? OPEN.delete(k) : OPEN.add(k); render(); },
  copy: el => { if (el.dataset.v) copyText(el.dataset.v); },
  copyPw: async el => {
    const o = getObj(el.dataset.o); const l = o && (o.logins || []).find(x => x.id === el.dataset.id);
    if (!l || !l.pwEnc || !KEY) return;
    try { copyText(await decStr(KEY, l.pwEnc), 'Passwort kopiert'); } catch { toast('Entschlüsseln fehlgeschlagen'); }
  },
  revealPw: async el => {
    const o = getObj(el.dataset.o); const l = o && (o.logins || []).find(x => x.id === el.dataset.id);
    if (!l || !l.pwEnc || !KEY) return;
    let pw; try { pw = await decStr(KEY, l.pwEnc); } catch { toast('Entschlüsseln fehlgeschlagen'); return; }
    for (const s of [$('#pw-' + l.id), $('#pw2-' + l.id)]) if (s) { s.textContent = pw; s.classList.add('gold'); }
    setTimeout(() => { for (const s of [$('#pw-' + l.id), $('#pw2-' + l.id)]) if (s) { s.textContent = '••••••••'; s.classList.remove('gold'); } }, 20000);
  },
  togglePw: el => { const i = document.getElementById(el.dataset.for); if (i) i.type = i.type === 'password' ? 'text' : 'password'; },
  rmFoto: el => el.closest('.f').classList.toggle('rm'),
  viewFoto: (el, e) => {
    e.stopPropagation(); if (!el.src) return;
    const v = document.createElement('div'); v.className = 'viewer';
    v.innerHTML = `<img alt="Foto"><button class="icon-btn fill" aria-label="Schließen">${ic('x')}</button>`;
    v.querySelector('img').src = el.src; v.onclick = () => v.remove(); document.body.appendChild(v);
  },
  checkN: async el => { const n = DB.nacharbeit.find(x => x.id === el.dataset.id); if (!n) return; n.erledigt = el.checked; touch(n); await save(); setTimeout(render, 250); },
  checkW: async el => { const o = getObj(el.dataset.o); const c = o && o.wartungCheck.find(x => x.id === el.dataset.id); if (!c) return; c.done = el.checked; touch(o); await save(); render(); },
  wartungDone: async el => {
    const o = getObj(el.dataset.id); if (!o) return;
    const offen = (o.wartungCheck || []).filter(c => !c.done).length;
    if (!confirm(`Wartung für heute (${fmtDate(todayISO())}) als erledigt eintragen?${offen ? `\n${offen} Prüfpunkt(e) sind nicht abgehakt.` : ''}\nDie Checkliste wird danach zurückgesetzt.`)) return;
    o.letzteWartung = todayISO(); (o.wartungCheck || []).forEach(c => { c.done = false; });
    o.notizen = o.notizen || []; o.notizen.push({ id: uid(), datum: todayISO(), text: 'Wartung durchgeführt.' + (offen ? ` (${offen} Prüfpunkt(e) nicht abgehakt)` : ''), fotos: [] });
    touch(o); await save(); toast('Wartung eingetragen'); render();
  },
  clearDone: async () => { if (!confirm('Alle erledigten Nacharbeiten löschen?')) return; for (const n of DB.nacharbeit.filter(n => n.erledigt)) tomb(n.id); DB.nacharbeit = DB.nacharbeit.filter(n => !n.erledigt); await save(); render(); },
  fBezirk: el => { listState.bezirk = el.dataset.v; render(); },
  nTab: el => { listState.nTab = el.dataset.v; render(); },
  export: () => exportData(false),
  exportShare: () => exportData(true),
  pinSet: () => {
    const fields = [];
    if (CFG.pin) fields.push({ k: 'alt', l: 'Aktuelle PIN', t: 'password', im: 'numeric' });
    fields.push({ k: 'neu', l: 'Neue PIN (mind. 4 Zeichen)', t: 'password', im: 'numeric', req: 1 }, { k: 'neu2', l: 'Neue PIN wiederholen', t: 'password', im: 'numeric', req: 1 });
    openForm({
      title: CFG.pin ? 'PIN ändern' : 'PIN setzen', fields,
      onSave: async v => {
        const err = m => { $('#frmErr').textContent = m; $('#frm button[type=submit]').disabled = false; return false; };
        if (CFG.pin && !(await checkPin(v.alt, CFG.pin))) return err('Aktuelle PIN ist falsch.');
        if (v.neu.length < 4) return err('Mindestens 4 Zeichen.');
        if (v.neu !== v.neu2) return err('PINs stimmen nicht überein.');
        await setPin(v.neu); toast('PIN gespeichert'); render();
      },
    });
  },
  pinRemove: async () => {
    const n = allLogins().filter(([, l]) => l.pwEnc).length;
    if (!confirm(`PIN-Sperre entfernen?${n ? `\n\nACHTUNG: ${n} gespeicherte Passwörter werden dabei gelöscht, da sie ohne PIN nicht sicher gespeichert werden können.` : ''}`)) return;
    const pin = await askPin('Aktuelle PIN'); if (!pin) return;
    if (!(await checkPin(pin, CFG.pin))) { toast('Falsche PIN'); return; }
    for (const [o, l] of allLogins()) if (l.pwEnc) { l.pwEnc = ''; touch(o); }
    CFG.pin = null; KEY = null; await save(); toast('PIN entfernt'); render();
  },
  setNum: el => {
    const k = el.dataset.k;
    openForm({ title: el.dataset.l, fields: [{ k: 'v', l: el.dataset.l, t: 'number', req: 1 }], values: { v: String(CFG[k]) },
      onSave: v => { const n = Math.max(0, parseInt(v.v, 10) || 0); CFG[k] = n; save(); render(); } });
  },
  editList: el => {
    const k = el.dataset.k;
    openForm({ title: LIST_NAMES[k], fields: [{ k: 'v', l: 'Ein Eintrag pro Zeile', t: 'textarea' }], values: { v: CFG[k].join('\n') },
      onSave: v => { CFG[k] = [...new Set(v.v.split('\n').map(x => x.trim()).filter(Boolean))]; save(); render(); } });
    setTimeout(() => { const t = $('#frm textarea'); if (t) t.style.minHeight = '260px'; }, 0);
  },
  demo: () => loadDemo(),
  demoDel: () => { if (confirm('Alle Beispieldaten entfernen?')) removeDemo(); },
  wipe: async () => {
    const t = prompt('Wirklich ALLE Daten auf diesem Gerät löschen? Zum Bestätigen LÖSCHEN eingeben:');
    if (t !== 'LÖSCHEN' && t !== 'LOESCHEN') return;
    DB = emptyDB(); CFG = defaultCfg(); KEY = null; await idb.clear('fotos'); FOTO_CACHE.clear(); await save();
    toast('Alle Daten gelöscht'); location.hash = '#/';
    render();
  },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) {
    if (el.tagName === 'INPUT' && el.type === 'checkbox') { ACT[el.dataset.act](el, e); return; }
    ACT[el.dataset.act](el, e); return;
  }
  const g = e.target.closest('[data-go]');
  if (g && !e.target.closest('a,button')) location.hash = g.dataset.go;
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { listState.startQ = t.value; refreshTiles(); }
  else if (t.id === 'oq') { listState.q = t.value; $('#oList').innerHTML = objList(); }
  else if (t.id === 'gq') { listState.gq = t.value; const pos = t.selectionStart; render(); const n = $('#gq'); n.focus(); try { n.setSelectionRange(pos, pos); } catch { } }
});
function refreshTiles() {
  const nW = DB.objekte.filter(o => { const s = wartungStatus(o); return s && s.due; }).length;
  const nWover = DB.objekte.filter(o => { const s = wartungStatus(o); return s && s.over; }).length;
  $('#startDyn').innerHTML = startDyn(openNach().length, nW, nWover); hydrateFotos($('#startDyn'));
}
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'fBetr') { listState.betr = t.value; render(); }
  else if (t.id === 'fGlt') { listState.glt = t.value; render(); }
  else if (t.id === 'fArt') { listState.art = t.value; render(); }
  else if (t.id === 'fSort') { listState.sort = t.value; render(); }
  else if (t.id === 'impFile' && t.files[0]) { importData(t.files[0]); t.value = ''; }
});

/* ---------- Router ---------- */
function nav() {
  const h = location.hash || '#/';
  const on = p => (p === '#/' ? (h === '#/' || h === '#' || h.startsWith('#/nacharbeit') || h.startsWith('#/wartung')) : h.startsWith(p) || (p === '#/objekte' && h.startsWith('#/objekt/')) || (p === '#/glt' && h.startsWith('#/glt'))) ? ' class="on"' : '';
  $('#nav').innerHTML = `<div class="brand">Objektbuch</div>
    <a href="#/"${on('#/')}>${ic('home')}<span>Start</span></a>
    <a href="#/objekte"${on('#/objekte')}>${ic('building')}<span>Objekte</span></a>
    <a href="#/glt"${on('#/glt')}>${ic('cpu')}<span>GLT</span></a>
    <a href="#/verwaltung"${on('#/verwaltung')}>${ic('settings')}<span>Verwaltung</span></a>`;
}
let lastRoute = '';
function render() {
  if (isLocked()) { if ($('#lock').hidden) lock(); return; }
  nav();
  const h = (location.hash || '#/').slice(1);
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(qs || '');
  const routeKey = parts.slice(0, 2).join('/');
  if (routeKey !== lastRoute) {
    if (parts[0] === 'objekt' && !matchMedia('(min-width:900px)').matches) OPEN = new Set();
    if (parts[0] === 'objekt' && matchMedia('(min-width:900px)').matches) OPEN = new Set(['anlagen', 'netz', 'logins', 'kontakte', 'nacharbeit']);
  }
  const changed = routeKey !== lastRoute; lastRoute = routeKey;
  let html;
  switch (parts[0]) {
    case 'objekte': html = viewObjekte(); break;
    case 'objekt': html = viewObjekt(parts[1], params.get('s')); break;
    case 'glt': html = parts[1] ? viewGlt(parts[1]) : viewGltList(); break;
    case 'kunden': case 'kunde': location.replace('#/objekte'); return;
    case 'nacharbeit': html = viewNacharbeit(); break;
    case 'wartung': html = viewWartung(); break;
    case 'verwaltung': html = viewVerwaltung(); break;
    default: html = viewStart();
  }
  $('#main').innerHTML = html;
  hydrateFotos($('#main'));
  if (parts[0] === 'verwaltung') storageInfo();
  if (changed) {
    window.scrollTo(0, 0);
    const s = params.get('s'); if (s) { const el = $('#sec-' + s); if (el) el.scrollIntoView({ block: 'start' }); }
  }
}
window.addEventListener('hashchange', render);

/* ---------- Start ---------- */
(async function init() {
  try { await idb.open(); }
  catch { document.body.innerHTML = '<p style="padding:20px">Speicher nicht verfügbar. Bitte nicht im privaten Modus öffnen.</p>'; return; }
  const d = await idb.get('kv', 'db'); const c = await idb.get('kv', 'cfg');
  if (d) DB = Object.assign(emptyDB(), d);
  if (c) { CFG = Object.assign(defaultCfg(), c); for (const k of LIST_KEYS) if (!Array.isArray(CFG[k])) CFG[k] = STANDARD[k]; }
  if (!CFG.plz) CFG.plz = {};
  if (migrateKunden(DB, true)) { await save(); setTimeout(() => toast('Update 1.1: Kunden wurden als „Betreiber“ in die Objekte übernommen', 4500), 600); }
  if (navigator.storage && navigator.storage.persist) { try { await navigator.storage.persist(); } catch { } }
  if (CFG.pin) lock(); else render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
})();
