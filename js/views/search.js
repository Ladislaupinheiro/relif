// Busca global: projetos, tarefas e notas, com filtros, destaque do trecho encontrado e teclado.
// Sem nada digitado, mostra o que foi mexido por último.
import { h, kindLabel } from '../util.js';
import { icon } from '../icons.js';
import { S, byId, colorOf } from '../store.js';
import { setKeys, setFab } from '../router.js';
import { taskRow, statusPill, ago } from '../components.js';

const TYPES = [['tudo', 'Tudo'], ['projetos', 'Projetos'], ['tarefas', 'Tarefas'], ['notas', 'Notas']];
const PER_SECTION = 5; // em "Tudo", cada grupo mostra até 5; "Ver todos" troca o filtro
let query = '';
let type = 'tudo';

const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// destaca o termo no texto, ignorando acentos e maiúsculas
function marked(text, q) {
  text = text || '';
  if (!q) return text;
  const chars = [...text], map = [];
  let flat = '';
  chars.forEach((c, i) => { const n = norm(c); for (const _ of n) map.push(i); flat += n; });
  const out = []; let from = 0, at = flat.indexOf(q);
  while (at >= 0) {
    const a = map[at], b = map[at + q.length - 1] + 1;
    if (a > from) out.push(chars.slice(from, a).join(''));
    out.push(h('mark', {}, chars.slice(a, b).join('')));
    from = b; at = flat.indexOf(q, at + q.length);
  }
  if (from < chars.length) out.push(chars.slice(from).join(''));
  return out;
}
// trecho do texto em volta do termo encontrado
function snippet(text, q) {
  const t = (text || '').replace(/\s*\n+\s*/g, ' ').trim();
  if (!t) return '';
  const i = q ? norm(t).indexOf(q) : -1;
  if (i < 0) return t.length > 140 ? t.slice(0, 139) + '…' : t;
  const a = Math.max(0, i - 40), b = Math.min(t.length, i + q.length + 90);
  return (a ? '…' : '') + t.slice(a, b) + (b < t.length ? '…' : '');
}

const projRow = (p, q) => h('a', { class: 'sr-row sr-item', href: '#/projeto/' + p.id },
  h('i', { class: 'sr-ic sq pc-' + colorOf(p) }),
  h('span', { class: 'sr-main' }, h('span', { class: 'sr-t' }, marked(p.name, q)),
    p.nextAction ? h('span', { class: 'sr-s' }, '→ ', marked(p.nextAction, q)) : null),
  statusPill(p.status));
const noteRow = (n, q) => {
  const p = n.projectId ? byId('projects', n.projectId) : null;
  return h('a', { class: 'sr-row sr-item', href: '#/notas/' + n.id },
    h('span', { class: 'sr-ic' }, icon(['nota', 'ideia', 'decisao'].includes(n.kind) ? n.kind : 'nota', 14)),
    h('span', { class: 'sr-main' }, h('span', { class: 'sr-t' }, marked(n.title || 'Sem título', q)),
      snippet(n.body, q) ? h('span', { class: 'sr-s' }, marked(snippet(n.body, q), q)) : null),
    h('span', { class: 'sr-meta' }, [kindLabel(n.kind), p?.name].filter(Boolean).join(' · ')));
};
function taskItem(t, q) {
  const li = taskRow(t, { showProject: true });
  const main = li.querySelector('.task-main');
  main.classList.add('sr-item');
  li.querySelector('.task-title').replaceChildren(...[marked(t.title, q)].flat());
  return li;
}

