// Règles de l'app. Aucune dépendance au navigateur.
export const LEVELS = ['', 'Débute', 'Avec aide', 'Autonome', 'Peut former'];
export const EXCHANGE_DAYS = 60;
export const BACKUP_DAYS = 14;
export const MAX_OPEN = 3;

export const uid = () => crypto.randomUUID();
const day = (d) => { const [y, m, j] = d.split('-').map(Number); return Date.UTC(y, m - 1, j) / 864e5; };
export const daysBetween = (a, b) => day(b) - day(a);
export const byId = (list, id) => list.find((x) => x.id === id);

export const emptyState = () => ({ teams: [], skills: [], people: [], lastBackup: '' });

function required(name, message) {
  const clean = (name || '').trim();
  if (!clean) throw new Error(message);
  return clean;
}

export function addTeam(s, name) {
  const team = { id: uid(), name: required(name, "Donne un nom à l'équipe.") };
  s.teams.push(team);
  return team;
}

export function removeTeam(s, id) {
  if (s.people.some((p) => p.teamId === id)) throw new Error("Cette équipe contient encore des personnes. Déplace-les d'abord.");
  s.teams = s.teams.filter((t) => t.id !== id);
}

const blankPerson = () => ({
  id: uid(), name: '', teamId: '', managerId: null, role: '', startDate: '', photo: '', avatar: '',
  education: [], experience: [], languages: [], skills: {}, strengths: '', wish: '', toDevelop: '',
  actions: [], exchanges: [], draft: '', createdAt: '',
});

export function addPerson(s, { name, teamId, managerId = null }, today) {
  const clean = required(name, 'Le nom est obligatoire.');
  if (!byId(s.teams, teamId)) throw new Error('Choisis une équipe.');
  const p = { ...blankPerson(), name: clean, teamId, createdAt: today };
  s.people.push(p);
  if (managerId) setManager(s, p.id, managerId);
  return p;
}

export function isUnder(s, id, ancestorId) {
  for (let p = byId(s.people, id), n = 0; p && n <= s.people.length; p = byId(s.people, p.managerId), n++) {
    if (p.id === ancestorId) return true;
  }
  return false;
}

export function setManager(s, id, managerId) {
  if (managerId && isUnder(s, managerId, id)) throw new Error('Impossible : cette personne est déjà plus bas dans la hiérarchie.');
  byId(s.people, id).managerId = managerId || null;
}

export function removePerson(s, id) {
  const gone = byId(s.people, id);
  if (!gone) return;
  for (const p of s.people) if (p.managerId === id) p.managerId = gone.managerId;
  s.people = s.people.filter((p) => p.id !== id);
}

export function teamTree(s, teamId) {
  const members = s.people.filter((p) => p.teamId === teamId).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const branch = (p) => ({ person: p, children: members.filter((c) => c.managerId === p.id).map(branch) });
  return members.filter((p) => !byId(members, p.managerId)).map(branch);
}

export const openActions = (p) => p.actions.filter((a) => !a.done);
const checkOpen = (p) => {
  if (openActions(p).length >= MAX_OPEN) throw new Error('3 actions ouvertes au maximum. Termines-en une avant.');
};

export function addAction(p, text, due) {
  const clean = required(text, "Décris l'action.");
  checkOpen(p);
  const a = { id: uid(), text: clean, due: due || '', done: false };
  p.actions.push(a);
  return a;
}

export function toggleAction(p, id) {
  const a = byId(p.actions, id);
  if (a.done) checkOpen(p);
  a.done = !a.done;
}

export function addExchange(p, date, text) {
  const e = { id: uid(), date, text: required(text, "Écris un mot sur l'échange.") };
  p.exchanges.push(e);
  p.exchanges.sort((a, b) => b.date.localeCompare(a.date));
  return e;
}

export const lastContact = (p) => p.exchanges.reduce((m, e) => (e.date > m ? e.date : m), '');
export function needsExchange(p, today) {
  const ref = lastContact(p) || p.createdAt;
  return !!ref && daysBetween(ref, today) >= EXCHANGE_DAYS;
}

