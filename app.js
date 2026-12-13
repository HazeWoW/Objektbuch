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
};
const APP_VERSION = '1.0.0';
/* ===== Ende HIER ANPASSEN ===== */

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
let listState = { q: '', bezirk: '', kunde: '', art: '', sort: 'name', ktyp: '', kq: '', nTab: 'offen' };

function emptyDB() { return { objekte: [], kunden: [], nacharbeit: [], inbox: [], tombstones: [] }; }
function defaultCfg() {
  const c = JSON.parse(JSON.stringify(STANDARD));
  c.pin = null; c.lastExport = null; c.recent = [];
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
function touch(o) { o.updated = now(); return o; }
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
function parentOf(kind, id) { return kind === 'k' ? getKunde(id) : getObj(id); }
function tomb(id) { DB.tombstones.push({ id, updated: now() }); }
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
  wartungCheck: {
    titel: 'Wartungs-Checkliste', einzel: 'Prüfpunkt', icon: 'check',
    fields: o => [
      { k: 'text', l: 'Prüfpunkt', t: 'text', req: 1, ph: 'Filter RLT-01 prüfen / tauschen' },
      { k: 'anlage', l: 'Anlage (optional)', t: 'combo', opts: (o.anlagen || []).map(a => a.bezeichnung) }],
  },
};
function objektFields() {
  const kOpts = sortBy(DB.kunden, k => k.name).map(k => ({ v: k.id, l: k.name }));
  return [
    { k: 'name', l: 'Objektname', t: 'text', req: 1, ph: 'Bürohaus Friedrichstr. 120' },
    { k: 'kundeId', l: 'Kunde', t: 'select', opts: kOpts, leer: '– kein Kunde –' },
    { k: 'strasse', l: 'Straße + Nr.', t: 'text' },
    { k: 'plz', l: 'PLZ', t: 'text', im: 'numeric' },
    { k: 'stadt', l: 'Stadt', t: 'combo', opts: CFG.staedte },
    { k: 'bezirk', l: 'Bezirk', t: 'select', opts: CFG.bezirke },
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
function kundeFields() {
  return [
    { k: 'typ', l: 'Art', t: 'select', opts: ['Firma', 'Privat'], noEmpty: 1 },
    { k: 'name', l: 'Name / Firma', t: 'text', req: 1 },
    { k: 'strasse', l: 'Straße + Nr.', t: 'text' },
    { k: 'plz', l: 'PLZ', t: 'text', im: 'numeric' },
    { k: 'stadt', l: 'Stadt', t: 'combo', opts: CFG.staedte },
    { k: 'telefon', l: 'Telefon (Zentrale)', t: 'tel' },
    { k: 'email', l: 'E-Mail', t: 'email' },
    { k: 'tags', l: 'Tags', t: 'tags' },
    { k: 'info', l: 'Infos', t: 'textarea', ph: 'Rechnungsweg, Besonderheiten …' },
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
function openForm({ title, fields, values = {}, onSave, onDelete, saveLabel = 'Speichern' }) {
  showModal(`<form class="sheet" id="frm" novalidate>
    <div class="sheet-head"><span class="serif">${esc(title)}</span><button type="button" class="icon-btn" data-act="closeModal" aria-label="Schließen">${ic('x')}</button></div>
    <div class="sheet-body">${fields.map(f => fieldHtml(f, values[f.k])).join('')}<div class="err" id="frmErr"></div></div>
    <div class="sheet-foot">${onDelete ? `<button type="button" class="btn danger" id="frmDel">${ic('trash')} Löschen</button>` : ''}<button type="submit" class="btn primary">${esc(saveLabel)}</button></div>
  </form>`);
  const frm = $('#frm');
  hydrateFotos(frm);
  const first = frm.querySelector('input:not([type=checkbox]):not([type=file]):not([disabled]),textarea,select');
  if (first && matchMedia('(min-width:900px)').matches) first.focus();
  frm.onsubmit = async e => {
    e.preventDefault();
    const vals = {};
    for (const f of fields) {
      const els = frm.querySelectorAll(`[name="${CSS.escape(f.k)}"]`);
      if (f.t === 'check') vals[f.k] = !!(els[0] && els[0].checked);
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
  const values = o ? { ...o } : { stadt: CFG.staedte[0] || '', ...preset };
  if (o && o.zusatz) for (const [k, v] of Object.entries(o.zusatz)) values['z:' + k] = v;
  openForm({
    title: o ? 'Objekt bearbeiten' : 'Neues Objekt', fields: objektFields(), values,
    onSave: v => {
      const t = o || { id: uid(), anlagen: [], netz: [], logins: [], kontakte: [], stoerungen: [], notizen: [], wartungCheck: [], erstellt: now() };
      t.zusatz = t.zusatz || {};
      for (const [k, val] of Object.entries(v)) { if (k.startsWith('z:')) t.zusatz[k.slice(2)] = val; else t[k] = val; }
      touch(t); if (!o) { DB.objekte.push(t); }
      save(); if (!o) location.hash = '#/objekt/' + t.id; else render();
    },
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
function editKunde(id) {
  const k = id ? getKunde(id) : null;
  openForm({
    title: k ? 'Kunde bearbeiten' : 'Neuer Kunde', fields: kundeFields(), values: k ? { ...k } : { typ: 'Firma', stadt: CFG.staedte[0] || '' },
    onSave: v => {
      const t = k || { id: uid(), kontakte: [], erstellt: now() };
      Object.assign(t, v); touch(t); if (!k) DB.kunden.push(t);
      save(); if (!k) location.hash = '#/kunde/' + t.id; else render();
    },
    onDelete: k && (async () => {
      const n = DB.objekte.filter(o => o.kundeId === k.id).length;
      if (n && !confirm(`${n} Objekt(e) sind diesem Kunden zugeordnet. Die Objekte bleiben erhalten, verlieren aber die Zuordnung. Fortfahren?`)) return;
      for (const o of DB.objekte.filter(o => o.kundeId === k.id)) { o.kundeId = ''; touch(o); }
      DB.kunden = DB.kunden.filter(x => x !== k); tomb(k.id); await save(); location.hash = '#/kunden';
    }),
  });
}
async function editSub(kind, pid, key, itemId) {
  const p = parentOf(kind, pid); if (!p) return;
  const def = SUB[key]; p[key] = p[key] || [];
  const item = itemId ? p[key].find(x => x.id === itemId) : null;
  const values = item ? { ...item } : {};
  if (key === 'logins' && item && item.pwEnc && KEY) { try { values.passwort = await decStr(KEY, item.pwEnc); } catch { values.passwort = ''; } }
  openForm({
    title: (item ? '' : 'Neu: ') + def.einzel, fields: def.fields(p), values,
    onSave: async v => {
      const t = item || { id: uid() };
      if ('fotos' in v) { await applyFotos(t, 'fotos', v.fotos); delete v.fotos; }
      if (key === 'logins' && 'passwort' in v) { t.pwEnc = v.passwort && KEY ? await encStr(KEY, v.passwort) : ''; delete v.passwort; }
      Object.assign(t, v);
      if (!item) p[key].push(t);
      touch(p); await save(); OPEN.add(key); render();
    },
    onDelete: item && (async () => {
      await deleteFotos(item.fotos);
      p[key] = p[key].filter(x => x !== item); touch(p); await save(); render();
    }),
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
  const sub = [kundeName(o.kundeId), o.bezirk || o.stadt, (o.anlagen || []).slice(0, 2).map(a => a.bezeichnung).join(', ')].filter(Boolean).join(' / ');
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
  const meta = `${wd} ${fmtShort(todayISO())} / ${DB.objekte.length} Objekte / ${DB.kunden.length} Kunden`;
  return head('Objektbuch', meta) + backupBanner() + `
    <div class="search">${ic('search')}<input id="q" type="search" placeholder="Objekt, Kunde, IP, Telefon…" autocomplete="off" value="${esc(listState.startQ || '')}"></div>
    <div id="startDyn">${startDyn(nOpen, nW, nWover)}</div>`;
}
function startDyn(nOpen, nW, nWover) {
  const q = (listState.startQ || '').trim();
  if (q.length >= 2) return searchResults(q);
  const recent = CFG.recent.map(getObj).filter(Boolean);
  return `<div class="tiles">
      <a class="tile${nOpen ? ' alarm' : ''}" href="#/nacharbeit"><div class="t">NACHARBEIT</div><div class="n">${String(nOpen).padStart(2, '0')}</div></a>
      <a class="tile" href="#/objekte"><div class="t">OBJEKTE</div><div class="n">${String(DB.objekte.length).padStart(2, '0')}</div></a>
      <a class="tile" href="#/kunden"><div class="t">KUNDEN</div><div class="n">${String(DB.kunden.length).padStart(2, '0')}</div></a>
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
  const hasData = DB.objekte.length || DB.kunden.length;
  if (!hasData) return '';
  const days = CFG.lastExport ? Math.floor((now() - CFG.lastExport) / 86400000) : null;
  if (days !== null && days < Number(CFG.backupErinnerungTage || 14)) return '';
  return `<div class="banner">${ic('alert', 'red')}<div class="main">Letzte Sicherung: ${days === null ? 'noch nie' : 'vor ' + days + ' Tagen'}. Daten liegen nur auf diesem Gerät.</div><button class="btn gold" data-act="export" style="min-height:36px;padding:6px 12px;font-size:13px">Sichern</button></div><div style="height:12px"></div>`;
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
    const kn = kundeName(o.kundeId);
    if (m(o.name, o.strasse, o.plz, o.stadt, o.bezirk, o.art, kn, o.zugang, o.parken, o.info, ...(o.tags || []), ...Object.values(o.zusatz || {})))
      add('OBJEKT', `<div class="main" ${go(o)}><div class="ti"><span>${esc(o.name)}</span></div><div class="su">${esc([kn, adresse(o)].filter(Boolean).join(' / '))}</div></div>`);
    for (const n of o.netz || []) if (m(n.ip, n.bezeichnung, n.url, n.notiz))
      add('IP', `<div class="main" ${go(o, 'netz')}><div class="ti"><span class="mono">${esc(n.ip || n.url)}</span></div><div class="su">${esc(n.bezeichnung)} · ${esc(o.name)}</div></div>${n.ip ? `<button class="icon-btn" data-act="copy" data-v="${esc(n.ip)}" aria-label="Kopieren">${ic('copy')}</button>` : ''}`);
    for (const l of o.logins || []) if (m(l.bezeichnung, l.url, l.benutzer, l.notiz))
      add('LOGIN', `<div class="main" ${go(o, 'logins')}><div class="ti"><span>${esc(l.bezeichnung)}</span></div><div class="su">${esc([l.url, l.benutzer].filter(Boolean).join(' · '))} · ${esc(o.name)}</div></div>${l.pwEnc ? `<button class="icon-btn" data-act="copyPw" data-o="${o.id}" data-id="${l.id}" aria-label="Passwort kopieren">${ic('key')}</button>` : ''}`);
    for (const a of o.anlagen || []) if (m(a.bezeichnung, a.typ, a.fabrikat, a.regler, a.standort, a.notiz))
      add('ANLAGE', `<div class="main" ${go(o, 'anlagen')}><div class="ti"><span>${esc(a.bezeichnung)}</span></div><div class="su">${esc([a.typ, a.fabrikat, a.regler].filter(Boolean).join(' / '))} · ${esc(o.name)}</div></div>`);
    for (const c of o.kontakte || []) if (m(c.name, c.rolle, c.telefon, c.mobil, c.email))
      add('KONTAKT', `<div class="main" ${go(o, 'kontakte')}><div class="ti"><span>${esc(c.name)}</span></div><div class="su">${esc([c.rolle, o.name].filter(Boolean).join(' · '))}</div><div class="mono small muted">${esc(c.mobil || c.telefon || '')}</div></div>${(c.mobil || c.telefon) ? `<a class="icon-btn fill" href="${esc(telHref(c.mobil || c.telefon))}">${ic('phone')}</a>` : ''}`);
    for (const s of o.stoerungen || []) if (m(s.problem, s.ursache, s.loesung, s.anlage))
      add('STÖRUNG', `<div class="main" ${go(o, 'stoerungen')}><div class="ti"><span>${esc((s.problem || '').slice(0, 70))}</span></div><div class="su">${fmtDate(s.datum)} · ${esc(o.name)}</div></div>`);
    for (const n of o.notizen || []) if (m(n.text))
      add('NOTIZ', `<div class="main" ${go(o, 'notizen')}><div class="tx">${esc(snip(n.text, ql))}</div><div class="su">${fmtDate(n.datum)} · ${esc(o.name)}</div></div>`);
  }
  for (const k of DB.kunden) {
    if (m(k.name, k.strasse, k.plz, k.stadt, k.telefon, k.email, k.info, ...(k.tags || [])))
      add('KUNDE', `<div class="main" data-go="#/kunde/${k.id}"><div class="ti"><span>${esc(k.name)}</span></div><div class="su">${esc([k.typ, k.stadt].filter(Boolean).join(' / '))}</div><div class="mono small muted">${esc(k.telefon || '')}</div></div>${k.telefon ? `<a class="icon-btn fill" href="${esc(telHref(k.telefon))}">${ic('phone')}</a>` : ''}`);
    for (const c of k.kontakte || []) if (m(c.name, c.rolle, c.telefon, c.mobil, c.email))
      add('KONTAKT', `<div class="main" data-go="#/kunde/${k.id}"><div class="ti"><span>${esc(c.name)}</span></div><div class="su">${esc([c.rolle, k.name].filter(Boolean).join(' · '))}</div><div class="mono small muted">${esc(c.mobil || c.telefon || '')}</div></div>${(c.mobil || c.telefon) ? `<a class="icon-btn fill" href="${esc(telHref(c.mobil || c.telefon))}">${ic('phone')}</a>` : ''}`);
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
  const kOpts = sortBy(DB.kunden.filter(k => DB.objekte.some(o => o.kundeId === k.id)), k => k.name);
  const arten = [...new Set(DB.objekte.map(o => o.art).filter(Boolean))].sort();
  return head('Objekte', `${DB.objekte.length} Objekte`, `<button class="icon-btn fill" data-act="newObj" aria-label="Neues Objekt">${ic('plus')}</button>`) + `
    <div class="search">${ic('search')}<input id="oq" type="search" placeholder="Name, Adresse, Kunde…" value="${esc(s.q)}" autocomplete="off"></div>
    ${bezirkeUsed.length ? `<div class="chips"><button class="chip${!s.bezirk ? ' on' : ''}" data-act="fBezirk" data-v="">Alle</button>${bezirkeUsed.map(b => `<button class="chip${s.bezirk === b ? ' on' : ''}" data-act="fBezirk" data-v="${esc(b)}">${esc(b)}</button>`).join('')}</div>` : ''}
    <div class="filters">
      <select id="fKunde" aria-label="Kunde"><option value="">Alle Kunden</option>${kOpts.map(k => `<option value="${k.id}"${s.kunde === k.id ? ' selected' : ''}>${esc(k.name)}</option>`).join('')}</select>
      <select id="fArt" aria-label="Objektart"><option value="">Alle Arten</option>${arten.map(a => `<option${s.art === a ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>
      <select id="fSort" aria-label="Sortierung">${[['name', 'A–Z'], ['bezirk', 'Bezirk'], ['kunde', 'Kunde'], ['neu', 'Zuletzt geändert']].map(([v, l]) => `<option value="${v}"${s.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div id="oList" style="margin-top:12px">${objList()}</div>`;
}
function objList() {
  const s = listState; const ql = norm(s.q);
  let list = DB.objekte.filter(o =>
    (!s.bezirk || o.bezirk === s.bezirk) && (!s.kunde || o.kundeId === s.kunde) && (!s.art || o.art === s.art) &&
    (!ql || [o.name, adresse(o), o.bezirk, kundeName(o.kundeId), ...(o.tags || [])].some(v => norm(v).includes(ql))));
  if (s.sort === 'neu') list = [...list].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  else if (s.sort === 'bezirk') list = sortBy(list, o => (o.bezirk || 'zzz') + o.name);
  else if (s.sort === 'kunde') list = sortBy(list, o => (kundeName(o.kundeId) || 'zzz') + o.name);
  else list = sortBy(list, o => o.name);
  if (!DB.objekte.length) return `<div class="empty">Noch keine Objekte. Tippe auf + um das erste anzulegen.</div>`;
  if (!list.length) return `<div class="empty">Keine Treffer.</div>`;
  return `<div class="rows">${list.map(o => objRow(o)).join('')}</div>`;
}

function quickAccess(o) {
  const k = getKunde(o.kundeId);
  const items = [];
  let kontakte = (o.kontakte || []).filter(c => c.star);
  const kk = (k && k.kontakte || []).filter(c => c.star);
  kontakte = [...kontakte, ...kk];
  if (!kontakte.length) { const f = (o.kontakte || [])[0] || (k && k.kontakte || [])[0]; if (f) kontakte = [f]; }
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
  for (const a of (o.anlagen || []).filter(a => a.star))
    items.push(`<div class="q"><div class="main"><div class="k">${esc(a.typ || 'Anlage')}</div><div class="v">${esc(a.bezeichnung)}${a.fabrikat ? ' · ' + esc(a.fabrikat) : ''}</div>${a.standort ? `<div class="small muted">${esc(a.standort)}</div>` : ''}</div></div>`);
  if (o.zugang || o.parken)
    items.push(`<div class="q"><div class="main"><div class="k">Zugang${o.parken ? ' / Parken' : ''}</div><div class="v" style="font-size:14px;white-space:pre-wrap">${esc(o.zugang)}${o.parken ? (o.zugang ? '\n' : '') + 'P: ' + esc(o.parken) : ''}</div></div>${adresse(o) ? `<div class="acts"><a class="icon-btn" href="${mapsUrl(adresse(o))}" target="_blank" rel="noopener" aria-label="Navigation">${ic('pin')}</a></div>` : ''}</div>`);
  if (!items.length) return `<div class="quick"><div class="q"><div class="main small muted">Noch nichts hinterlegt. Kontakte, IPs und Logins erscheinen hier automatisch – oder markiere Einträge mit „Im Schnellzugriff anzeigen“.</div></div></div>`;
  return `<div class="quick">${items.join('')}</div>`;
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
  const k = getKunde(o.kundeId);
  const meta = [k && k.name, o.bezirk, [o.plz, o.stadt].filter(Boolean).join(' ')].filter(Boolean).map(esc).join(' / ');
  const A = (key) => subAttrs('o', o.id, key);
  const subRow = (key, x, titel, sub, extra = '', right = '') => `<div class="row"><div class="main" data-act="editSub" ${A(key)} data-id="${x.id}"><div class="ti"><span>${x.star ? ic('star', 'gold') + ' ' : ''}${titel}</span></div>${sub ? `<div class="su">${sub}</div>` : ''}${extra}</div>${right}</div>`;

  const anl = (o.anlagen || []).map(a => subRow('anlagen', a, esc(a.bezeichnung), esc([a.typ, a.fabrikat, a.regler].filter(Boolean).join(' / ')), (a.standort ? `<div class="small muted">${esc(a.standort)}</div>` : '') + (a.notiz ? `<div class="tx small">${esc(a.notiz)}</div>` : ''))).join('');
  const net = (o.netz || []).map(n => subRow('netz', n, `<span class="mono">${esc(n.ip || n.url || '–')}${n.port ? ':' + esc(n.port) : ''}</span>`, esc(n.bezeichnung), n.notiz ? `<div class="tx small">${esc(n.notiz)}</div>` : '',
    `${n.ip || n.url ? `<button class="icon-btn" data-act="copy" data-v="${esc(n.ip || n.url)}" aria-label="Kopieren">${ic('copy')}</button>` : ''}${ipHref(n) ? `<a class="icon-btn sm" href="${esc(ipHref(n))}" target="_blank" rel="noopener">${ic('ext')}</a>` : ''}`)).join('');
  const log = (o.logins || []).map(l => `<div class="row"><div class="main" data-act="editSub" ${A('logins')} data-id="${l.id}"><div class="ti"><span>${l.star ? ic('star', 'gold') + ' ' : ''}${esc(l.bezeichnung)}</span></div><div class="su">${esc(l.url || '')}</div><div class="mono small">${esc(l.benutzer || '–')} / <span id="pw2-${l.id}">${l.pwEnc ? '••••••••' : 'kein PW'}</span></div>${l.notiz ? `<div class="tx small">${esc(l.notiz)}</div>` : ''}</div>
    ${l.benutzer ? `<button class="icon-btn sm" data-act="copy" data-v="${esc(l.benutzer)}" aria-label="Benutzer kopieren">${ic('users')}</button>` : ''}${l.pwEnc ? `<button class="icon-btn" data-act="revealPw" data-o="${o.id}" data-id="${l.id}" aria-label="Anzeigen">${ic('eye')}</button><button class="icon-btn" data-act="copyPw" data-o="${o.id}" data-id="${l.id}" aria-label="Kopieren">${ic('copy')}</button>` : ''}</div>`).join('');
  const kon = (o.kontakte || []).map(c => kontaktRow(c, 'o', o.id)).join('') + (k ? (k.kontakte || []).map(c => kontaktRow(c, 'k', k.id, 'Kunde')).join('') : '');
  const nKon = (o.kontakte || []).length + (k ? (k.kontakte || []).length : 0);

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
      ${k ? `<div class="k">Kunde</div><div class="v"><a href="#/kunde/${k.id}">${esc(k.name)}</a></div>` : ''}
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
    ${section('kontakte', 'Ansprechpartner', 'users', nKon, (kon ? `<div class="rows">${kon}</div>` : '') + addBtn('editSub', 'Ansprechpartner (Objekt)', A('kontakte')))}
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

function viewKunden() {
  const s = listState; const ql = norm(s.kq);
  let list = DB.kunden.filter(k => (!s.ktyp || k.typ === s.ktyp) &&
    (!ql || [k.name, k.stadt, k.telefon, k.email, ...(k.kontakte || []).map(c => c.name)].some(v => norm(v).includes(ql))));
  list = sortBy(list, k => k.name);
  return head('Kunden', `${DB.kunden.length} Kunden`, `<button class="icon-btn fill" data-act="newKunde" aria-label="Neuer Kunde">${ic('plus')}</button>`) + `
    <div class="search">${ic('search')}<input id="kq" type="search" placeholder="Firma, Person, Ansprechpartner…" value="${esc(s.kq)}" autocomplete="off"></div>
    <div class="chips">${[['', 'Alle'], ['Firma', 'Firmen'], ['Privat', 'Privat']].map(([v, l]) => `<button class="chip${s.ktyp === v ? ' on' : ''}" data-act="fKtyp" data-v="${v}">${l}</button>`).join('')}</div>
    <div style="margin-top:12px">${!DB.kunden.length ? '<div class="empty">Noch keine Kunden. Tippe auf + um den ersten anzulegen.</div>' : !list.length ? '<div class="empty">Keine Treffer.</div>' :
      `<div class="rows">${list.map(k => { const n = DB.objekte.filter(o => o.kundeId === k.id).length; return `<div class="row"><div class="main" data-go="#/kunde/${k.id}"><div class="ti"><span>${esc(k.name)}</span><span class="tag g">${n} OBJ.</span></div><div class="su">${esc([k.typ, k.stadt, (k.kontakte || []).length + ' Ansprechp.'].filter(Boolean).join(' / '))}</div></div>${k.telefon ? `<a class="icon-btn fill" href="${esc(telHref(k.telefon))}" aria-label="Anrufen">${ic('phone')}</a>` : ''}</div>`; }).join('')}</div>`}</div>`;
}
function viewKunde(id) {
  const k = getKunde(id);
  if (!k) return head('Nicht gefunden', '', '', backLink('#/kunden', 'Kunden')) + '<div class="empty">Diesen Kunden gibt es nicht (mehr).</div>';
  const objs = sortBy(DB.objekte.filter(o => o.kundeId === k.id), o => o.name);
  const adr = [k.strasse, [k.plz, k.stadt].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const A = subAttrs('k', k.id, 'kontakte');
  const left = `<div class="label">Kontakt</div><div class="quick">
      ${k.telefon ? `<div class="q"><div class="main"><div class="k">Telefon</div><div class="v mono">${esc(k.telefon)}</div></div><div class="acts"><button class="icon-btn sm" data-act="copy" data-v="${esc(k.telefon)}">${ic('copy')}</button><a class="icon-btn fill" href="${esc(telHref(k.telefon))}">${ic('phone')}</a></div></div>` : ''}
      ${k.email ? `<div class="q"><div class="main"><div class="k">E-Mail</div><div class="v">${esc(k.email)}</div></div><div class="acts"><a class="icon-btn" href="mailto:${esc(k.email)}">${ic('mail')}</a></div></div>` : ''}
      ${adr ? `<div class="q"><div class="main"><div class="k">Adresse</div><div class="v">${esc(adr)}</div></div><div class="acts"><a class="icon-btn" href="${mapsUrl(adr)}" target="_blank" rel="noopener">${ic('pin')}</a></div></div>` : ''}
      ${!k.telefon && !k.email && !adr ? `<div class="q"><div class="main small muted">Keine Kontaktdaten hinterlegt.</div></div>` : ''}
    </div>
    ${k.info || (k.tags || []).length ? `<div class="kv">${(k.tags || []).length ? `<div class="k">Tags</div><div class="v">${k.tags.map(esc).join(', ')}</div>` : ''}${k.info ? `<div class="k">Infos</div><div class="v">${esc(k.info)}</div>` : ''}</div>` : ''}`;
  const right = `<div class="label">Ansprechpartner (${(k.kontakte || []).length})</div>
    ${(k.kontakte || []).length ? `<div class="rows">${k.kontakte.map(c => kontaktRow(c, 'k', k.id)).join('')}</div>` : ''}${addBtn('editSub', 'Ansprechpartner', A)}
    <div class="label">Objekte (${objs.length})</div>
    ${objs.length ? `<div class="rows">${objs.map(o => objRow(o)).join('')}</div>` : ''}${addBtn('newObjFor', 'Objekt für diesen Kunden', `data-id="${k.id}"`)}`;
  return head(esc(k.name), esc([k.typ, k.stadt].filter(Boolean).join(' / ')), `<button class="icon-btn" data-act="editKunde" data-id="${k.id}" aria-label="Bearbeiten">${ic('edit')}</button>`, backLink('#/kunden', 'Kunden')) +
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
    <div class="label">Sonstiges</div>
    <div class="btnrow">
      <button class="btn gold" data-act="demo">Beispieldaten laden</button>
      ${DB.objekte.some(o => o.demo) || DB.kunden.some(k => k.demo) ? `<button class="btn" data-act="demoDel">Beispieldaten entfernen</button>` : ''}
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
  CFG.lastExport = now(); await save(); render();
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
  const inc = p.data;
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
  for (const key of ['objekte', 'kunden', 'nacharbeit', 'inbox']) {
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

/* ---------- Beispieldaten ---------- */
async function loadDemo() {
  const k1 = { id: uid(), demo: 1, typ: 'Firma', name: 'Muster Immobilien GmbH', strasse: 'Unter den Linden 10', plz: '10117', stadt: 'Berlin', telefon: '030 1234560', email: 'technik@muster-immo.de', tags: [], info: 'Aufträge immer über Hausverwaltung, Rechnung per Mail.', kontakte: [
    { id: uid(), name: 'Fr. Krüger', rolle: 'Objektverwaltung', telefon: '030 1234561', email: 'krueger@muster-immo.de' }], updated: now() };
  const k2 = { id: uid(), demo: 1, typ: 'Firma', name: 'Klinikverbund Nord', strasse: 'Am Park 3', plz: '13403', stadt: 'Berlin', telefon: '030 9988770', tags: [], kontakte: [], updated: now() };
  const k3 = { id: uid(), demo: 1, typ: 'Privat', name: 'Familie Schulz', strasse: 'Lindenweg 4', plz: '13585', stadt: 'Berlin', telefon: '0176 5554433', tags: ['Hund'], kontakte: [], updated: now() };
  const pw = KEY ? await encStr(KEY, 'Demo#2026') : '';
  const o1 = { id: uid(), demo: 1, name: 'Bürohaus Friedrichstr. 120', kundeId: k1.id, strasse: 'Friedrichstraße 120', plz: '10117', stadt: 'Berlin', bezirk: 'Mitte', art: 'Büro',
    zugang: 'Anmeldung beim Pförtner, Schlüssel Nr. 14\nTechnikzentrale im DG, Aufzug bis 6. OG', parken: 'TG Ebene −2, Stellplatz 31', wartungIntervall: '6', letzteWartung: addMonths(todayISO(), -6),
    tags: ['Schlüssel nötig', 'Anmeldung Pförtner'], info: '', zusatz: {},
    anlagen: [{ id: uid(), bezeichnung: 'RLT-01 Büro EG–3.OG', typ: 'Lüftung (RLT)', fabrikat: 'Siemens', regler: 'PXC5.E003', standort: 'Technikzentrale DG, Schaltschrank SK-1', star: true },
      { id: uid(), bezeichnung: 'HZG Fernwärmestation', typ: 'Fernwärme', fabrikat: 'Siemens', regler: 'RVD145', standort: 'Keller, Raum K12' }],
    netz: [{ id: uid(), bezeichnung: 'GLT Desigo CC', ip: '192.168.10.20', notiz: 'Netz 192.168.10.0/24, GW .1', star: true }, { id: uid(), bezeichnung: 'AS-01 PXC5', ip: '192.168.10.31' }],
    logins: [{ id: uid(), bezeichnung: 'GLT Desigo CC', url: '192.168.10.20', benutzer: 'service', pwEnc: pw, star: true }],
    kontakte: [{ id: uid(), name: 'Hr. Becker', rolle: 'Haustechnik', mobil: '0171 2345678', star: true }],
    stoerungen: [{ id: uid(), datum: addMonths(todayISO(), -1), anlage: 'RLT-01 Büro EG–3.OG', problem: 'RLT-01 Störung Frostschutz, Anlage aus', ursache: 'Frostschutzthermostat ausgelöst, Ventil Heizregister klemmte', loesung: 'Ventil gängig gemacht, Thermostat quittiert. Antrieb beobachten!', fotos: [] }],
    notizen: [{ id: uid(), datum: todayISO(), text: 'Schaltschrankschlüssel liegt beim Pförtner im Kasten links.', fotos: [] }],
    wartungCheck: [{ id: uid(), text: 'Filter RLT-01 prüfen / tauschen', anlage: 'RLT-01 Büro EG–3.OG' }, { id: uid(), text: 'Frostschutz testen' }, { id: uid(), text: 'Fühler plausibilisieren (AUL, ZUL, ABL)' }],
    updated: now() };
  const o2 = { id: uid(), demo: 1, name: 'Klinikum Nord, Haus C', kundeId: k2.id, strasse: 'Am Park 3', plz: '13403', stadt: 'Berlin', bezirk: 'Reinickendorf', art: 'Klinik / Pflege',
    zugang: 'Über Zentrale Technik (Haus A, UG) Schlüssel holen', parken: 'Wirtschaftshof', wartungIntervall: '12', letzteWartung: addMonths(todayISO(), -11), tags: [], zusatz: {},
    anlagen: [{ id: uid(), bezeichnung: 'HZG Haus C', typ: 'Heizung', fabrikat: 'Sauter', regler: 'EY-modulo 5', standort: 'UG Technik' }],
    netz: [{ id: uid(), bezeichnung: 'Sauter novaPro', ip: '10.20.5.15', star: true }], logins: [],
    kontakte: [{ id: uid(), name: 'Hr. Yilmaz', rolle: 'Leitung Technik', telefon: '030 9988771', mobil: '0160 1112223', star: true }],
    stoerungen: [], notizen: [], wartungCheck: [], updated: now() };
  const o3 = { id: uid(), demo: 1, name: 'Wohnanlage Lindenhof', kundeId: k3.id, strasse: 'Lindenweg 4', plz: '13585', stadt: 'Berlin', bezirk: 'Spandau', art: 'Wohnanlage',
    zugang: 'Heizungskeller, Zugang über Hof', tags: [], zusatz: {}, anlagen: [{ id: uid(), bezeichnung: 'Wärmepumpe', typ: 'Wärmepumpe', fabrikat: 'Viessmann' }], netz: [], logins: [], kontakte: [], stoerungen: [], notizen: [], wartungCheck: [], updated: now() };
  DB.kunden.push(k1, k2, k3); DB.objekte.push(o1, o2, o3);
  DB.nacharbeit.push({ id: uid(), demo: 1, text: 'Stellantrieb Heizregister RLT-01 tauschen – Angebot an Fr. Krüger', objektId: o1.id, faellig: addMonths(todayISO(), 0), erledigt: false, updated: now() });
  DB.inbox.push({ id: uid(), demo: 1, datum: todayISO(), text: 'Neuer Ansprechpartner Lindenhof: Hr. Weber, 0151 2223334', fotos: [], updated: now() });
  CFG.recent = [o1.id, o2.id];
  await save(); toast('Beispieldaten geladen' + (KEY ? ' (Demo-Passwort: Demo#2026)' : ''), 3500); location.hash = '#/';
}
async function removeDemo() {
  for (const k of ['objekte', 'kunden', 'nacharbeit', 'inbox']) {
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
  newObjFor: el => editObjekt(null, { kundeId: el.dataset.id }),
  editObj: (el, e) => { e.preventDefault(); editObjekt(el.dataset.id); },
  newKunde: () => editKunde(null),
  editKunde: el => editKunde(el.dataset.id),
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
  fKtyp: el => { listState.ktyp = el.dataset.v; render(); },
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
  else if (t.id === 'kq') { listState.kq = t.value; const pos = t.selectionStart; render(); const n = $('#kq'); n.focus(); n.setSelectionRange(pos, pos); }
});
function refreshTiles() {
  const nW = DB.objekte.filter(o => { const s = wartungStatus(o); return s && s.due; }).length;
  const nWover = DB.objekte.filter(o => { const s = wartungStatus(o); return s && s.over; }).length;
  $('#startDyn').innerHTML = startDyn(openNach().length, nW, nWover); hydrateFotos($('#startDyn'));
}
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'fKunde') { listState.kunde = t.value; render(); }
  else if (t.id === 'fArt') { listState.art = t.value; render(); }
  else if (t.id === 'fSort') { listState.sort = t.value; render(); }
  else if (t.id === 'impFile' && t.files[0]) { importData(t.files[0]); t.value = ''; }
});

/* ---------- Router ---------- */
function nav() {
  const h = location.hash || '#/';
  const on = p => (p === '#/' ? (h === '#/' || h === '#' || h.startsWith('#/nacharbeit') || h.startsWith('#/wartung')) : h.startsWith(p) || (p === '#/objekte' && h.startsWith('#/objekt/')) || (p === '#/kunden' && h.startsWith('#/kunde/'))) ? ' class="on"' : '';
  $('#nav').innerHTML = `<div class="brand">Objektbuch</div>
    <a href="#/"${on('#/')}>${ic('home')}<span>Start</span></a>
    <a href="#/objekte"${on('#/objekte')}>${ic('building')}<span>Objekte</span></a>
    <a href="#/kunden"${on('#/kunden')}>${ic('users')}<span>Kunden</span></a>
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
    case 'kunden': html = viewKunden(); break;
    case 'kunde': html = viewKunde(parts[1]); break;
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
  if (navigator.storage && navigator.storage.persist) { try { await navigator.storage.persist(); } catch { } }
  if (CFG.pin) lock(); else render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
})();
