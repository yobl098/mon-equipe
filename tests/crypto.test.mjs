import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../js/crypto.js';
test('aller-retour, y compris via un fichier', async () => {
  const v = await c.createVault('motdepasse');
  const state = { people: [{ name: 'Élodie 🙂', photo: 'x'.repeat(300000) }] };
  const file = JSON.stringify(await c.seal(v, state));
  assert.ok(!file.includes('lodie'));
  const r = c.parseBackup(file);
  assert.deepEqual(await c.unseal(await c.openVault(r, 'motdepasse'), r), state);
});
test('mauvais code refusé', async () => {
  const r = await c.seal(await c.createVault('motdepasse'), { a: 1 });
  await assert.rejects(async () => c.unseal(await c.openVault(r, 'motdepassf'), r));
});
test('contenu modifié refusé', async () => {
  const v = await c.createVault('motdepasse'); const r = await c.seal(v, { a: 1 });
  r.ct = (r.ct[0] === 'A' ? 'B' : 'A') + r.ct.slice(1);
  await assert.rejects(c.unseal(v, r));
});
test('IV différent à chaque enregistrement', async () => {
  const v = await c.createVault('motdepasse');
  assert.notEqual((await c.seal(v, {})).iv, (await c.seal(v, {})).iv);
});
test('code court refusé', async () => { await assert.rejects(c.createVault('1234567')); });
test('fichier étranger refusé', () => {
  for (const t of ['bonjour', '{}', 'null', '{"app":"mon-equipe","v":1}']) assert.throws(() => c.parseBackup(t));
});
