// Coffre : le code d'accès ne quitte jamais la mémoire et n'est jamais stocké.
const ITER = 600000;
export const MIN_CODE = 8;
const enc = new TextEncoder();
const toB64 = (buf) => {
  const b = new Uint8Array(buf); let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
};
const fromB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

async function derive(code, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function createVault(code) {
  if (code.length < MIN_CODE) throw new Error(`Le code doit avoir au moins ${MIN_CODE} caractères.`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { key: await derive(code, salt, ITER), salt: toB64(salt), iter: ITER };
}

export const openVault = async (r, code) => ({ key: await derive(code, fromB64(r.salt), r.iter), salt: r.salt, iter: r.iter });

export async function seal(vault, state) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault.key, enc.encode(JSON.stringify(state)));
  return { app: 'mon-equipe', v: 1, salt: vault.salt, iter: vault.iter, iv: toB64(iv), ct: toB64(ct) };
}

export async function unseal(vault, r) {
  const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(r.iv) }, vault.key, fromB64(r.ct));
  return JSON.parse(new TextDecoder().decode(buf));
}

export function parseBackup(text) {
  let r;
  try { r = JSON.parse(text); } catch { /* traité ci-dessous */ }
  const ok = r && r.app === 'mon-equipe' && r.v === 1 && ['salt', 'iv', 'ct'].every((k) => typeof r[k] === 'string')
    && Number.isInteger(r.iter) && r.iter > 0 && r.iter <= 5e6;
  if (!ok) throw new Error("Ce fichier n'est pas une sauvegarde Mon Équipe.");
  return { app: r.app, v: r.v, salt: r.salt, iter: r.iter, iv: r.iv, ct: r.ct };
}