export function renderSearch(root) {
  setFab(null);
  const box = h('div', { class: 'sr-results' });
  const segBox = h('div', { class: 'seg-group sr-types', role: 'group', 'aria-label': 'Tipo' });
  const input = h('input', { type: 'search', class: 'sr-in', placeholder: 'Projetos, tarefas e notas…', value: query, 'aria-label': 'Buscar', enterkeyhint: 'search',
    oninput: e => { query = e.target.value; draw(); },
    onkeydown: e => {
      // tratada aqui, a tecla não segue para os atalhos globais (o foco já terá saído do campo)
      if (e.key === 'ArrowDown') box.querySelector('.sr-item')?.focus();
      else if (e.key === 'Enter') box.querySelector('.sr-item')?.click();
      else if (e.key === 'Escape') { if (query) { query = ''; input.value = ''; draw(); } else history.back(); }
      else return;
      e.preventDefault(); e.stopPropagation();
    } });

  root.append(
    h('header', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Buscar'), h('span', { class: 'eyebrow' }, 'projetos, tarefas e notas'))),
    h('label', { class: 'sr-field' }, icon('search', 16), input, h('kbd', { class: 'desk-only' }, 'Esc')),
    segBox, box);

  // teclado: ↑ ↓ andam pelos resultados; ↑ no primeiro volta para o campo; / volta para o campo
  const items = () => [...box.querySelectorAll('.sr-item')];
  const step = dir => {
    const all = items(), i = all.indexOf(document.activeElement);
    if (dir < 0 && i <= 0) return input.focus();
    all[Math.min(all.length - 1, Math.max(0, i + dir))]?.focus();
  };
  setKeys({ arrowdown: () => step(1), j: () => step(1), arrowup: () => step(-1), k: () => step(-1), '/': () => { input.focus(); input.select(); } });

  function section(key, title, list, row, q) {
    if (!list.length || (type !== 'tudo' && type !== key)) return null;
    const cut = type === 'tudo' ? list.slice(0, PER_SECTION) : list;
    return h('section', { class: 'sr-sec' },
      h('div', { class: 'side-h' }, h('h2', {}, `${title} · ${list.length}`),
        cut.length < list.length ? h('button', { class: 'link-btn', type: 'button', onclick: () => { type = key; draw(); } }, `Ver ${key === 'notas' ? 'todas' : 'todos'}`) : null),
      h('ul', { class: 'list sr-list' }, cut.map(x => { const r = row(x, q); return r.tagName === 'LI' ? r : h('li', {}, r); })));
  }

  function draw() {
    const q = norm(query.trim());
    if (!q) {
      segBox.hidden = true;
      // sem busca: o que foi mexido por último
      const recent = [
        ...S.projects.map(x => ['p', x]), ...S.notes.map(x => ['n', x]), ...S.tasks.filter(t => !t.done).map(x => ['t', x])
      ].sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0)).slice(0, 8);
      box.replaceChildren(...[
        recent.length ? h('section', { class: 'sr-sec' }, h('div', { class: 'side-h' }, h('h2', {}, 'Mexidos por último')),
          h('ul', { class: 'list sr-list' }, recent.map(([k, x]) => k === 't' ? taskItem(x, '') : h('li', {}, k === 'p' ? projRow(x, '') : noteRow(x, ''))))) : null,
        h('p', { class: 'sr-hint desk-only' }, h('kbd', {}, '↑'), ' ', h('kbd', {}, '↓'), ' escolher · ', h('kbd', {}, 'Enter'), ' abrir · ', h('kbd', {}, 'Esc'), ' voltar')
      ].filter(Boolean));
      return;
    }
    const has = (...f) => norm(f.join(' ')).includes(q);
    const projects = S.projects.filter(p => has(p.name, p.description, p.nextAction, ...(p.links || []).map(l => l.title)))
      .sort((a, b) => (a.status === 'concluido') - (b.status === 'concluido') || (b.updatedAt || 0) - (a.updatedAt || 0));
    const tasks = S.tasks.filter(t => has(t.title)).sort((a, b) => Number(a.done) - Number(b.done) || (a.due || '9').localeCompare(b.due || '9'));
    const notes = S.notes.filter(n => has(n.title, n.body)).sort((a, b) => b.updatedAt - a.updatedAt);
    const counts = { tudo: projects.length + tasks.length + notes.length, projetos: projects.length, tarefas: tasks.length, notas: notes.length };

    segBox.hidden = false;
    segBox.replaceChildren(...TYPES.map(([v, l]) => h('button', { class: 'seg' + (type === v ? ' on' : ''), type: 'button', 'aria-pressed': String(type === v),
      onclick: () => { type = v; draw(); } }, l, ' ', h('span', { class: 'seg-n' }, counts[v]))));

    const secs = [section('projetos', 'Projetos', projects, projRow, q), section('tarefas', 'Tarefas', tasks, taskItem, q), section('notas', 'Notas', notes, noteRow, q)].filter(Boolean);
    box.replaceChildren(...(secs.length ? secs : [h('div', { class: 'empty-state' },
      h('p', { class: 'empty-title' }, 'Nada encontrado'),
      h('p', {}, counts.tudo ? `Nenhum resultado em ${TYPES.find(t => t[0] === type)[1].toLowerCase()}. ` : `Nenhum resultado para "${query.trim()}".`,
        counts.tudo ? h('button', { class: 'link-btn', type: 'button', onclick: () => { type = 'tudo'; draw(); } }, 'Ver tudo') : null))]));
  }
  draw();
  input.focus(); input.select();
}
