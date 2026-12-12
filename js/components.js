// Peças reutilizáveis entre telas.
import { h, relDate, dueClass, statusLabel, diffDays, parseDate, iso, today, MONTHS, shortDate, WEEKDAYS } from './util.js';
import { S, byId, save, colorOf } from './store.js';
import { refresh } from './router.js';
import { taskForm, dueSheet } from './forms.js';
import { toast } from './ui.js';
import { icon } from './icons.js';

export function dueChip(date) {
  return date ? h('span', { class: 'chip due ' + dueClass(date) }, relDate(date)) : null;
}

export function areaDot(areaId) {
  const a = byId('areas', areaId);
  return a ? h('span', { class: 'area' }, h('i', { style: `background:${a.color}` }), a.name) : null;
}

export function searchBtn() {
  return h('a', { class: 'icon-btn', href: '#/busca', 'aria-label': 'Buscar (atalho: /)', title: 'Buscar  /' }, icon('search'));
}

// etiqueta de projeto: quadradinho na cor do projeto + nome (link para o projeto)
export function projectTag(p) {
  if (!p) return null;
  return h('a', { class: 'ptag pc-' + colorOf(p), href: '#/projeto/' + p.id, title: p.name }, h('i', { class: 'sq' }), h('span', {}, p.name));
}

// arrastar uma tarefa (para a semana em Hoje): o id vai no dataTransfer
export function dragTask(t) {
  return {
    draggable: 'true',
    ondragstart: e => { e.dataTransfer.setData('text/plain', 'task:' + t.id); e.dataTransfer.effectAllowed = 'move'; e.currentTarget.classList.add('dragging'); },
    ondragend: e => { e.currentTarget.classList.remove('dragging'); document.querySelectorAll('.over').forEach(c => c.classList.remove('over')); }
  };
}

// nome curto do dia para avisos: Hoje, Amanhã, Segunda… ou "18 dez"
export const dayLabel = d => { const n = diffDays(d, today()); return n >= -1 && n < 7 ? relDate(d) : shortDate(d); };
const short = s => s.length > 28 ? s.slice(0, 27) + '…' : s;

// muda o prazo de uma tarefa (arrastar e soltar), sempre com "Desfazer"
export async function moveTask(id, day) {
  const t = byId('tasks', id);
  if (!t || (t.due || '') === day) return false;
  const prev = t.due || '';
  await save('tasks', { ...t, due: day });
  refresh();
  toast(`"${short(t.title)}" → ${day ? dayLabel(day) : 'sem prazo'}`, { label: 'Desfazer', run: async () => { await save('tasks', { ...t, due: prev }); refresh(); } });
  return true;
}

// área que aceita tarefas arrastadas; day = '' tira o prazo
export function dropZone(el, day, before) {
  el.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; el.classList.add('over'); });
  el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.classList.remove('over'); });
  el.addEventListener('drop', e => {
    e.preventDefault(); e.stopPropagation(); el.classList.remove('over');
    const v = e.dataTransfer.getData('text/plain');
    if (v.startsWith('task:')) { before?.(); moveTask(v.slice(5), day); }
  });
  return el;
}

// bloco colorido de tarefa (semana, mês): clicar abre, arrastar reagenda
// no toque não dá para arrastar: tocar no bloco abre os atalhos de data (com "Abrir tarefa")
export const isTouch = () => matchMedia('(hover: none)').matches;
export function taskBlock(t, cls = 'wk-blk', { day = null } = {}) {
  const p = t.projectId ? byId('projects', t.projectId) : null;
  const open = () => (isTouch() && !t.done ? dueSheet(t, { edit: true, day: day && day !== t.due ? [dayLabel(day), day] : null }) : taskForm(t));
  return h('div', { class: `${cls} pc-${colorOf(p)}${t.done ? ' done' : ''}`, role: 'button', tabindex: '0', title: t.title + (p ? ' · ' + p.name : ''),
    onclick: e => { e.stopPropagation(); open(); }, onkeydown: e => { if (e.key === 'Enter') { e.stopPropagation(); taskForm(t); } },
    ...(t.done ? {} : dragTask(t)) }, t.title);
}

// coluna de um dia (Hoje e Agenda › Semana): blocos de tarefas, prazos de projeto e alvo de arrastar
export function weekColumn(d, deadlines = [], max = 8) {
  const dt = parseDate(d);
  const items = S.tasks.filter(x => x.due === d).sort((a, b) => a.done - b.done);
  return dropZone(h('div', { class: 'wk-col' + (d === today() ? ' is-today' : '') + (d < today() ? ' past' : ''), 'data-day': d },
    h('p', { class: 'wk-dow' }, WEEKDAYS[dt.getDay()].slice(0, 3)),
    h('p', { class: 'wk-num' }, dt.getDate()),
    items.slice(0, max).map(x => taskBlock(x)),
    items.length > max ? h('p', { class: 'wk-more' }, `+${items.length - max}`) : null,
    deadlines.filter(p => p.due === d).map(p => h('a', { class: 'wk-blk deadline pc-' + colorOf(p), href: '#/projeto/' + p.id, title: 'Prazo do projeto' }, 'Prazo: ' + p.name))), d);
}

