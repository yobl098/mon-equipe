import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../js/model.js';
const T = '2026-12-25';
function base() {
  const s = m.emptyState(); const t = m.addTeam(s, 'Plan');
  const a = m.addPerson(s, { name: 'A', teamId: t.id }, T);
  const b = m.addPerson(s, { name: 'B', teamId: t.id, managerId: a.id }, T);
  const c = m.addPerson(s, { name: 'C', teamId: t.id, managerId: b.id }, T);
  return { s, t, a, b, c };
}
test('organigramme imbriqué', () => {
  const { s, t } = base(); const tree = m.teamTree(s, t.id);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].children[0].children[0].person.name, 'C');
});
test('boucles refusées', () => {
  const { s, a, c } = base();
  assert.throws(() => m.setManager(s, a.id, c.id));
  assert.throws(() => m.setManager(s, a.id, a.id));
  assert.equal(a.managerId, null);
});
test('suppression : rattachement au niveau au-dessus', () => {
  const { s, a, b, c } = base();
  m.removePerson(s, b.id); assert.equal(c.managerId, a.id);
  m.removePerson(s, a.id); assert.equal(c.managerId, null);
});
test('responsable dans une autre équipe : personne visible', () => {
  const { s, a } = base(); const t2 = m.addTeam(s, 'Autre');
  m.addPerson(s, { name: 'D', teamId: t2.id, managerId: a.id }, T);
  assert.equal(m.teamTree(s, t2.id)[0].person.name, 'D');
});
test('nom et équipe obligatoires', () => {
  const { s, t } = base();
  assert.throws(() => m.addPerson(s, { name: '  ', teamId: t.id }, T));
  assert.throws(() => m.addPerson(s, { name: 'X', teamId: 'zz' }, T));
});
test('équipe non vide non supprimable', () => {
  const { s, t } = base(); assert.throws(() => m.removeTeam(s, t.id));
});
test('3 actions ouvertes maximum, y compris en rouvrant', () => {
  const { a } = base();
  const x = m.addAction(a, '1', ''); m.addAction(a, '2', ''); m.addAction(a, '3', '');
  assert.throws(() => m.addAction(a, '4', ''));
  m.toggleAction(a, x.id); m.addAction(a, '4', '');
  assert.throws(() => m.toggleAction(a, x.id));
});
test('point orange à 60 jours', () => {
  const { a } = base();
  assert.equal(m.needsExchange(a, T), false);
  assert.equal(m.needsExchange(a, '2027-02-22'), false);
  assert.equal(m.needsExchange(a, '2027-02-23'), true);
  m.addExchange(a, '2027-02-23', 'ok');
  assert.equal(m.needsExchange(a, '2027-02-23'), false);
});
test('rappel de sauvegarde à 14 jours', () => {
  const { s } = base();
  assert.equal(m.backupDue(m.emptyState(), T), false);
  assert.equal(m.backupDue(s, T), false);
  assert.equal(m.backupDue(s, '2027-01-08'), true);
  s.lastBackup = '2027-01-08'; assert.equal(m.backupDue(s, '2027-01-09'), false);
});
test('supprimer une compétence retire les niveaux', () => {
  const { s, a } = base(); const k = m.addSkill(s, 'SAP'); a.skills[k.id] = 4;
  assert.throws(() => m.addSkill(s, 'sap'));
  m.removeSkill(s, k.id); assert.deepEqual(a.skills, {});
});
test('normalize : complète, répare, refuse', () => {
  assert.throws(() => m.normalize({ x: 1 }));
  const s = m.normalize({ teams: [{ id: 't', name: 'T' }], people: [
    { id: 'p', name: 'P', teamId: 't', managerId: 'q', photo: 'https://x/y.png' },
    { id: 'q', name: 'Q', teamId: 'absent', managerId: 'p' }] });
  assert.equal(s.people[0].photo, ''); assert.deepEqual(s.people[0].actions, []);
  assert.equal(s.people[1].teamId, 't');
  assert.equal(m.teamTree(s, 't').length, 1);
});
test('ce que je connais et ce qui reste à découvrir', () => {
  const { s, a } = base();
  const on = (d = T) => m.facets(a, d).filter((f) => f.on).map((f) => f.key);
  assert.equal(m.facets(a, T).length, 8); assert.deepEqual(on(), []);
  a.education.push({ id: '1', title: '', place: '', year: '' }); assert.deepEqual(on(), []);
  a.education[0].title = 'Bac+3'; a.wish = '  '; assert.deepEqual(on(), ['education']);
  const k = m.addSkill(s, 'SAP'); a.skills[k.id] = 1; a.wish = 'Encadrer';
  const x = m.addAction(a, 'Aider', ''); m.addExchange(a, T, 'ok');
  assert.deepEqual(on(), ['education', 'skills', 'wish', 'action', 'exchange']);
  m.toggleAction(a, x.id); assert.ok(!on().includes('action'));
  assert.ok(!on('2027-02-23').includes('exchange'));
});
