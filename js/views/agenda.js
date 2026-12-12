// Agenda: mês (com intensidade pela carga de cada dia) ou semana; arrastar tarefas entre dias e da lista "Sem prazo".
import { h, iso, today, parseDate, addDays, MONTHS, WEEKDAYS } from '../util.js';
import { icon } from '../icons.js';
import { S, colorOf } from '../store.js';
import { taskRow, taskBlock, dropZone, weekColumn, projectTag, isTouch } from '../components.js';
import { taskForm } from '../forms.js';
import { refresh, setFab, setNew, setKeys } from '../router.js';

const CELL_MAX = 3;     // blocos por dia no mês antes de "+N mais"
const BACKLOG_MAX = 12; // itens visíveis em "Sem prazo"
let mode = 'mes';       // mes | semana
let selected = today();
let view = { y: parseDate(selected).getFullYear(), m: parseDate(selected).getMonth() };

const cap = s => s[0].toUpperCase() + s.slice(1);
const monday = d => addDays(d, -((parseDate(d).getDay() + 6) % 7));

function select(d) {
  selected = d;
  const dt = parseDate(d);
  view = { y: dt.getFullYear(), m: dt.getMonth() };
  refresh();
}
function shift(n) {
  if (mode === 'semana') return select(addDays(selected, 7 * n));
  const d = new Date(view.y, view.m + n, 1);
  view = { y: d.getFullYear(), m: d.getMonth() };
  // mantém o dia escolhido dentro do mês visível
  selected = iso(new Date(view.y, view.m, Math.min(parseDate(selected).getDate(), new Date(view.y, view.m + 1, 0).getDate())));
  refresh();
}

function monthGrid(deadlines) {
  const t = today();
  const grid = h('div', { class: 'month', role: 'grid', 'aria-label': `${cap(MONTHS[view.m])} de ${view.y}` },
    ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(d => h('span', { class: 'm-dow' }, d)));
  const first = new Date(view.y, view.m, 1);
  const start = addDays(iso(first), -((first.getDay() + 6) % 7));
  const daysIn = new Date(view.y, view.m + 1, 0).getDate();
  const cells = Math.ceil(((first.getDay() + 6) % 7 + daysIn) / 7) * 7;
  for (let i = 0; i < cells; i++) {
    const d = addDays(start, i), dt = parseDate(d);
    const out = dt.getMonth() !== view.m;
    const tasks = S.tasks.filter(x => x.due === d).sort((a, b) => a.done - b.done);
    const open = tasks.filter(x => !x.done).length;
    const dls = deadlines.filter(p => p.due === d);
    const blocks = [...tasks.map(x => taskBlock(x, 'm-blk')),
      ...dls.map(p => h('a', { class: 'm-blk deadline pc-' + colorOf(p), href: '#/projeto/' + p.id, onclick: e => e.stopPropagation(), title: 'Prazo do projeto' }, 'Prazo: ' + p.name))];
    const cell = h('div', { class: ['m-cell', 'heat-' + Math.min(open, 3), out && 'out', d === t && 'is-today', d === selected && 'sel', d < t && 'past'].filter(Boolean).join(' '),
      role: 'gridcell', tabindex: d === selected ? '0' : '-1', 'aria-selected': String(d === selected),
      'aria-label': `${dt.getDate()} de ${MONTHS[dt.getMonth()]}${open ? `, ${open} ${open === 1 ? 'tarefa' : 'tarefas'}` : ''}${dls.length ? ', prazo de projeto' : ''}`,
      title: d === selected ? 'Clique para criar uma tarefa neste dia' : null,
      // 1º clique escolhe o dia; clicar no dia já escolhido cria uma tarefa nele
      onclick: () => d === selected ? taskForm({ due: d }) : select(d) },
      h('p', { class: 'm-num' }, dt.getDate()),
      blocks.slice(0, CELL_MAX),
      blocks.length > CELL_MAX ? h('p', { class: 'm-more' }, `+${blocks.length - CELL_MAX} mais`) : null,
      // no celular os blocos somem e fica só um indicador
      open || dls.length ? h('i', { class: 'm-dots' + (d < t && open ? ' late' : '') + (open > 2 ? ' many' : '') }) : null);
    grid.append(dropZone(cell, d, () => { selected = d; }));
  }
  return grid;
}

