// Parcours complet, écran iPhone 11, personnes fictives.
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const root = path.join(__dirname, '..'), out = process.argv[2] || path.join(root, 'captures');
fs.mkdirSync(out, { recursive: true });
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[f.split('.').pop()] || 'text/plain' }); r.end(d); }); });
const CODE = 'essai-2026';
(async () => {
  await new Promise((r) => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const m = await import('../js/model.js'), c = await import('../js/crypto.js');
  const iso = (d) => { const x = new Date(Date.now() + d * 864e5); return x.toISOString().slice(0, 10); };
  // sauvegarde fictive
  const s = m.emptyState(), t = m.addTeam(s, 'Planification'), t2 = m.addTeam(s, 'Digitalisation');
  const [sap, xl, lean, pbi] = ['SAP', 'Excel', 'Lean / 5S', 'Power BI'].map((n) => m.addSkill(s, n));
  const add = (name, role, team, boss, lv, days = -10) => { const p = m.addPerson(s, { name, teamId: team.id, managerId: boss?.id }, iso(-90)); p.role = role; [sap, xl, lean, pbi].forEach((k, i) => { if (lv[i]) p.skills[k.id] = lv[i]; }); if (days) m.addExchange(p, iso(days), 'Point sur ses priorités du mois.'); return p; };
  const face = (p, i) => { p.avatar = String(i); return p; };
  const nadia = add('Nadia Exemple', 'Responsable planification', t, null, [4, 4, 3, 2]);
  const omar = add('Omar Fictif', 'Planificateur production', t, nadia, [3, 2, 4, 0], -21);
  add('Lina Modèle', 'Planificatrice amont', t, nadia, [2, 4, 1, 1], 0);
  add('Sami Test', 'Gestionnaire shopstock', t, omar, [1, 2, 3, 0]);
  add('Hind Démo', 'Référente outils digitaux', t2, nadia, [2, 4, 0, 4]);
  add('Yara Essai', 'Planificatrice MRP', t, omar, [2, 0, 1, 0]);
  s.people.forEach((p, i) => face(p, [1, 0, 2, 3, 6, 5][i]));
  Object.assign(omar, { startDate: '2020-03-02', strengths: 'Rigoureux, calme en période de pointe', wish: 'Encadrer une petite équipe', toDevelop: 'Prise de parole, Power BI',
    education: [{ id: 'e1', title: 'Licence professionnelle logistique', place: 'École fictive', year: '2017' }],
    experience: [{ id: 'x1', role: 'Planificateur production', company: 'Usine exemple', from: '2020', to: '' }, { id: 'x2', role: 'Agent logistique', company: 'Société exemple', from: '2017', to: '2020' }],
    languages: [{ id: 'l1', name: 'Arabe', level: 'maternelle' }, { id: 'l2', name: 'Français', level: 'courant' }] });
  m.addAction(omar, 'Trouver une formation Power BI', iso(40)); m.addAction(omar, 'Lui confier le point du matin', iso(7)); m.toggleAction(omar, m.addAction(omar, 'Parler de son projet', '').id);
  const v = await c.createVault(CODE), file = { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(await c.seal(v, s))) };

  const b = await chromium.launch(), ctx = await b.newContext({ ...devices['iPhone 11'], viewport: { width: 414, height: 896 }, locale: 'fr-FR', acceptDownloads: true }), p = await ctx.newPage(); p.setDefaultTimeout(6000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (x) => x.type() === 'error' && errors.push(x.text()));
  const btn = (n) => p.getByRole('button', { name: n, exact: true });
  const shot = (n, o = {}) => p.screenshot({ path: `${out}/${n}.png`, ...o });
  const fits = async (w) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `débordement : ${w}`);
  const unlock = async (code = CODE) => { await p.fill('#unlock input', code); await btn('Ouvrir').click(); };
  await p.goto(url);
  // Safari iPhone non installé : aucune saisie possible
  const q = await ctx.newPage(); await q.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => false })); await q.goto(url); await q.getByText("Installe d'abord l'app").waitFor({ timeout: 6000 }); assert.equal(await q.locator('input').count(), 0); await q.close();
  // création, code différent refusé
  await p.fill('[name=a]', CODE); await p.fill('[name=b]', 'autre-code'); await btn('Créer mon espace').click(); await p.getByText('Les deux codes sont différents.').waitFor();
  await p.fill('[name=b]', CODE); await btn('Créer mon espace').click(); await p.getByRole('heading', { name: 'Mon équipe' }).first().waitFor();
  // HTML dans un nom : texte
  await btn('Ajouter').click(); await p.fill('dialog [name=name]', '<img src=x onerror=alert(1)>'); await btn('Créer la fiche').click(); await btn('Terminé').waitFor();
  await p.fill('[data-f=role]', 'Poste saisi'); await btn('Ajouter une formation').click(); await p.keyboard.type('Bac+3');
  // verrouillage en pleine saisie après 2 min
  const away = (ms) => p.evaluate(async (ms) => { const now = Date.now; const h = (v) => Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); h(true); document.dispatchEvent(new Event('visibilitychange')); Date.now = () => now() + ms; h(false); document.dispatchEvent(new Event('visibilitychange')); Date.now = now; }, ms);
  await away(60000); await btn('Terminé').waitFor(); await away(121000); await p.locator('#unlock').waitFor();
  assert.ok(!(await p.content()).includes('Poste saisi'));
  await unlock('mauvais-code'); await p.getByText('Code incorrect.').waitFor(); await unlock();
  assert.equal(await p.inputValue('[data-f=role]'), 'Poste saisi'); assert.equal(await p.inputValue('[data-f$=".title"]'), 'Bac+3');
  await btn('Terminé').click(); await p.getByRole('heading', { name: '<img src=x onerror=alert(1)>' }).waitFor();
  // rien en clair dans le stockage
  assert.ok(!(await p.evaluate(() => new Promise((ok) => { const o = indexedDB.open('mon-equipe'); o.onsuccess = () => { const q = o.result.transaction('coffre').objectStore('coffre').get('etat'); q.onsuccess = () => { o.result.close(); ok(JSON.stringify(q.result)); }; }; }))).includes('Poste'));
  // restauration : mauvais code et fichier étranger sans effet, puis réussite
  await btn('Réglages').click(); await btn('Restaurer une sauvegarde').click();
  await p.setInputFiles('dialog [name=file]', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('bonjour') }); await p.fill('dialog [name=code]', CODE); await btn('Restaurer').click(); await p.getByText("n'est pas une sauvegarde").waitFor();
  await p.setInputFiles('dialog [name=file]', file); await p.fill('dialog [name=code]', 'faux-code'); await btn('Restaurer').click(); await p.getByText('Code incorrect pour ce fichier.').waitFor();
  await btn('Annuler').click(); await btn('Équipe').click(); await p.getByText('Poste saisi').waitFor();
  await btn('Réglages').click(); await btn('Restaurer une sauvegarde').click(); await p.setInputFiles('dialog [name=file]', file); await p.fill('dialog [name=code]', CODE); await btn('Restaurer').click();
  await p.getByText('Omar Fictif').waitFor(); await p.getByText('À voir', { exact: true }).waitFor(); await fits('organigramme'); await p.waitForTimeout(3800); await shot('1-organigramme');
  // arbre : responsable au-dessus, repli, zoom, aperçu au toucher
  const box = (n) => p.locator('.node', { hasText: n }).boundingBox(); const [bn, bl, bo, bs] = [await box('Nadia'), await box('Lina'), await box('Omar'), await box('Sami')];
  assert.ok(bl.y > bn.y + bn.height && Math.abs(bl.y - bo.y) < 2 && bs.y > bo.y + bo.height && bl.x < bo.x);
  for (const x of [bl, bo, await box('Yara')]) assert.ok(x.x >= 0 && x.x + x.width <= 414, 'profil coupé à l\'ouverture');
  await p.getByRole('button', { name: "Replier l'équipe de Nadia Exemple" }).click(); assert.equal(await p.getByText('Omar Fictif').count(), 0); assert.equal(await p.getByRole('button', { name: "Déplier l'équipe de Nadia Exemple" }).textContent(), '+4');
  await p.getByRole('button', { name: "Déplier l'équipe de Nadia Exemple" }).click(); const w0 = (await box('Omar')).width; await btn('Agrandir').click(); assert.ok((await box('Omar')).width > w0 * 1.1); await btn('Tout voir').click();
  await p.getByText('Omar Fictif').click(); await p.getByText('Encadrer une petite équipe').waitFor(); await p.getByText('Licence professionnelle logistique').waitFor(); await p.waitForTimeout(400); await shot('1b-apercu');
  await btn('Fermer').click(); assert.equal(await p.locator('dialog[open]').count(), 0); await p.getByText('Omar Fictif').click(); await btn('Fiche complète').click(); await p.getByRole('heading', { name: 'Son avenir' }).waitFor(); await fits('fiche'); await p.waitForTimeout(300); await p.evaluate(() => { document.querySelector('nav').hidden = true; }); await p.setViewportSize({ width: 414, height: await p.evaluate(() => document.documentElement.scrollHeight) }); await shot('2-fiche'); await p.setViewportSize({ width: 414, height: 896 });
  // échange, 3 actions max
  await p.fill('[data-f=draft]', 'Essai'); await btn("Enregistrer l'échange").click(); await p.getByText("Dernier échange aujourd'hui").waitFor();
  await btn('Ajouter').click(); await p.fill('dialog [name=text]', 'Troisième'); await btn('Ajouter').last().click(); await p.getByText('Troisième').waitFor(); await btn('Ajouter').click(); await p.getByText('3 actions ouvertes au maximum').waitFor();
  // photo
  await btn('Modifier').click();
  await btn('Choisir un visage').click(); assert.equal(await p.locator('.faces .pic').count(), 13); await p.getByRole('radio', { name: 'Visage 5' }).check({ force: true }); await p.waitForTimeout(200); await shot('3b-visages'); await btn('Choisir').click(); await p.locator('main .who svg').waitFor();
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn('Ajouter une photo').click()]); await fc.setFiles(path.join(root, 'icons/icon-192.png')); await btn('Changer la photo').waitFor(); await fits('modifier'); await p.waitForTimeout(3600); await shot('3-modifier');
  assert.ok(!(await p.locator('[data-boss] option').allTextContents()).includes('Sami Test'));
  await btn('Compétences').click(); await p.getByText('Qui peut former qui').waitFor(); await fits('compétences'); assert.ok((await p.locator('.levels .meter i').first().boundingBox()).width > 5); await shot('4-competences');
  // sauvegarde téléchargée puis changement de code
  await btn('Réglages').click(); await fits('réglages');
  await p.evaluate(() => { navigator.canShare = undefined; }); const [dl] = await Promise.all([p.waitForEvent('download'), btn('Sauvegarder maintenant').click()]);
  const saved = c.parseBackup(fs.readFileSync(await dl.path(), 'utf8')), st = await c.unseal(await c.openVault(saved, CODE), saved); assert.ok(st.people.some((x) => x.photo.startsWith('data:image/jpeg')));
  // partage iPhone simulé : annulé puis réussi
  await p.evaluate(() => { navigator.canShare = () => true; navigator.share = async () => { throw new DOMException('', 'AbortError'); }; }); await btn('Sauvegarder maintenant').click();
  await p.evaluate(() => { navigator.share = async (x) => { window.shared = x.files[0].name; }; }); await btn('Sauvegarder maintenant').click(); await p.waitForFunction(() => /^mon-equipe-.*json$/.test(window.shared));
  await btn('Changer de code').click(); await p.fill('[name=old]', CODE); await p.fill('[name=a]', 'nouveau-code'); await p.fill('[name=b]', 'nouveau-code'); await btn('Changer').click(); await p.getByText('Code changé').waitFor();
  // hors ligne
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.locator('#unlock').waitFor(); await ctx.setOffline(true); srv.close(); srv.closeAllConnections();
  await p.reload(); await p.locator('#unlock').waitFor(); await p.fill('#unlock input', 'essai'); await p.waitForTimeout(300); await shot('5-code'); await unlock(CODE); await p.getByText('Code incorrect.').waitFor(); await unlock('nouveau-code'); await btn('Équipe').click(); await p.getByText('Omar Fictif').waitFor();
  await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(1200); await shot('6-sombre');
  // suppression
  await p.getByText('Omar Fictif').click(); await btn('Fiche complète').click(); await btn('Modifier').click(); await btn('Supprimer cette fiche').click(); await btn('Supprimer').click(); await p.getByText('Sami Test').waitFor(); assert.equal(await p.getByText('Omar Fictif').count(), 0);
  assert.deepEqual(errors, []); await b.close(); console.log('E2E OK');
})().catch((e) => { console.error(e); process.exit(1); });
