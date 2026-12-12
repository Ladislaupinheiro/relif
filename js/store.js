// Estado em memória + persistência. Views leem de S e gravam via save/remove.
import * as db from './db.js';
import { uid, today, addDays, PROJECT_COLORS } from './util.js';

export const S = { areas: [], projects: [], tasks: [], notes: [], inbox: [], meta: {} };

export async function init() {
  for (const s of ['areas', 'projects', 'tasks', 'notes', 'inbox']) S[s] = await db.all(s);
  S.meta = Object.fromEntries((await db.all('meta')).map(r => [r.key, r.value]));
  if (!S.meta.seeded) await seed();
  // projetos antigos ganham uma cor (gravado direto, sem mexer em updatedAt, que mede "parado há N dias")
  for (const p of S.projects.filter(p => !p.color).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))) {
    p.color = nextProjectColor();
    await db.put('projects', p);
  }
}

// cor menos usada entre os projetos (cinza fica por último)
export function nextProjectColor() {
  const use = Object.fromEntries(PROJECT_COLORS.map(([c]) => [c, 0]));
  for (const p of S.projects) if (p.color in use) use[p.color]++;
  return PROJECT_COLORS.map(([c]) => c).reduce((best, c) => use[c] < use[best] ? c : best);
}
export const colorOf = p => (p && PROJECT_COLORS.some(([c]) => c === p.color)) ? p.color : 'none';

export const byId = (store, id) => S[store].find(x => x.id === id);

export async function save(store, obj) {
  const now = Date.now();
  obj.id ??= uid();
  obj.createdAt ??= now;
  obj.updatedAt = now;
  const i = S[store].findIndex(x => x.id === obj.id);
  if (i >= 0) S[store][i] = obj; else S[store].push(obj);
  await db.put(store, obj);
  if ((store === 'tasks' || store === 'notes') && obj.projectId) await touch(obj.projectId);
  return obj;
}

// grava sem mexer em updatedAt (ajustes de aparência, como a cor, não contam como atividade)
export async function saveQuiet(store, obj) {
  const i = S[store].findIndex(x => x.id === obj.id);
  if (i >= 0) S[store][i] = obj; else S[store].push(obj);
  await db.put(store, obj);
  return obj;
}

async function touch(projectId) {
  const p = byId('projects', projectId);
  if (!p) return;
  p.updatedAt = Date.now();
  await db.put('projects', p);
}

export async function remove(store, id) {
  S[store] = S[store].filter(x => x.id !== id);
  await db.del(store, id);
}

export async function removeProject(id) {
  for (const t of S.tasks.filter(t => t.projectId === id)) await remove('tasks', t.id);
  for (const n of S.notes.filter(n => n.projectId === id)) await remove('notes', n.id);
  await remove('projects', id);
}

export async function removeArea(id) {
  // projetos da área ficam sem área, nada é apagado
  for (const p of S.projects.filter(p => p.areaId === id)) await save('projects', { ...p, areaId: '' });
  await remove('areas', id);
}

export async function setMeta(key, value) {
  S.meta[key] = value;
  await db.put('meta', { key, value });
}

export function exportData() {
  return { app: 'relif-projetos', version: 1, exportedAt: new Date().toISOString(),
    data: Object.fromEntries(['areas', 'projects', 'tasks', 'notes', 'inbox'].map(s => [s, S[s]]).concat([['meta', Object.entries(S.meta).map(([key, value]) => ({ key, value }))]])) };
}

export async function importData(json) {
  if (!json || json.app !== 'relif-projetos' || !json.data) throw new Error('Arquivo não é um backup do Relif.');
  for (const s of ['areas', 'projects', 'tasks', 'notes', 'inbox']) {
    if (!Array.isArray(json.data[s])) throw new Error('Backup incompleto: falta "' + s + '".');
  }
  await db.replaceAll({ ...json.data, meta: json.data.meta || [] });
  await init();
}

export async function wipe() {
  await db.replaceAll({});
  S.areas = []; S.projects = []; S.tasks = []; S.notes = []; S.inbox = []; S.meta = {};
}

// Dados de exemplo no primeiro uso (podem ser apagados em Ajustes).
async function seed() {
  const area = await save('areas', { name: 'Hotel Miragem', color: '#2f6f6a' });
  const p = await save('projects', {
    name: 'Branding e identidade visual', areaId: area.id, status: 'andamento',
    due: addDays(today(), 30), nextAction: 'Listar os ícones que precisam de atualização',
    description: 'Sistema visual do Miragem: ícones, nomes dos quartos e guia de uso.', links: []
  });
  await save('tasks', { projectId: p.id, title: 'Atualizar o pacote de ícones', done: false, due: addDays(today(), 7) });
  await save('tasks', { projectId: p.id, title: 'Definir o nome dos quartos', done: false, due: addDays(today(), 14) });
  await save('tasks', { projectId: p.id, title: 'Atualizar o sistema visual', done: false, due: '' });
  await save('notes', { projectId: p.id, kind: 'ideia', title: 'Nomes inspirados na paisagem', body: 'Explorar nomes ligados ao lugar e à luz, em vez de números.' });
  await setMeta('seeded', true);
}
