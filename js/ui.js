import * as M from './model.js';
import * as C from './crypto.js';
import * as store from './store.js';
import { FACES, faceSvg } from './faces.js';

const LOCK_MS = 120000;
const $ = (q, r = document) => r.querySelector(q);
const app = $('#app'), dlg = $('#dlg'), veil = $('#veil');
let state = null, vault = null, record = null;
let search = '', skillTeam = '';
let selected = '';
let zoom = 1, chartX = null, auto = true; // auto : le zoom suit la taille de l'arbre
const folded = new Set();

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const frDate = (d) => (d ? new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const ago = (d) => { const n = M.daysBetween(d, today()); return n <= 0 ? "aujourd'hui" : n === 1 ? 'hier' : n < 60 ? `il y a ${n} jours` : `il y a ${Math.floor(n / 30)} mois`; };
const initials = (n) => n.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
const inside = (p) => (p.photo ? `<img src="${esc(p.photo)}" alt="">` : faceSvg(p.avatar) || `<span aria-hidden="true">${esc(initials(p.name))}</span>`);
const pic = (p, size = '') => `<span class="pic ${size}">${inside(p)}</span>`;
const meter = (n, label = '') => `<span class="meter" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
const LOGO = '<svg class="logo" viewBox="0 0 100 78" aria-hidden="true"><path d="M50 26C50 48 18 36 18 56M50 26V56M50 26C50 48 82 36 82 56" fill="none" stroke="#5fd4ff" stroke-width="2.4"/><circle cx="50" cy="15" r="13" fill="#5fd4ff"/><g fill="#152232" stroke="#5fd4ff" stroke-width="2.4"><circle cx="18" cy="65" r="9.500"/><circle cx="50" cy="65" r="9.500"/><circle cx="82" cy="65" r="9.500"/></g></svg>';
function years(p) { const y = p.experience.map((e) => +e.from).filter((n) => n > 1950); return y.length ? new Date().getFullYear() - Math.min(...y) : 0; }
function stats(p) {
  const y = years(p), l = p.languages.filter((x) => x.name.trim()).length, k = Object.keys(p.skills).length;
  const one = (n, word) => (n ? `<p><b>${n}</b>${word}${n > 1 ? 's' : ''}</p>` : '');
  const html = (y ? `<p><b>${y} an${y > 1 ? 's' : ''}</b>d'expérience</p>` : '') + one(l, 'langue') + one(k, 'compétence');
  return html && `<div class="stats">${html}</div>`;
}
const opts = (list, sel, none) => (none ? `<option value="">${none}</option>` : '') + list.map((x) => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
const sorted = (l) => [...l].sort((a, b) => a.name.localeCompare(b.name, 'fr'));

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3500); }

/* ---------- enregistrement automatique ---------- */
let dirty = false, pumping = null, timer;
async function pump() {
  try {
    while (dirty) { dirty = false; const r = await C.seal(vault, state); await store.save(r); record = r; }
  } catch (e) { dirty = true; toast("Enregistrement impossible. Vérifie l'espace libre de ton iPhone."); throw e; }
}
function flush() { clearTimeout(timer); pumping ??= pump().finally(() => { pumping = null; }); return pumping; }
function changed(delay = 0) { dirty = true; clearTimeout(timer); timer = setTimeout(() => flush().catch(() => {}), delay); }
async function settle() { if (pumping) await pumping; if (dirty) await flush(); }

/* ---------- dialogues ---------- */
function ask({ title, body = '', ok = 'Valider', bad = false, run = () => true }) {
  return new Promise((done) => {
    dlg.innerHTML = `<form><h2>${esc(title)}</h2>${body}<p class="err" role="alert"></p><div class="bar"><button type="button" class="ghost" data-cancel>Annuler</button><button class="${bad ? 'bad' : 'main'}">${esc(ok)}</button></div></form>`;
    const end = (v) => { dlg.onclose = null; dlg.close(); dlg.innerHTML = ''; done(v); };
    $('[data-cancel]', dlg).onclick = () => end(null);
    dlg.onclose = () => { dlg.innerHTML = ''; done(null); };
    $('form', dlg).onsubmit = async (e) => {
      e.preventDefault();
      const b = $('button:not([type])', dlg); b.disabled = true;
      try { end(await run(Object.fromEntries(new FormData(e.target))) ?? true); } catch (x) { $('.err', dlg).textContent = x.message; b.disabled = false; }
    };
    dlg.showModal();
  });
}
const sure = (title, text, ok = 'Supprimer') => ask({ title, body: `<p>${esc(text)}</p>`, ok, bad: true });

/* ---------- accès ---------- */
const gate = (html) => {
  document.body.className = 'onblue';
  app.innerHTML = `<main class="gate">${LOGO}${html}</main>`;
};
const codeField = (name, label, kind) => `<label>${label}<input type="password" name="${name}" autocomplete="${kind}" required></label>`;

