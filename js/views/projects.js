// Projetos: tabela densa agrupada por área, com abas de status, filtro de área, métricas e linha do tempo dos prazos.
import { h, today, addDays, diffDays, shortDate, dueClass, iso, parseDate } from '../util.js';
import { icon } from '../icons.js';
import { S, byId, colorOf } from '../store.js';
import { searchBtn, statusPill, ago, timeline, progressOf } from '../components.js';
import { emptyState } from '../ui.js';
import { projectForm, statusSheet } from '../forms.js';
import { refresh, setKeys, setNew } from '../router.js';

const STALE_DAYS = 14;
const TABS = [
  ['ativos', 'Ativos', p => p.status !== 'concluido'],
  ['andamento', 'Em andamento', p => p.status === 'andamento'],
  ['ideia', 'Ideias', p => p.status === 'ideia'],
  ['concluido', 'Concluídos', p => p.status === 'concluido'],
  ['todos', 'Todos', () => true]
];
let tab = 'ativos';
let areaFilter = 'todas'; // todas | none | id da área

const ageDays = p => Math.floor((Date.now() - p.updatedAt) / 864e5);
const isStale = p => p.status === 'andamento' && ageDays(p) > STALE_DAYS;

function row(p) {
  const { done, total } = progressOf(p.id);
  const pct = total ? Math.round(done / total * 100) : 0;
  const dc = p.status === 'concluido' ? '' : dueClass(p.due);
  const soon = p.due && !dc && diffDays(p.due, today()) <= 7;
  return h('a', { class: 'prow pc-' + colorOf(p), href: '#/projeto/' + p.id, 'data-id': p.id },
    h('span', { class: 'pr-name' }, h('i', { class: 'sq' }), h('span', {}, p.name)),
    h('span', { class: 'pr-st' }, statusPill(p.status)),
    h('span', { class: 'pr-prog' }, h('span', { class: 'bar' }, h('i', { style: `width:${pct}%` })), h('span', { class: 'ratio' }, total ? `${done}/${total}` : '–')),
    h('span', { class: 'pr-next' + (p.nextAction ? '' : ' empty') }, p.nextAction || (p.status === 'concluido' ? 'Concluído' : 'Defina a próxima ação')),
    h('span', { class: 'pr-due ' + dc + (soon ? ' soon' : '') }, p.due ? shortDate(p.due) : '–'),
    h('span', { class: 'pr-act' + (isStale(p) ? ' stale' : '') }, ago(p.updatedAt)));
}

// foco por teclado nas linhas (↑ ↓); "S" muda o status da linha com foco (ou sob o mouse)
function moveFocus(dir) {
  const rows = [...document.querySelectorAll('#view .prow')];
  if (!rows.length) return;
  const i = rows.indexOf(document.activeElement);
  rows[i < 0 ? (dir > 0 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, i + dir))].focus();
}
const currentRow = () => document.activeElement?.closest?.('#view .prow') || document.querySelector('#view .prow:hover');

