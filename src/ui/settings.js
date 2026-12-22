// Inställningar med standardvärden. Sparas i localStorage och kan synkas mellan enheter.
import { THEMES, themeById } from './themes.js';

const KEY = 'noix.settings.v1';

export const COLUMNS = [
  { id: 'flag', label: 'Flagga', width: 26, fixed: true },
  { id: 'unread', label: 'Oläst', width: 22, fixed: true },
  { id: 'att', label: 'Bilaga', width: 24, fixed: true },
  { id: 'from', label: 'Från', width: 200 },
  { id: 'to', label: 'Till', width: 180 },
  { id: 'subject', label: 'Ämne', width: 0 },
  { id: 'date', label: 'Datum', width: 130 },
  { id: 'size', label: 'Storlek', width: 70 },
  { id: 'account', label: 'Konto', width: 120 },
  { id: 'folder', label: 'Mapp', width: 110 },
  { id: 'labels', label: 'Etiketter', width: 140 },
];

export const DEFAULTS = {
  theme: 'noix-ljus',
  favorites: [],
  surprise: false,            // slumpa tema vid start
  surprisePool: 'alla',       // alla | favoriter | retro | moderna | ljusa | morka
  lastSurprise: null,
  themeLayout: true,          // låt temat bestämma layout/listutseende/verktygsfält
  accent: '',                 // egen accentfärg (tom = temats)

  layout: 'three',            // three | classic | wide | list | mdi | web
  listStyle: 'cards',         // cards | twoline | table
  toolbar: 'icons',           // big | small | icons | text | hidden
  menubar: 'auto',            // auto | on | off
  statusbar: 'auto',
  windowFrame: 'custom',      // custom | system
  folderWidth: 240,
  sidebarMode: 'full',        // dator: 'full' (mappar), 'rail' (bara ikoner) eller 'hidden'
  sidebarAutoHide: false,     // dölj mappfältet helt när Alla inkorgar visas
  listWidth: 400,
  previewHeight: 55,          // procent av höjden i klassisk layout
  density: 'normal',          // compact | normal | roomy
  snippetLines: 2,
  showAvatars: true,
  showAccountColor: true,
  columns: ['flag', 'unread', 'att', 'from', 'subject', 'date'],
  colWidths: {},
  dateFormat: 'smart',        // smart | short | long | iso | relative
  threads: false,
  groupDates: true,           // rubriker i listan: Idag, Igår, Förra veckan …
  sortBy: 'date',
  sortDir: 'desc',
  zoom: 100,

  textScale: 0,               // 0 = automatiskt (dator 108 %, mobil 115 %)
  fontUi: '', fontList: '', fontMsg: '', fontCompose: '', fontMono: '',
  sizeUi: 0, sizeList: 0, sizeMsg: 0, sizeCompose: 0,   // 0 = temats storlek

  unifiedInbox: true,
  smartFolders: { inbox: true, unread: true, flagged: true, drafts: false, sent: false, all: false },
  groupByAccount: true,
  showCounts: 'unread',       // unread | total | both | none
  hiddenFolders: {},          // accId -> [paths]  (sparas även i kontot)
  showLabels: true,
  labelsShown: {},            // accId -> [labels] om tom => alla
  collapsed: {},

  markReadDelay: 1,           // sekunder, -1 = aldrig automatiskt
  remoteImages: 'ask',        // ask | always | never
  trustedSenders: [],
  preferPlain: false,
  showAllHeaders: false,
  openIn: 'pane',             // pane | window

  composeFormat: 'html',      // html | text
  composeIn: 'auto',          // auto | window | inline
  replyPosition: 'top',       // top | bottom
  quoteHeader: 'Den {datum} skrev {namn}:',
  autosaveSeconds: 30,
  confirmNoSubject: true,
  ctrlEnterSends: true,
  spellcheck: true,

  checkOnStart: true,
  indexAll: true,             // ladda ner alla brev för snabb sökning
  autoServerSearch: true,     // sök automatiskt på servern i brev som inte laddats ner än
  motion: 'full',             // full | reduced | off – animationer
  modernize: true,            // rundade hörn och mjuka skuggor även i klassiska teman
  notify: true,
  sound: false,
  maxBodyKB: 600,
  confirmDelete: false,
  afterDelete: 'next',        // next | prev | list
  swipeRight: 'read',         // svep åt höger i listan (mobil): read | flag | archive | delete | junk | none
  swipeLeft: 'flag',
  swipeReader: true,          // svep i läsvyn för nästa/föregående brev
  barMode: 'auto',            // Android: statusraden – 'auto' (döljs när man skrollar ner), 'hidden' (alltid dold), 'visible'
  underCutout: false,         // Android: rita ända upp bakom kamerahålet när statusraden är dold
  oauth: { google: { clientId: '', clientSecret: '' }, microsoft: { clientId: '' } },
  deviceName: '',
};