function installScreen() {
  gate(`<h1>Installe d'abord l'app</h1><p>Tes fiches seront gardées dans l'app installée, pas dans Safari.</p>
  <ol class="steps"><li>Touche le bouton <b>Partager</b> de Safari.</li><li>Choisis <b>Sur l'écran d'accueil</b>.</li><li>Ouvre <b>Mon Équipe</b> depuis son icône.</li></ol>`);
}
function setupScreen() {
  gate(`<h1>Mon Équipe</h1><p>Choisis un code d'au moins ${C.MIN_CODE} caractères. Il protège toutes tes fiches.</p>
  <form id="setup">${codeField('a', "Code d'accès", 'new-password')}${codeField('b', 'Répète le code', 'new-password')}
  <p class="notice">Un code oublié ne peut pas être récupéré. Garde-le en lieu sûr.</p><p class="err" role="alert"></p>
  <button class="main">Créer mon espace</button><button type="button" class="ghost" data-do="restore">J'ai déjà une sauvegarde</button></form>`);
  submit('#setup', async (f) => {
    if (f.a !== f.b) throw new Error('Les deux codes sont différents.');
    const v = await C.createVault(f.a), s = M.emptyState();
    M.addTeam(s, 'Mon équipe');
    const r = await C.seal(v, s); await store.save(r);
    navigator.storage?.persist?.();
    enter(v, s, r);
  });
}
function lockScreen() {
  gate(`<h1>Mon Équipe</h1><form id="unlock">${codeField('a', "Code d'accès", 'current-password')}<p class="err" role="alert"></p>
  <button class="main">Ouvrir</button><button type="button" class="ghost" data-do="forgot">Code oublié</button></form>`);
  submit('#unlock', async (f) => {
    const v = await C.openVault(record, f.a);
    let s; try { s = await C.unseal(v, record); } catch { throw new Error('Code incorrect.'); }
    enter(v, M.normalize(s), record);
  });
}
function submit(sel, fn) {
  $(sel).onsubmit = async (e) => {
    e.preventDefault(); const b = $('button.main', e.target), label = b.textContent; b.disabled = true; b.textContent = 'Un instant…';
    try { await fn(Object.fromEntries(new FormData(e.target))); } catch (x) { $('.err', e.target).textContent = x.message; b.disabled = false; b.textContent = label; }
  };
}
function enter(v, s, r) { vault = v; state = s; record = r; dirty = false; auto = true; chartX = null; bloom = true; render(); }
async function lock() {
  if (!state) return;
  await settle();
  if (dlg.open) dlg.close();
  state = vault = null; search = ''; auto = true; chartX = null; folded.clear();
  lockScreen();
}