export function taskRow(t, { showProject = false, drag = false } = {}) {
  const p = showProject && t.projectId ? byId('projects', t.projectId) : null;
  const box = h('input', { type: 'checkbox', class: 'check', 'aria-label': 'Concluir', title: 'Concluir  X', checked: t.done || null,
    onchange: async () => {
      const done = box.checked;
      li.classList.toggle('done', done); // feedback imediato: a tarefa fica riscada antes de sair da lista
      await save('tasks', { ...t, done, doneAt: done ? Date.now() : null });
      if (!done) return refresh();
      toast('Tarefa concluída', { label: 'Desfazer', run: async () => { await save('tasks', { ...t, done: false, doneAt: null }); refresh(); } });
      setTimeout(refresh, 900);
    } });
  // prazo: texto colorido pelo estado; toque abre atalhos (hoje, amanhã…). Sem prazo, aparece um calendário ao passar o mouse
  const due = t.done ? null : h('button', { class: 'due-btn ' + dueClass(t.due) + (t.due ? '' : ' none'), type: 'button', title: 'Prazo  D',
    'aria-label': t.due ? `Prazo: ${relDate(t.due)}. Alterar` : 'Definir prazo', onclick: () => dueSheet(t) },
    t.due ? relDate(t.due) : icon('agenda', 16));
  const li = h('li', { class: 'task' + (t.done ? ' done' : ''), 'data-id': t.id, ...(drag && !t.done ? dragTask(t) : {}) },
    box,
    h('button', { class: 'task-main', type: 'button', onclick: () => taskForm(t) },
      h('span', { class: 'task-title' }, t.title)),
    projectTag(p),
    due);
  return li;
}

// anel de progresso (SVG). A cor vem do CSS: .ring-bar usa var(--ring, var(--accent))
const RING = 2 * Math.PI * 19;
export function ring(done, total, label) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ width: 46, height: 46, viewBox: '0 0 46 46', role: 'img', 'aria-label': label || `${done} de ${total}` })) svg.setAttribute(k, v);
  const circle = (cls, dash) => {
    const c = document.createElementNS(ns, 'circle');
    for (const [k, v] of Object.entries({ cx: 23, cy: 23, r: 19, fill: 'none', 'stroke-width': 5, class: cls })) c.setAttribute(k, v);
    if (dash) { c.setAttribute('stroke-dasharray', dash); c.setAttribute('stroke-linecap', 'round'); c.setAttribute('transform', 'rotate(-90 23 23)'); }
    return c;
  };
  svg.append(circle('ring-track'));
  if (done && total) svg.append(circle('ring-bar', `${(RING * Math.min(1, done / total)).toFixed(1)} ${RING.toFixed(1)}`));
  return svg;
}

export const statusPill = st => h('span', { class: 'st st-' + st }, statusLabel(st));

// "mexido há…": hoje, ontem, 5 dias, 3 sem
export function ago(ts) {
  const d = Math.floor((Date.now() - (ts || 0)) / 864e5);
  return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : d < 14 ? `${d} dias` : d < 60 ? `${Math.floor(d / 7)} sem` : `${Math.floor(d / 30)} meses`;
}

// linha do tempo de prazos: marcas posicionadas entre start e end (datas 'AAAA-MM-DD')
export function timeline(start, end, marks) {
  const span = Math.max(1, diffDays(end, start));
  const pos = d => Math.min(100, Math.max(0, diffDays(d, start) / span * 100));
  const now = pos(today());
  // rótulo centrado na marca, mas encostado para dentro nas pontas
  const at = x => `left:${x}%;transform:translateX(${x > 90 ? '-100%' : x < 6 ? '0' : '-50%'})`;
  const kids = [h('div', { class: 'tl-line' }), h('div', { class: 'tl-past', style: `width:${now}%` }),
    h('div', { class: 'tl-now', style: `left:${now}%` }), h('span', { class: 'tl-top now', style: at(now) }, 'hoje')];
  // meses (rótulo no dia 1), sem colidir com "hoje"
  const d = parseDate(start); d.setDate(1);
  for (d.setMonth(d.getMonth() + (parseDate(start).getDate() === 1 ? 0 : 1)); iso(d) <= end; d.setMonth(d.getMonth() + 1)) {
    const x = pos(iso(d));
    if (Math.abs(x - now) > 7) kids.push(h('span', { class: 'tl-top', style: at(x) }, MONTHS[d.getMonth()].slice(0, 3)));
  }
  let lastLabel = -100;
  for (const m of [...marks].sort((a, b) => a.date.localeCompare(b.date))) {
    const x = pos(m.date);
    kids.push(h('span', { class: 'tl-mark ' + (m.cls || ''), style: `left:${x}%`, title: m.title }));
    if (m.label && x - lastLabel > 12) { kids.push(h('span', { class: 'tl-label', style: at(x) }, m.label)); lastLabel = x; }
  }
  return h('div', { class: 'tl' }, kids);
}

export function progressOf(projectId) {
  const ts = S.tasks.filter(t => t.projectId === projectId);
  return { done: ts.filter(t => t.done).length, total: ts.length };
}

export function projectCard(p) {
  const { done, total } = progressOf(p.id);
  const pct = total ? Math.round(done / total * 100) : 0;
  return h('a', { class: 'card project-card pc-' + colorOf(p), href: '#/projeto/' + p.id },
    h('div', { class: 'card-top' }, areaDot(p.areaId) || h('span'), h('span', { class: 'pill s-' + p.status }, statusLabel(p.status))),
    h('h3', {}, h('i', { class: 'sq', style: 'margin-right:8px;vertical-align:1px' }), p.name),
    p.nextAction && h('p', { class: 'next' }, '→ ', p.nextAction),
    h('div', { class: 'card-foot' },
      total ? h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: `width:${pct}%;background:var(--pc)` })) : h('span', { class: 'muted' }, 'Sem tarefas'),
      total ? h('span', { class: 'muted' }, `${done}/${total}`) : null,
      dueChip(p.status === 'concluido' ? '' : p.due)));
}