let settings = load();
const listeners = new Set();

function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  const out = { ...DEFAULTS, ...s, smartFolders: { ...DEFAULTS.smartFolders, ...(s.smartFolders || {}) }, oauth: { ...DEFAULTS.oauth, ...(s.oauth || {}) } };
  globalThis.__noixSettings = out;
  return out;
}

export function getSettings() { return settings; }
export function onSettings(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function setSettings(patch, { silent } = {}) {
  settings = { ...settings, ...patch };
  globalThis.__noixSettings = settings;
  localStorage.setItem(KEY, JSON.stringify(settings));
  if (!silent) for (const f of listeners) f(settings);
}
export function replaceSettings(s) {
  setSettings({ ...DEFAULTS, ...s });
}
export function resetSettings() { localStorage.removeItem(KEY); settings = load(); for (const f of listeners) f(settings); }

// Välj tema vid start om "Överraska mig" är på
export function maybeSurprise() {
  const s = settings;
  if (!s.surprise) return;
  let pool = THEMES;
  switch (s.surprisePool) {
    case 'favoriter': pool = THEMES.filter((t) => s.favorites.includes(t.id)); break;
    case 'retro': pool = THEMES.filter((t) => !['Noixerus', 'Moderna'].includes(t.group)); break;
    case 'moderna': pool = THEMES.filter((t) => ['Noixerus', 'Moderna'].includes(t.group)); break;
    case 'ljusa': pool = THEMES.filter((t) => !t.dark); break;
    case 'morka': pool = THEMES.filter((t) => t.dark); break;
  }
  if (!pool.length) pool = THEMES;
  const choices = pool.filter((t) => t.id !== s.theme);
  const pick = (choices.length ? choices : pool)[Math.floor(Math.random() * (choices.length || pool.length))];
  setSettings({ theme: pick.id, lastSurprise: pick.id }, { silent: true });
}

// Effektiva värden (temat kan bestämma layout m.m.)
export function effective(s = settings, mobile = false) {
  const t = themeById(s.theme);
  const e = { ...s, themeObj: t };
  if (s.themeLayout) {
    e.layout = t.layout || s.layout;
    e.listStyle = t.listStyle || s.listStyle;
    e.toolbar = t.toolbar || s.toolbar;
  }
  e.showMenubar = s.menubar === 'on' || (s.menubar === 'auto' && !!t.menubar);
  e.showStatusbar = s.statusbar === 'on' || (s.statusbar === 'auto' && !!t.statusbar);
  // Moderna teman får det nya skalet med en samlad topprad. Klassiska teman behåller titelrad, menyrad och verktygsfält.
  e.shell = !mobile && e.toolbar === 'icons' && !e.showMenubar && ['three', 'wide', 'list', 'classic'].includes(e.layout) && !/^(win|netscape|crt|office|web|aqua|metal|gtk|adwaita)/.test(t.chrome) ? 'modern' : 'classic';
  if (mobile) { e.layout = 'mobile'; e.showMenubar = false; if (e.listStyle === 'table') e.listStyle = 'twoline'; }
  return e;
}

// Effektiv grundstorlek i px för temat med vald textskala
export function baseTextPx(s = settings, mobile = false) {
  const t = themeById(s.theme);
  const base = parseFloat((t.vars && t.vars.size) || '13') || 13;
  const scale = (s.textScale || (mobile ? 115 : 108)) / 100;
  return Math.round(base * scale * 10) / 10;
}