/* ---------- écrans ---------- */
const route = () => { const [, view = 'org', id] = location.hash.split('/'); return { view: view || 'org', id }; };
const go = (h) => { if (location.hash === h) render(); else location.hash = h; };
const nav = (cur) => `<nav>${[['org', 'Équipe'], ['skills', 'Compétences'], ['settings', 'Réglages']].map(([k, t]) => `<button data-go="#/${k}" ${k === cur ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</nav>`;

const page = (top, body, tab, cls = '') => { document.body.className = cls; app.innerHTML = `<header class="top">${top}</header><main>${body}</main>${nav(tab)}`; };
let bloom = false;

function render(keep = false) {
  if (!state) return;
  const y = scrollY, { view, id } = route(), p = M.byId(state.people, id);
  if (view === 'person' && p) person(p); else if (view === 'edit' && p) edit(p);
  else if (view === 'skills') skills(); else if (view === 'settings') settings(); else org();
  scrollTo(0, keep ? y : 0);
}

const nodeBtn = (p) => `<button class="node ${p.id === selected ? 'sel' : ''}" data-do="peek" data-id="${esc(p.id)}">${pic(p, search ? 'small' : '')}<span class="txt"><span class="name">${esc(p.name)}</span><span class="soft">${esc(p.role || 'Poste à compléter')}</span></span>${M.needsExchange(p, today()) ? '<span class="due">À voir</span>' : ''}</button>`;
const count = (n) => n.children.reduce((t, c) => t + 1 + count(c), 0);
function branch(n) {
  const { id, name } = n.person, shut = folded.has(id), k = count(n);
  return `<li>${nodeBtn(n.person)}${k ? `<button class="fold" data-do="fold" data-id="${esc(id)}" aria-expanded="${!shut}" aria-label="${shut ? 'Déplier' : 'Replier'} l'équipe de ${esc(name)}">${shut ? `+${k}` : '−'}</button>` : ''}${k && !shut ? `<ul>${n.children.map(branch).join('')}</ul>` : ''}</li>`;
}
/* zoom et déplacement de l'organigramme */
const fitZoom = () => { const c = $('#canvas'); c.style.zoom = 1; const z = Math.min(1, $('#chart').clientWidth / c.scrollWidth); return Math.max(0.3, z); };
function setZoom(z) {
  auto = false;
  const box = $('#chart'), c = $('#canvas'), old = zoom, mid = (box.scrollLeft + box.clientWidth / 2) / old;
  zoom = Math.min(1.6, Math.max(0.3, z)); c.style.zoom = zoom; box.scrollLeft = mid * zoom - box.clientWidth / 2;
}
function bindChart() {
  const box = $('#chart'), c = $('#canvas');
  if (!box) return;
  if (auto) zoom = Math.max(0.62, fitZoom());
  c.style.zoom = zoom;
  box.scrollLeft = chartX ?? (c.getBoundingClientRect().width - box.clientWidth) / 2;
  box.onscroll = () => { chartX = box.scrollLeft; };
  let from = 0, base = 1;
  const gap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  box.ontouchstart = (e) => { if (e.touches.length === 2) { from = gap(e.touches); base = zoom; } };
  box.addEventListener('touchmove', (e) => { if (e.touches.length === 2 && from) { e.preventDefault(); setZoom(base * gap(e.touches) / from); } }, { passive: false });
  box.ontouchend = () => { from = 0; };
}
function orgList() {
  const q = search.trim().toLocaleLowerCase('fr');
  if (q) {
    const hit = sorted(state.people.filter((p) => p.name.toLocaleLowerCase('fr').includes(q)));
    return hit.length ? `<div>${hit.map(nodeBtn).join('')}</div>` : `<p class="soft">Personne ne correspond à « ${esc(search)} ».</p>`;
  }
  const teams = state.teams.map((t) => { const tree = M.teamTree(state, t.id); return `<section><h2>${esc(t.name)}</h2>${tree.length ? `<ul class="tree">${tree.map(branch).join('')}</ul>` : '<p class="soft">Aucune personne pour le moment.</p>'}</section>`; }).join('');
  const n = state.people.filter((p) => M.needsExchange(p, today())).length;
  return `<div class="tools"><span class="soft">${n ? `${n} personne${n > 1 ? 's' : ''} à voir` : ''}</span><button data-do="zoomOut" aria-label="Réduire">−</button><button data-do="zoomFit">Tout voir</button><button data-do="zoomIn" aria-label="Agrandir">+</button></div><div id="chart"><div id="canvas">${teams}</div></div>`;
}
function org() {
  page(`<div class="bar"><h1>Mon équipe</h1><button data-do="addPerson">Ajouter</button></div>
  <input type="search" id="q" class="find" placeholder="Chercher un nom" aria-label="Chercher un nom" value="${esc(search)}">`,
  `${M.backupDue(state, today()) ? '<div class="notice"><span>Pense à sauvegarder tes fiches.</span><button class="main" data-do="backup">Sauvegarder</button></div>' : ''}
  ${state.people.length ? '' : `<p>Ajoute une première personne. Elle apparaîtra ici, et tu relieras les suivantes à leur responsable.</p>`}
  <div id="list">${orgList()}</div>`, 'org', `onblue${bloom ? ' bloom' : ''}`);
  bloom = false;
  $('#q').oninput = (e) => { search = e.target.value; $('#list').innerHTML = orgList(); bindChart(); };
  bindChart();
}

const block = (title, html) => (html ? `<div><h3>${title}</h3>${html}</div>` : '');
const text = (t) => (t ? `<p class="pre">${esc(t)}</p>` : '');
const join = (...a) => a.filter(Boolean).map(esc).join(' · ');
function person(p) {
  const boss = M.byId(state.people, p.managerId), last = M.lastContact(p);
  const lines = (l) => (l.length ? `<ul class="line">${l.join('')}</ul>` : '');
  const past = block('Formation', lines([...p.education].sort((a, b) => b.year.localeCompare(a.year)).map((e) => `<li><b>${esc(e.title || 'Formation')}</b><br><span class="soft">${join(e.place, e.year)}</span></li>`)))
    + block('Expérience', lines([...p.experience].sort((a, b) => b.from.localeCompare(a.from)).map((e) => `<li><b>${esc(e.role || 'Poste')}</b><br><span class="soft">${join(e.company, e.from && `${e.from} à ${e.to || "aujourd'hui"}`)}</span></li>`)))
    + block('Langues', text(p.languages.filter((l) => l.name).map((l) => l.name + (l.level ? ` (${l.level})` : '')).join(', ')));
  const now = block('Compétences', state.skills.filter((k) => p.skills[k.id]).map((k) => `<p class="lvl"><span>${esc(k.name)}<br><span class="soft">${M.LEVELS[p.skills[k.id]]}</span></span>${meter(p.skills[k.id])}</p>`).join('')) + block('Points forts', text(p.strengths));
  const next = block('Son souhait', p.wish && `<p class="wishq pre">${esc(p.wish)}</p>`) + block('À développer', text(p.toDevelop));
  const sect = (cls, title, html, empty) => `<section class="sect ${cls}"><h2>${title}</h2>${html || `<p class="soft">${empty}</p>`}</section>`;
  const acts = [...p.actions].sort((a, b) => a.done - b.done || (a.due || '9').localeCompare(b.due || '9'));
  page(`<div class="hero cover"><div class="bar"><button class="quiet" data-go="#/org">Équipe</button><button data-go="#/edit/${esc(p.id)}">Modifier</button></div>
  ${pic(p)}<div class="id"><h1>${esc(p.name)}</h1><p>${esc(p.role)}</p><p>${[p.startDate && `Depuis le ${frDate(p.startDate)}`, boss && `Responsable : ${esc(boss.name)}`].filter(Boolean).join('<br>')}</p></div></div>`,
  `${stats(p)}
  <section class="stack"><div class="bar"><h2>Ce que je fais pour l'aider</h2><button data-do="addAction" data-id="${esc(p.id)}">Ajouter</button></div>
  ${acts.length ? `<div>${acts.map((a) => `<label class="act ${a.done ? 'done' : ''}"><input type="checkbox" data-toggle="${esc(a.id)}" ${a.done ? 'checked' : ''}><span>${esc(a.text)}${a.due ? `<br><small class="${!a.done && a.due < today() ? 'late' : 'soft'}">${!a.done && a.due < today() ? 'En retard, prévu le' : 'Pour le'} ${frDate(a.due)}</small>` : ''}</span></label>`).join('')}</div>` : '<p class="soft">Choisis 1 à 3 actions concrètes pour cette personne.</p>'}</section>
  <section class="stack"><h2>Échanges</h2><p class="${M.needsExchange(p, today()) ? 'due' : 'soft'}">${last ? `Dernier échange ${ago(last)}` : 'Aucun échange noté'}</p>
  <label>Noter l'échange du jour<textarea data-f="draft">${esc(p.draft)}</textarea></label><button data-do="addExchange" data-id="${esc(p.id)}">Enregistrer l'échange</button>
  ${p.exchanges.length ? `<ul class="line">${p.exchanges.map((e) => `<li><span class="soft">${frDate(e.date)}</span><p class="pre">${esc(e.text)}</p></li>`).join('')}</ul>` : ''}</section>
  <div class="bands">${sect('past', 'Son parcours', past, 'Ajoute sa formation et son parcours avec « Modifier ».')}
  ${sect('now', 'Aujourd\'hui', now, 'Ajoute ses compétences et ses points forts avec « Modifier ».')}
  ${sect('next', 'Son avenir', next, 'Demande-lui son souhait lors du prochain échange.')}</div>`, 'org');
}

const inp = (path, value, label, more = '', cls = '') => `<label class="${cls}">${label}<input data-f="${path}" value="${esc(value)}" ${more}></label>`;
const area = (path, value, label) => `<label>${label}<textarea data-f="${path}">${esc(value)}</textarea></label>`;
const LISTS = {
  education: ['Formation', 'Ajouter une formation', (r, f) => inp(f('title'), r.title, 'Diplôme', '', 'wide') + inp(f('place'), r.place, 'École') + inp(f('year'), r.year, 'Année', 'inputmode="numeric" maxlength="4"'), { title: '', place: '', year: '' }],
  experience: ['Expérience', 'Ajouter une expérience', (r, f) => inp(f('role'), r.role, 'Poste', '', 'wide') + inp(f('company'), r.company, 'Entreprise', '', 'wide') + inp(f('from'), r.from, 'Début (année)', 'inputmode="numeric" maxlength="4"') + inp(f('to'), r.to, 'Fin (vide si actuel)', 'inputmode="numeric" maxlength="4"'), { role: '', company: '', from: '', to: '' }],
  languages: ['Langues', 'Ajouter une langue', (r, f) => inp(f('name'), r.name, 'Langue') + inp(f('level'), r.level, 'Niveau'), { name: '', level: '' }],
  actions: ['Actions', '', (r, f) => inp(f('text'), r.text, 'Action', 'data-req', 'wide') + inp(f('due'), r.due, 'Date', 'type="date"', 'wide')],
  exchanges: ['Échanges', '', (r, f) => inp(f('date'), r.date, 'Date', 'type="date" data-req', 'wide') + `<label class="wide">Texte<textarea data-f="${f('text')}" data-req>${esc(r.text)}</textarea></label>`],
};
function edit(p) {
  const list = (key) => {
    const [title, add, row] = LISTS[key];
    if (!add && !p[key].length) return '';
    return `<section class="stack"><h2>${title}</h2>${p[key].map((r) => `<div class="row edit-row"><div class="f">${row(r, (k) => `${key}.${esc(r.id)}.${k}`)}</div><button class="x" data-do="delRow" data-list="${key}" data-row="${esc(r.id)}" aria-label="Supprimer cette ligne">✕</button></div>`).join('')}${add ? `<button data-do="addRow" data-list="${key}">${add}</button>` : ''}</section>`;
  };
  const bosses = sorted(state.people.filter((x) => !M.isUnder(state, x.id, p.id)));
  page(`<div class="bar"><h1>Modifier</h1><button data-go="#/person/${esc(p.id)}">Terminé</button></div><p>Tout est enregistré au fur et à mesure.</p>`,
  `<section class="stack"><div class="who">${pic(p)}<div><button data-do="photo">${p.photo ? 'Changer la photo' : 'Ajouter une photo'}</button>${p.photo ? '<button class="bad" data-do="delPhoto">Retirer la photo</button>' : '<button data-do="face">Choisir un visage</button>'}<input type="file" id="photo" accept="image/*" hidden></div></div>
  ${inp('name', p.name, 'Nom', 'data-req')}${inp('role', p.role, 'Poste')}${inp('startDate', p.startDate, "Date d'arrivée", 'type="date"')}
  <label>Équipe<select data-f="teamId">${opts(state.teams, p.teamId)}</select></label><label>Responsable<select data-boss>${opts(bosses, p.managerId, 'Aucun')}</select></label></section>
  ${list('education')}${list('experience')}${list('languages')}
  <section class="stack"><h2>Compétences</h2>${state.skills.map((k) => `<label>${esc(k.name)}<select data-skill="${esc(k.id)}"><option value="0">Non évaluée</option>${[1, 2, 3, 4].map((n) => `<option value="${n}" ${p.skills[k.id] === n ? 'selected' : ''}>${n}. ${M.LEVELS[n]}</option>`).join('')}</select></label>`).join('')}<button data-do="addSkill">Ajouter une compétence</button></section>
  <section class="stack"><h2>Forces et avenir</h2>${area('strengths', p.strengths, 'Points forts')}${area('wish', p.wish, 'Son souhait')}${area('toDevelop', p.toDevelop, 'À développer')}</section>
  ${list('actions')}${list('exchanges')}<button class="bad" data-do="delPerson">Supprimer cette fiche</button>`, 'org');
}

function skills() {
  if (!M.byId(state.teams, skillTeam)) skillTeam = '';
  const people = sorted(state.people.filter((p) => !skillTeam || p.teamId === skillTeam)), ks = state.skills;
  const names = (l) => l.map((p) => esc(p.name)).join(', ');
  const help = ks.map((k) => { const t = people.filter((p) => p.skills[k.id] === 4), l = people.filter((p) => [1, 2].includes(p.skills[k.id])); return l.length ? `<p><b>${esc(k.name)}</b><br>${t.length ? `${names(t)} peut accompagner ${names(l)}`.replace(' peut ', t.length > 1 ? ' peuvent ' : ' peut ') : `<span class="soft">Personne ne peut encore former ${names(l)}</span>`}</p>` : ''; }).join('');
  page('<h1>Compétences</h1><p>Quatre barres : la personne peut former les autres.</p>', `${state.teams.length > 1 ? `<label>Équipe<select id="st">${opts(state.teams, skillTeam, 'Toutes les équipes')}</select></label>` : ''}
  ${ks.length && people.length ? `<div class="scroll" tabindex="0" role="region" aria-label="Tableau des compétences"><table><thead><tr><th>Personne</th>${ks.map((k) => `<th>${esc(k.name)}</th>`).join('')}</tr></thead><tbody>${people.map((p) => `<tr><th><button data-go="#/person/${esc(p.id)}">${esc(p.name)}</button></th>${ks.map((k) => { const n = p.skills[k.id]; return `<td>${n ? meter(n, M.LEVELS[n]) : '<span class="soft" aria-label="Non évaluée">–</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="levels">${[1, 2, 3, 4].map((n) => `<span>${meter(n)}${M.LEVELS[n]}</span>`).join('')}</div>${help ? `<section class="stack"><h2>Qui peut former qui</h2>${help}</section>` : ''}`
    : `<p class="soft">${people.length ? 'Ajoute une première compétence, puis évalue-la dans chaque fiche.' : "Ajoute d'abord des personnes dans l'onglet Équipe."}</p>`}
  <button data-do="addSkill">Ajouter une compétence</button>`, 'skills');
  if ($('#st')) $('#st').onchange = (e) => { skillTeam = e.target.value; render(true); };
}

function settings() {
  const names = (key, del) => state[key].map((x) => `<div class="row"><input data-named="${key}" data-id="${esc(x.id)}" value="${esc(x.name)}" aria-label="Nom"><button class="x" data-do="${del}" data-id="${esc(x.id)}" aria-label="Supprimer ${esc(x.name)}">✕</button></div>`).join('');
  page('<h1>Réglages</h1>', `  <section class="stack"><h2>Sauvegarde</h2><p class="soft">${state.lastBackup ? `Dernière sauvegarde ${ago(state.lastBackup)}.` : 'Aucune sauvegarde pour le moment.'} Le fichier est chiffré avec ton code actuel.</p><button class="main" data-do="backup">Sauvegarder maintenant</button><button data-do="restore">Restaurer une sauvegarde</button></section>
  <section class="stack"><h2>Équipes</h2>${names('teams', 'delTeam')}<button data-do="addTeam">Ajouter une équipe</button></section>
  <section class="stack"><h2>Compétences</h2>${names('skills', 'delSkill')}<button data-do="addSkill">Ajouter une compétence</button></section>
  <section class="stack"><h2>Accès</h2><button data-do="lock">Verrouiller maintenant</button><button data-do="newCode">Changer de code</button><button class="bad" data-do="erase">Effacer toutes les fiches</button></section>
  <p class="soft">Supprimer l'icône de l'écran d'accueil peut effacer les fiches. Fais une sauvegarde avant.</p>`, 'settings');
}

/* ---------- aperçu au toucher ---------- */
function peek(p) {
  const last = M.lastContact(p), boss = M.byId(state.people, p.managerId);
  const edu = p.education.filter((e) => e.title || e.place).sort((a, b) => b.year.localeCompare(a.year))[0];
  const jobs = [...p.experience].sort((a, b) => b.from.localeCompare(a.from)).slice(0, 2).map((e) => join(e.role, e.company)).join('<br>');
  const top = state.skills.filter((k) => p.skills[k.id]).sort((a, b) => p.skills[b.id] - p.skills[a.id]).slice(0, 4);
  const act = M.openActions(p).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))[0];
  const html = {
    education: () => join(edu.title || edu.place, edu.title && edu.place, edu.year),
    experience: () => jobs,
    languages: () => esc(p.languages.filter((l) => l.name).map((l) => l.name).join(', ')),
    skills: () => top.map((k) => `<span class="lvl">${esc(k.name)}${meter(p.skills[k.id], M.LEVELS[p.skills[k.id]])}</span>`).join(''),
    strengths: () => esc(p.strengths), wish: () => esc(p.wish),
    action: () => `${esc(act.text)}${act.due ? `<br><span class="soft">Pour le ${frDate(act.due)}</span>` : ''}`,
    exchange: () => `Dernier ${ago(last)}`,
  };
  const all = M.facets(p, today()), miss = all.filter((f) => !f.on);
  dlg.className = 'sheet';
  const shown = all.filter((f) => f.on && !['skills', 'wish'].includes(f.key)), on = (k) => all.some((f) => f.key === k && f.on);
  dlg.innerHTML = `<div class="cover">${pic(p)}<div class="id"><h1>${esc(p.name)}</h1><p>${esc(p.role)}</p>${boss ? `<p class="soft">Responsable : ${esc(boss.name)}</p>` : ''}</div></div>
  <div class="in">${on('wish') ? `<div><h3>Son souhait</h3><p class="wishq">${html.wish()}</p></div>` : ''}${stats(p)}${top.length ? `<div>${html.skills()}</div>` : ''}
  ${shown.length ? `<dl class="facts">${shown.map((f) => `<div class="fact"><dt>${f.label}</dt><dd>${html[f.key]()}</dd></div>`).join('')}</dl>` : ''}
  ${miss.length ? `<p><b>Encore à découvrir</b><br><span class="soft">${miss.map((f) => (f.key === 'exchange' && last ? `Échange (dernier ${ago(last)})` : f.label)).join(', ')}</span></p>` : ''}</div>
  <div class="two"><button data-close>Fermer</button><button class="main" data-full>Fiche complète</button></div>`;
  selected = p.id;
  app.querySelectorAll('.node').forEach((n) => n.classList.toggle('sel', n.dataset.id === p.id));
  const end = () => { dlg.onclose = dlg.onclick = null; if (dlg.open) dlg.close(); dlg.className = ''; dlg.innerHTML = ''; };
  dlg.onclose = end;
  dlg.onclick = (e) => { if (e.target === dlg || e.target.closest('[data-close]')) end(); else if (e.target.closest('[data-full]')) { end(); go(`#/person/${p.id}`); } };
  dlg.showModal(); dlg.scrollTop = 0;
}

/* ---------- actions ---------- */
const current = () => M.byId(state.people, route().id);
const nameDialog = (title, label, run) => ask({ title, body: `<label>${label}<input name="name" autocomplete="off"></label>`, ok: 'Ajouter', run });

async function backup() {
  await settle();
  const file = (type, ext) => new File([JSON.stringify(record)], `mon-equipe-${today()}.${ext}`, { type });
  const f = [file('application/json', 'json'), file('text/plain', 'txt')].find((x) => navigator.canShare?.({ files: [x] }));
  if (f) {
    try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') toast('Partage impossible. Réessaie.'); return; }
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(file('application/json', 'json')); a.download = `mon-equipe-${today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  if (!state) return;
  state.lastBackup = today(); changed(); render(true); toast('Sauvegarde créée.');
}
function restore() {
  const has = state?.people.length;
  return ask({ title: 'Restaurer une sauvegarde', ok: 'Restaurer', bad: !!has,
    body: `${has ? '<p class="notice">Les fiches actuelles seront remplacées par celles du fichier.</p>' : ''}<label>Fichier de sauvegarde<input type="file" name="file" required></label>${codeField('code', 'Code utilisé pour cette sauvegarde', 'current-password')}<p class="soft">Ce code deviendra ton code d'accès.</p>`,
    run: async (f) => {
      const r = C.parseBackup(await f.file.text());
      let v, s; try { v = await C.openVault(r, f.code); s = await C.unseal(v, r); } catch { throw new Error('Code incorrect pour ce fichier.'); }
      s = M.normalize(s);
      if (state) await settle();
      await store.save(r); navigator.storage?.persist?.();
      history.replaceState(null, '', '#/org'); enter(v, s, r); toast('Fiches restaurées.');
    } });
}
async function erase() {
  const ok = await ask({ title: 'Effacer toutes les fiches', ok: 'Tout effacer', bad: true, body: '<p>Cette action est définitive. Écris EFFACER pour confirmer.</p><label>Confirmation<input name="t" autocomplete="off"></label>',
    run: async (f) => { if (f.t.trim().toUpperCase() !== 'EFFACER') throw new Error('Écris EFFACER pour confirmer.'); if (state) await settle(); await store.wipe(); } });
  if (ok) { state = vault = record = null; history.replaceState(null, '', '#/org'); setupScreen(); }
}
function readPhoto(file) {
  return new Promise((ok, ko) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Cette image n'a pas pu être lue.")); };
    img.onload = () => {
      const c = document.createElement('canvas'), n = 560, m = Math.min(img.width, img.height); c.width = c.height = n;
      c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, n, n);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.8));
    };
    img.src = url;
  });
}