export function renderProjects(root) {
  root.classList.add('wide');
  if (areaFilter !== 'todas' && areaFilter !== 'none' && !byId('areas', areaFilter)) areaFilter = 'todas';
  setNew(() => projectForm({}));
  setKeys({
    p: () => projectForm({}),
    arrowdown: () => moveFocus(1), j: () => moveFocus(1),
    arrowup: () => moveFocus(-1), k: () => moveFocus(-1),
    s: () => { const r = currentRow(); const p = r && byId('projects', r.dataset.id); if (p) statusSheet(p); }
  });

  const inArea = p => areaFilter === 'todas' ? true : areaFilter === 'none' ? !p.areaId : p.areaId === areaFilter;
  const areaOpts = S.areas.length ? [['todas', 'Todas'], ...S.areas.map(a => [a.id, a.name]), ...(S.projects.some(p => !p.areaId) ? [['none', 'Sem área']] : [])] : [];

  root.append(h('header', { class: 'page-head' },
    h('div', {}, h('h1', {}, 'Projetos'),
      h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Status' }, TABS.map(([id, label, f]) =>
        h('button', { class: 'tab' + (tab === id ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': tab === id, onclick: () => { tab = id; refresh(); } },
          label, ' ', h('span', { class: 'count' }, S.projects.filter(p => f(p) && inArea(p)).length))))),
    h('div', { class: 'head-actions' },
      areaOpts.length ? h('div', { class: 'seg-group', role: 'tablist', 'aria-label': 'Área' }, areaOpts.map(([v, l]) =>
        h('button', { class: 'seg' + (areaFilter === v ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': areaFilter === v, onclick: () => { areaFilter = v; refresh(); } }, l))) : null,
      searchBtn(),
      h('button', { class: 'btn primary', type: 'button', onclick: () => projectForm({}) }, h('span', { class: 'desk-only' }, 'Novo projeto'), h('span', { class: 'mobile-only', style: 'display:inline' }, 'Novo'), h('kbd', { class: 'desk-only' }, 'P')))));

  if (!S.projects.length) {
    root.append(emptyState('Sem projetos ainda', 'Cada projeto reúne tarefas, notas, links e prazos.', 'Novo projeto', () => projectForm({})));
    return;
  }

  // ---- métricas (sobre os projetos ativos da área escolhida) ----
  const t = today();
  const live = S.projects.filter(p => p.status !== 'concluido' && inArea(p));
  const openTasks = S.tasks.filter(x => !x.done && live.some(p => p.id === x.projectId)).length;
  const stale = live.filter(isStale).sort((a, b) => a.updatedAt - b.updatedAt);
  const dues = live.filter(p => p.due);
  const start = iso(new Date(parseDate(t).getFullYear(), parseDate(t).getMonth(), 1));
  const lastDue = dues.reduce((m, p) => p.due > m ? p.due : m, addDays(t, 45));
  const endD = parseDate(lastDue); const end = iso(new Date(endD.getFullYear(), endD.getMonth() + 1, 0));
  root.append(h('div', { class: 'metrics bleed' },
    h('div', { class: 'metric' }, h('p', { class: 'metric-v' }, live.length), h('p', { class: 'metric-l' }, live.length === 1 ? 'projeto ativo' : 'projetos ativos')),
    h('div', { class: 'metric' }, h('p', { class: 'metric-v' }, openTasks), h('p', { class: 'metric-l' }, openTasks === 1 ? 'tarefa aberta' : 'tarefas abertas')),
    stale.length
      ? h('a', { class: 'metric late', href: '#/projeto/' + stale[0].id }, h('p', { class: 'metric-v' }, stale.length), h('p', { class: 'metric-l' }, `${stale.length === 1 ? 'parado' : 'parados'} · ${stale[0].name}, ${ageDays(stale[0])} dias`))
      : h('div', { class: 'metric late zero' }, h('p', { class: 'metric-v' }, 0), h('p', { class: 'metric-l' }, 'nenhum parado')),
    h('div', { class: 'metric tl-metric' }, h('p', { class: 'metric-l', style: 'margin:0 0 18px' }, 'Prazos dos projetos'),
      dues.length ? timeline(start, end, dues.map(p => ({ date: p.due, cls: 'pc-' + colorOf(p) + (p.due < t ? ' late' : ''), title: `${p.name} · ${shortDate(p.due)}`, label: p.name.split(' ')[0] })))
        : h('p', { class: 'muted' }, 'Nenhum projeto ativo com prazo.'))));

  // ---- tabela ----
  const f = TABS.find(x => x[0] === tab)[2];
  const list = S.projects.filter(p => f(p) && inArea(p));
  if (!list.length) {
    root.append(emptyState('Nenhum projeto neste filtro', null, 'Ver todos', () => { tab = 'todos'; areaFilter = 'todas'; refresh(); }));
    return;
  }
  const table = h('div', { class: 'ptable bleed' },
    h('div', { class: 'phead', 'aria-hidden': 'true' }, ['Projeto', 'Status', 'Progresso', 'Próxima ação', 'Prazo', 'Mexido'].map(x => h('span', {}, x))));
  const groups = [...S.areas, { id: '', name: 'Sem área' }];
  for (const a of groups) {
    const ps = list.filter(p => (p.areaId || '') === a.id)
      .sort((x, y) => (x.status === 'concluido') - (y.status === 'concluido') || (x.due || '9999').localeCompare(y.due || '9999') || x.name.localeCompare(y.name));
    if (!ps.length) continue;
    table.append(h('h2', { class: 'grp' }, a.name, h('span', { class: 'count' }, ps.length)), ...ps.map(row));
  }
  table.append(h('p', { class: 'kbd-hints' }, h('kbd', {}, 'P'), ' novo projeto · ', h('kbd', {}, '↑'), ' ', h('kbd', {}, '↓'), ' navegar · ', h('kbd', {}, 'Enter'), ' abrir · ', h('kbd', {}, 'S'), ' mudar status'));
  root.append(table);
}