function dayPanel(deadlines) {
  const t = today();
  const dt = parseDate(selected);
  const tasks = S.tasks.filter(x => x.due === selected).sort((a, b) => a.done - b.done);
  const dls = deadlines.filter(p => p.due === selected);
  return h('div', { class: 'day-panel' },
    h('p', { class: 'muted' }, (selected === t ? 'Hoje · ' : '') + WEEKDAYS[dt.getDay()]),
    h('div', { class: 'dp-head' }, h('h2', {}, `${dt.getDate()} de ${MONTHS[dt.getMonth()]}`),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Nova tarefa neste dia', title: 'Nova tarefa neste dia  C', onclick: () => taskForm({ due: selected }) }, icon('plus', 16))),
    tasks.length || dls.length
      ? h('ul', { class: 'list flat dp-list' },
          tasks.map(x => taskRow(x, { showProject: true, drag: true })),
          dls.map(p => h('li', { class: 'task' }, h('span', { class: 'proj-ic pc-' + colorOf(p), style: 'color:var(--pc)' }, icon('flag', 15)),
            h('a', { class: 'task-main', href: '#/projeto/' + p.id }, h('span', { class: 'task-title' }, 'Prazo do projeto')), projectTag(p))))
      : h('p', { class: 'muted dp-empty' }, isTouch() ? 'Nada com prazo neste dia. Toque numa tarefa sem prazo para trazê-la para cá.' : 'Nada com prazo neste dia. Arraste uma tarefa para cá.'));
}

function backlog() {
  const list = S.tasks.filter(x => !x.done && !x.due).sort((a, b) => b.createdAt - a.createdAt);
  const zone = h('div', { class: 'backlog' },
    h('div', { class: 'bl-head' }, h('h2', {}, `Sem prazo · ${list.length}`), h('span', { class: 'muted' }, isTouch() ? 'toque para escolher o dia' : 'arraste para um dia')),
    list.length ? list.slice(0, BACKLOG_MAX).map(x => taskBlock(x, 'bl-blk', { day: selected })) : h('p', { class: 'muted' }, 'Toda tarefa aberta tem prazo.'),
    list.length > BACKLOG_MAX ? h('p', { class: 'muted' }, `+${list.length - BACKLOG_MAX} sem prazo`) : null);
  return dropZone(zone, ''); // soltar aqui tira o prazo
}

export function renderAgenda(root) {
  root.classList.add('wide');
  const t = today();
  const deadlines = S.projects.filter(p => p.status !== 'concluido' && p.due);
  setFab(() => taskForm({ due: selected }), 'Nova tarefa no dia selecionado');
  setNew(() => taskForm({ due: selected }));
  setKeys({
    arrowleft: () => select(addDays(selected, -1)), arrowright: () => select(addDays(selected, 1)),
    arrowup: () => select(addDays(selected, -7)), arrowdown: () => select(addDays(selected, 7)),
    t: () => select(t), m: () => { mode = 'mes'; refresh(); }, w: () => { mode = 'semana'; refresh(); }
  });

  const wk0 = monday(selected);
  const range = mode === 'semana'
    ? (() => { const a = parseDate(wk0), b = parseDate(addDays(wk0, 6));
        return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${MONTHS[b.getMonth()].slice(0, 3)} ${b.getFullYear()}`
          : `${a.getDate()} ${MONTHS[a.getMonth()].slice(0, 3)} – ${b.getDate()} ${MONTHS[b.getMonth()].slice(0, 3)} ${b.getFullYear()}`; })()
    : `${cap(MONTHS[view.m])} ${view.y}`;

  root.append(h('header', { class: 'page-head' },
    h('div', {}, h('h1', {}, 'Agenda'),
      h('div', { class: 'seg-group', role: 'radiogroup', 'aria-label': 'Visualização' },
        [['mes', 'Mês', 'M'], ['semana', 'Semana', 'W']].map(([v, l, k]) => h('button', { class: 'seg' + (mode === v ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(mode === v), title: `${l}  ${k}`,
          onclick: () => { mode = v; refresh(); } }, l))),
      h('div', { class: 'cal-nav' },
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': mode === 'semana' ? 'Semana anterior' : 'Mês anterior', onclick: () => shift(-1) }, icon('chevL', 16)),
        h('strong', {}, range),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': mode === 'semana' ? 'Próxima semana' : 'Próximo mês', onclick: () => shift(1) }, icon('chevR', 16))),
      h('button', { class: 'btn', type: 'button', onclick: () => select(t), title: 'Ir para hoje  T' }, 'Hoje', h('kbd', { class: 'desk-only' }, 'T'))),
    mode === 'mes' ? h('div', { class: 'head-actions heat-legend desk-only', 'aria-hidden': 'true' }, 'Menos', [0, 1, 2, 3].map(i => h('i', { class: 'heat-' + i })), 'Mais') : null));

  const main = h('section', { class: 'cal-main' },
    mode === 'mes' ? monthGrid(deadlines)
      : h('div', { class: 'week-board tall' }, Array.from({ length: 7 }, (_, i) => {
          const d = addDays(wk0, i);
          const col = weekColumn(d, deadlines, 20);
          if (d === selected) col.classList.add('sel');
          col.addEventListener('click', e => { if (e.target === col || e.target.closest('.wk-dow, .wk-num')) select(d); });
          return col;
        })));

  root.append(h('div', { class: 'cal-grid bleed' }, main,
    h('aside', { class: 'cal-side' }, dayPanel(deadlines), backlog(),
      h('p', { class: 'kbd-hints', style: 'margin:0' }, h('kbd', {}, '←'), ' ', h('kbd', {}, '→'), ' dias · ', h('kbd', {}, 'T'), ' hoje · ', h('kbd', {}, 'M'), ' mês · ', h('kbd', {}, 'W'), ' semana · ', h('kbd', {}, 'C'), ' nova'))));
}