export function backupDue(s, today) {
  if (!s.people.length) return false;
  const first = s.people.map((p) => p.createdAt).filter(Boolean).sort()[0] || today;
  return daysBetween(s.lastBackup || first, today) >= BACKUP_DAYS;
}

export function addSkill(s, name) {
  const clean = required(name, 'Donne un nom à la compétence.');
  if (s.skills.some((k) => k.name.toLowerCase() === clean.toLowerCase())) throw new Error('Cette compétence existe déjà.');
  const k = { id: uid(), name: clean };
  s.skills.push(k);
  return k;
}

export function removeSkill(s, id) {
  s.skills = s.skills.filter((k) => k.id !== id);
  for (const p of s.people) delete p.skills[id];
}

// Remet en ordre un état venant d'une sauvegarde.
const str = (v) => (typeof v === 'string' ? v : '');
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const rows = (v, keys) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object')
  .map((x) => ({ id: str(x.id) || uid(), ...Object.fromEntries(keys.map((k) => [k, str(x[k])])) }));

export function normalize(raw) {
  if (!raw || !Array.isArray(raw.teams) || !Array.isArray(raw.people)) throw new Error('Sauvegarde illisible.');
  const s = { teams: rows(raw.teams, ['name']), skills: rows(raw.skills, ['name']), people: [], lastBackup: date(raw.lastBackup) };
  if (raw.people.length && !s.teams.length) addTeam(s, 'Mon équipe');
  for (const r of raw.people) {
    if (!r || typeof r !== 'object') continue;
    const p = blankPerson();
    for (const k of ['name', 'role', 'strengths', 'wish', 'toDevelop', 'draft']) p[k] = str(r[k]);
    p.id = str(r.id) || p.id;
    p.name = p.name || 'Sans nom';
    p.teamId = byId(s.teams, r.teamId) ? r.teamId : s.teams[0].id;
    p.startDate = date(r.startDate);
    p.createdAt = date(r.createdAt);
    p.photo = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(r.photo) ? r.photo : '';
    p.avatar = /^\d{1,2}$/.test(r.avatar) ? r.avatar : '';
    p.education = rows(r.education, ['title', 'place', 'year']);
    p.experience = rows(r.experience, ['role', 'company', 'from', 'to']);
    p.languages = rows(r.languages, ['name', 'level']);
    p.exchanges = rows(r.exchanges, ['date', 'text']).filter((e) => date(e.date));
    p.actions = rows(r.actions, ['text', 'due']).map((a) => ({ ...a, due: date(a.due), done: !!byId(r.actions, a.id)?.done }));
    for (const k of s.skills) { const n = r.skills?.[k.id]; if ([1, 2, 3, 4].includes(n)) p.skills[k.id] = n; }
    s.people.push(p);
  }
  for (const p of s.people) {
    const wanted = raw.people.find((r) => r?.id === p.id)?.managerId;
    if (byId(s.people, wanted) && !isUnder(s, wanted, p.id)) p.managerId = wanted;
  }
  return s;
}

// Ce que je connais de la personne : sert à la ligne « Encore à découvrir ». Ce n'est pas une note.
export function facets(p, today) {
  const filled = (list, ...keys) => list.some((x) => keys.some((k) => x[k].trim()));
  return [
    ['education', 'Études', 'past', filled(p.education, 'title', 'place')],
    ['experience', 'Expérience', 'past', filled(p.experience, 'role', 'company')],
    ['languages', 'Langues', 'past', filled(p.languages, 'name')],
    ['skills', 'Compétences', 'now', Object.keys(p.skills).length > 0],
    ['strengths', 'Points forts', 'now', !!p.strengths.trim()],
    ['wish', 'Souhait', 'next', !!p.wish.trim()],
    ['action', 'Mon aide', 'next', openActions(p).length > 0],
    ['exchange', 'Échange', 'next', !!lastContact(p) && !needsExchange(p, today)],
  ].map(([key, label, group, on]) => ({ key, label, group, on }));
}
