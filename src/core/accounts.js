// Kontolagring. Lösenord och nycklar krypteras med plattformens säkra lagring
// (Windows DPAPI / macOS Nyckelring via Electron safeStorage, Android Keystore).
import { platform } from './platform.js';
import { randomId } from './bytes.js';
import { providerById } from './providers.js';

const KEY = 'noix.accounts.v1';
let accounts = [];
const secrets = new Map(); // id -> {pass, smtpPass, refreshToken, accessToken, expires}
const listeners = new Set();

export function onAccountsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { for (const f of listeners) try { f(accounts); } catch (e) {} }

export async function loadAccounts() {
  try { accounts = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { accounts = []; }
  for (const a of accounts) {
    try { secrets.set(a.id, a.secretEnc ? JSON.parse(await platform.secure.decrypt(a.secretEnc)) : {}); }
    catch (e) { secrets.set(a.id, {}); a.secretError = true; }
  }
  return accounts;
}

async function persist() {
  for (const a of accounts) {
    const s = secrets.get(a.id) || {};
    const keep = { pass: s.pass, smtpPass: s.smtpPass, refreshToken: s.refreshToken };
    a.secretEnc = await platform.secure.encrypt(JSON.stringify(keep));
    delete a.secretError;
  }
  localStorage.setItem(KEY, JSON.stringify(accounts));
  emit();
}

export function getAccounts() { return accounts; }
export function getAccount(id) { return accounts.find((a) => a.id === id); }
export function getSecret(id) { return secrets.get(id) || {}; }
export function setSecret(id, patch) { secrets.set(id, { ...getSecret(id), ...patch }); }

export function newAccount(base = {}) {
  return {
    id: 'a' + randomId(6),
    type: 'imap',
    providerId: 'custom-imap',
    name: '',
    email: '',
    fromName: '',
    incoming: { host: '', port: 993, security: 'tls', user: '' },
    smtp: { host: '', port: 465, security: 'tls', user: '', sameAuth: true },
    auth: 'password',
    color: '#3b82f6',
    signature: '',
    enabled: true,
    unified: true,
    checkMinutes: 5,
    syncCount: 500,
    bodyCount: 150,
    leaveOnServer: true,
    deleteOnServerWhenDeleted: false,
    saveSent: true,
    hiddenFolders: [],
    folderOrder: [],
    updatedAt: Date.now(),
    ...base,
  };
}

export async function saveAccount(acc, secretPatch) {
  acc.updatedAt = Date.now();
  if (secretPatch) setSecret(acc.id, secretPatch);
  const i = accounts.findIndex((a) => a.id === acc.id);
  if (i >= 0) accounts[i] = acc; else accounts.push(acc);
  await persist();
}

export async function removeAccount(id) {
  accounts = accounts.filter((a) => a.id !== id);
  secrets.delete(id);
  await persist();
}

export async function reorderAccounts(ids) {
  accounts.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  await persist();
}

export function providerOf(acc) { return providerById(acc.providerId); }
export function isGmail(acc) { const p = providerOf(acc); return !!(p && p.gmail); }
export function autoSavesSent(acc) { return ['gmail', 'outlook', 'office365'].includes(acc.providerId); }

// ---- För synk mellan enheter ----
export function exportAccounts() {
  return accounts.map((a) => {
    const { secretEnc, secretError, ...rest } = a;
    const s = getSecret(a.id);
    return { ...rest, secret: { pass: s.pass, smtpPass: s.smtpPass, refreshToken: s.refreshToken } };
  });
}

// Slår ihop inkommande konton. Samma konto känns igen på typ + e-post + server. Nyast vinner.
export async function mergeAccounts(incoming) {
  let added = 0, updated = 0;
  const sig = (a) => [a.type, (a.email || '').toLowerCase(), (a.incoming && a.incoming.host || '').toLowerCase()].join('|');
  for (const inc of incoming) {
    const { secret, ...acc } = inc;
    const existing = accounts.find((a) => a.id === acc.id) || accounts.find((a) => sig(a) === sig(acc));
    if (!existing) {
      accounts.push(acc);
      secrets.set(acc.id, secret || {});
      added++;
    } else if ((acc.updatedAt || 0) > (existing.updatedAt || 0)) {
      const keepId = existing.id;
      Object.keys(existing).forEach((k) => delete existing[k]);
      Object.assign(existing, acc, { id: keepId });
      secrets.set(keepId, { ...getSecret(keepId), ...(secret || {}) });
      updated++;
    }
  }
  await persist();
  return { added, updated };
}