const DO = {
  peek: (b) => peek(M.byId(state.people, b.dataset.id)),
  fold(b) {
    const { id } = b.dataset, x = b.getBoundingClientRect().left;
    if (!folded.delete(id)) folded.add(id);
    render(true);
    const n = $(`.fold[data-id="${CSS.escape(id)}"]`); $('#chart').scrollLeft += n.getBoundingClientRect().left - x; n.focus({ preventScroll: true });
  },
  zoomIn: () => setZoom(zoom * 1.25), zoomOut: () => setZoom(zoom / 1.25), zoomFit() { setZoom(fitZoom()); auto = zoom >= 0.62; chartX = null; },
  async addPerson() {
    if (!state.teams.length) M.addTeam(state, 'Mon équipe');
    const p = await ask({ title: 'Nouvelle personne', ok: 'Créer la fiche',
      body: `<label>Nom<input name="name" autocomplete="off"></label><label>Équipe<select name="teamId">${opts(state.teams)}</select></label><label>Responsable<select name="managerId">${opts(sorted(state.people), '', 'Aucun')}</select></label>`,
      run: (f) => M.addPerson(state, f, today()) });
    if (p) { changed(); go(`#/edit/${p.id}`); }
  },
  async addAction(b) {
    const p = M.byId(state.people, b.dataset.id);
    if (M.openActions(p).length >= M.MAX_OPEN) return toast('3 actions ouvertes au maximum. Termines-en une avant.');
    if (await ask({ title: 'Nouvelle action', ok: 'Ajouter', body: '<label>Ce que je fais pour aider<input name="text" autocomplete="off"></label><label>Pour le (facultatif)<input type="date" name="due"></label>', run: (f) => M.addAction(p, f.text, f.due) })) { changed(); render(true); }
  },
  addExchange(b) {
    const p = M.byId(state.people, b.dataset.id);
    try { M.addExchange(p, today(), p.draft); } catch (e) { return toast(e.message); }
    p.draft = ''; changed(); render(true); toast('Échange noté.');
  },
  addRow(b) {
    const key = b.dataset.list, r = { id: M.uid(), ...LISTS[key][3] };
    current()[key].push(r); changed(); render(true);
    $(`[data-f^="${key}.${r.id}"]`)?.focus();
  },
  async delRow(b) {
    const p = current(), { list, row } = b.dataset, r = M.byId(p[list], row);
    const empty = Object.entries(r).every(([k, v]) => k === 'id' || !v);
    if (empty || await sure('Supprimer cette ligne ?', 'Elle disparaîtra de la fiche.')) { p[list] = p[list].filter((x) => x.id !== row); changed(); render(true); }
  },
  async delPerson() {
    const p = current();
    if (await sure(`Supprimer la fiche de ${p.name} ?`, 'Tout son contenu sera effacé. Les personnes sous sa responsabilité remonteront d\'un niveau.')) { M.removePerson(state, p.id); changed(); history.replaceState(null, '', '#/org'); render(); }
  },
  photo() {
    const f = $('#photo');
    f.onchange = async () => { const p = current(); if (!f.files[0]) return; try { p.photo = await readPhoto(f.files[0]); changed(); render(true); } catch (e) { toast(e.message); } };
    f.click();
  },
  async face() {
    const p = current();
    const f = await ask({ title: 'Choisir un visage', ok: 'Choisir', body: `<div class="faces">${['', ...FACES.keys()].map((i) => `<label><input type="radio" name="face" value="${i}" ${String(i) === p.avatar ? 'checked' : ''} aria-label="${i === '' ? 'Initiales' : `Visage ${i + 1}`}"><span class="pic">${i === '' ? esc(initials(p.name)) : faceSvg(i)}</span></label>`).join('')}</div>`, run: (x) => ({ v: x.face ?? '' }) });
    if (f) { p.avatar = f.v; changed(); render(true); }
  },
  async delPhoto() { const p = current(); if (await sure('Retirer la photo ?', 'La fiche affichera le visage choisi ou les initiales.', 'Retirer')) { p.photo = ''; changed(); render(true); } },
  async addTeam() { if (await nameDialog('Nouvelle équipe', "Nom de l'équipe", (f) => M.addTeam(state, f.name))) { changed(); render(true); } },
  async addSkill() { if (await nameDialog('Nouvelle compétence', 'Nom de la compétence', (f) => M.addSkill(state, f.name))) { changed(); render(true); } },
  async delTeam(b) {
    const t = M.byId(state.teams, b.dataset.id);
    if (await ask({ title: `Supprimer l'équipe ${t.name} ?`, ok: 'Supprimer', bad: true, run: () => { M.removeTeam(state, t.id); } })) { changed(); render(true); }
  },
  async delSkill(b) {
    const k = M.byId(state.skills, b.dataset.id);
    if (await sure(`Supprimer ${k.name} ?`, 'Les niveaux notés dans les fiches seront aussi effacés.')) { M.removeSkill(state, k.id); changed(); render(true); }
  },
  async newCode() {
    const ok = await ask({ title: 'Changer de code', ok: 'Changer', body: codeField('old', 'Code actuel', 'current-password') + codeField('a', 'Nouveau code', 'new-password') + codeField('b', 'Répète le nouveau code', 'new-password') + '<p class="soft">Tes anciennes sauvegardes gardent l\'ancien code.</p>',
      run: async (f) => {
        if (f.a !== f.b) throw new Error('Les deux nouveaux codes sont différents.');
        await settle();
        try { await C.unseal(await C.openVault(record, f.old), record); } catch { throw new Error('Code actuel incorrect.'); }
        const v = await C.createVault(f.a), r = await C.seal(v, state);
        await store.save(r); vault = v; record = r;
      } });
    if (ok) toast('Code changé. Fais une nouvelle sauvegarde.');
  },
  forgot: () => ask({ title: 'Code oublié', ok: 'Tout effacer…', bad: true, body: "<p>Personne ne peut récupérer ton code, même pas moi. La seule solution est d'effacer l'app, puis de restaurer une sauvegarde dont tu connais le code.</p>" }).then((ok) => ok && erase()),
  backup, restore, erase, lock,
};

app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go],[data-do]');
  if (!b) return;
  if (b.dataset.go) go(b.dataset.go); else Promise.resolve(DO[b.dataset.do](b)).catch((x) => toast(x.message));
});
// Saisie : chaque champ écrit directement dans l'état.
app.addEventListener('input', (e) => {
  const t = e.target, d = t.dataset;
  if (d.f) {
    if ('req' in d && !t.value.trim()) return;
    const p = current(), [a, id, k] = d.f.split('.');
    if (id) M.byId(p[a], id)[k] = t.value; else p[a] = t.value;
    changed(400);
  } else if (d.named && t.value.trim()) { M.byId(state[d.named], d.id).name = t.value.trim(); changed(400); }
});
app.addEventListener('change', (e) => {
  const t = e.target, d = t.dataset;
  if (d.toggle) { try { M.toggleAction(current(), d.toggle); changed(); } catch (x) { toast(x.message); } render(true); }
  else if (d.skill) { const p = current(), n = +t.value; if (n) p.skills[d.skill] = n; else delete p.skills[d.skill]; changed(); }
  else if ('boss' in d) { try { M.setManager(state, current().id, t.value); changed(); } catch (x) { toast(x.message); render(true); } }
  else if ('req' in d && !t.value.trim()) { const [a, id, k] = d.f.split('.'); t.value = id ? M.byId(current()[a], id)[k] : current()[a]; toast('Ce champ ne peut pas être vide.'); }
  else if (d.named && !t.value.trim()) { t.value = M.byId(state[d.named], d.id).name; toast('Le nom ne peut pas être vide.'); }
});
addEventListener('hashchange', () => { if (dlg.open) dlg.close(); render(); });

/* ---------- verrouillage ---------- */
let hiddenAt = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { hiddenAt = Date.now(); if (state) { veil.hidden = false; if (dirty) flush().catch(() => {}); } return; }
  if (state && hiddenAt && Date.now() - hiddenAt >= LOCK_MS) await lock().catch(() => {});
  veil.hidden = true;
});

/* ---------- démarrage ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.standalone === false) installScreen();
else store.load().then((r) => { record = r || null; if (record) lockScreen(); else setupScreen(); })
  .catch(() => gate("<h1>Lecture impossible</h1><p>L'app n'arrive pas à lire tes fiches. Ferme-la complètement puis rouvre-la. Ne supprime pas l'icône.</p>"));
