// Caixa de entrada: captura no topo e triagem em duas colunas (lista · item escolhido → tarefa, nota ou projeto).
import { h, today, addDays, parseDate, iso } from '../util.js';
import { icon } from '../icons.js';
import { S, byId, save, remove, colorOf } from '../store.js';
import { toast } from '../ui.js';
import { projectForm, removeUndo } from '../forms.js';
import { refresh, setKeys, setNew, setFab } from '../router.js';
import { searchBtn } from '../components.js';

const OLD_DAYS = 3; // capturas mais antigas que isso ganham ponto laranja
const KINDS = [['tarefa', 'Tarefa', 'T'], ['nota', 'Nota', 'N'], ['projeto', 'Projeto', 'P']];
let sel = null;          // id do item escolhido
let kind = 'tarefa';
let proj = '';
let due = '';
let focusCapture = false; // depois de anotar, o cursor volta para a captura

const pad = n => String(n).padStart(2, '0');
function age(ts) {
  const d = new Date(ts), n = Math.round((parseDate(today()) - parseDate(iso(d))) / 864e5);
  return n <= 0 ? `hoje, ${pad(d.getHours())}:${pad(d.getMinutes())}` : n === 1 ? 'ontem' : `há ${n} dias`;
}
const firstLine = s => s.split('\n')[0].trim();
const rest = s => s.split('\n').slice(1).join('\n').trim();

// opções de prazo: hoje, amanhã, próxima segunda, próxima sexta, sem prazo
function dueOptions() {
  const t = today(), dow = parseDate(t).getDay();
  const next = target => addDays(t, ((target - dow + 7) % 7) || 7);
  const fri = next(5);
  return [['', 'Sem prazo'], [t, 'Hoje'], [addDays(t, 1), 'Amanhã'], [next(1), 'Segunda'], [fri, `Sexta, ${parseDate(fri).getDate()}`]]
    .filter(([v], i, a) => a.findIndex(x => x[0] === v) === i); // sexta pode ser amanhã: sem repetidos
}

function pick(id) { sel = id; proj = ''; due = ''; refresh(); }

async function create(item, text) {
  const p = proj ? byId('projects', proj) : null;
  const where = p ? ' em ' + p.name : '';
  const next = neighbour(item);
  if (kind === 'projeto') {
    // projeto pede nome, área e status: abre o formulário já preenchido
    return projectForm({ name: firstLine(text).slice(0, 120), description: rest(text) }, async saved => {
      await remove('inbox', item.id); sel = next; refresh();
      toast('Projeto criado', { label: 'Abrir', run: () => { location.hash = '#/projeto/' + saved.id; } });
    });
  }
  const made = kind === 'tarefa'
    ? await save('tasks', { title: text.replace(/\s*\n+\s*/g, ' — ').trim(), projectId: proj, due, done: false })
    : await save('notes', { kind: 'nota', title: firstLine(text).slice(0, 120), body: rest(text) || (firstLine(text).length > 120 ? text : ''), projectId: proj });
  await remove('inbox', item.id);
  sel = next; refresh();
  toast((kind === 'tarefa' ? 'Tarefa criada' : 'Nota criada') + where, { label: 'Desfazer', run: async () => {
    await remove(kind === 'tarefa' ? 'tasks' : 'notes', made.id); await save('inbox', item); sel = item.id; refresh();
  } });
}

// depois de tirar um item da lista, escolhe o seguinte (ou o anterior)
function neighbour(item) {
  const list = sorted(); const i = list.findIndex(x => x.id === item.id);
  return (list[i + 1] || list[i - 1] || {}).id || null;
}
const sorted = () => [...S.inbox].sort((a, b) => b.createdAt - a.createdAt);

export function renderInbox(root) {
  root.classList.add('wide');
  const items = sorted();
  if (!items.some(x => x.id === sel)) { sel = items[0]?.id || null; proj = ''; due = ''; }
  const cur = items.find(x => x.id === sel);

  const capture = h('input', { class: 'cap-in', placeholder: 'Anote agora, organize depois…' + (innerWidth >= 900 ? ' Enter para anotar' : ''), enterkeyhint: 'done', 'aria-label': 'Captura rápida' });
  const focusIn = () => { capture.focus(); capture.scrollIntoView({ block: 'nearest' }); };
  setFab(focusIn, 'Anotar na caixa de entrada');
  setNew(focusIn);

  // o texto do item é editável antes de transformar
  const text = cur ? h('textarea', { class: 'ib-text', rows: 1, value: cur.text, 'aria-label': 'Texto do item',
    oninput: () => { text.style.height = 'auto'; text.style.height = text.scrollHeight + 'px'; },
    onchange: async () => { const v = text.value.trim(); if (v && v !== cur.text) await save('inbox', { ...cur, text: v }); } }) : null;
  const val = () => (text?.value.trim() || cur?.text || '');
  const discard = () => cur && (sel = neighbour(cur), removeUndo('inbox', cur, 'Item descartado'));
  const move = dir => { const i = items.findIndex(x => x.id === sel); const n = items[Math.min(items.length - 1, Math.max(0, i + dir))]; if (n && n.id !== sel) pick(n.id); };

  setKeys(cur ? {
    arrowdown: () => move(1), j: () => move(1), arrowup: () => move(-1), k: () => move(-1),
    t: () => { kind = 'tarefa'; refresh(); }, n: () => { kind = 'nota'; refresh(); }, p: () => { kind = 'projeto'; refresh(); },
    enter: () => { if (/^(BUTTON|A)$/.test(document.activeElement?.tagName)) return false; create(cur, val()); },
    backspace: discard, delete: discard
  } : {});

  root.append(h('header', { class: 'page-head' },
    h('div', {}, h('h1', {}, 'Caixa de entrada'),
      h('span', { class: 'eyebrow' }, items.length ? `${items.length} ${items.length === 1 ? 'item' : 'itens'} para organizar` : 'nada para organizar')),
    h('div', { class: 'head-actions' }, searchBtn())));

  root.append(h('form', { class: 'cap-form bleed', onsubmit: async e => {
    e.preventDefault();
    const v = capture.value.trim(); if (!v) return;
    const it = await save('inbox', { text: v });
    sel = it.id; proj = ''; due = ''; focusCapture = true; refresh();
  } }, icon('plus', 16), capture));
  if (focusCapture) { focusCapture = false; queueMicrotask(() => capture.focus()); }

  if (!cur) {
    root.append(h('div', { class: 'inbox-empty' }, icon('inbox', 36),
      h('p', { class: 'empty-title' }, 'Caixa vazia'),
      h('p', { class: 'muted' }, 'Tudo organizado. Use a captura quando surgir algo.')));
    return;
  }

  const t = today();
  const list = h('section', { class: 'ib-list', 'aria-label': 'Itens' },
    items.map(it => h('button', { class: 'ib-item' + (it.id === sel ? ' on' : ''), type: 'button', 'aria-current': it.id === sel ? 'true' : null,
      onclick: () => { pick(it.id); if (innerWidth < 900) requestAnimationFrame(() => document.querySelector('.ib-detail')?.scrollIntoView({ behavior: 'smooth' })); } },
      h('i', { class: 'ib-dot' + ((Date.now() - it.createdAt) / 864e5 > OLD_DAYS ? ' old' : '') }),
      h('span', { class: 'ib-body' }, h('span', { class: 'ib-t' }, it.text), h('span', { class: 'ib-age' }, age(it.createdAt))))),
    h('p', { class: 'kbd-hints' }, h('kbd', {}, '↑'), ' ', h('kbd', {}, '↓'), ' escolher · ', h('kbd', {}, 'T'), ' tarefa · ', h('kbd', {}, 'N'), ' nota · ', h('kbd', {}, 'P'), ' projeto · ', h('kbd', {}, '⌫'), ' descartar'));

  const chip = (on, label, onclick, extra) => h('button', { class: 'chip-btn' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), onclick }, extra, label);
  const p = proj ? byId('projects', proj) : null;
  const live = S.projects.filter(x => x.status !== 'concluido').sort((a, b) => (b.status === 'andamento') - (a.status === 'andamento') || a.name.localeCompare(b.name));
  const hint = kind === 'tarefa' ? (p ? 'Vai para ' + p.name : 'Sem projeto: aparece só em Hoje e na Agenda')
    : kind === 'nota' ? (p ? 'Ligada a ' + p.name : 'Nota solta, em Notas') : 'Abre o formulário do projeto';

  const detail = h('section', { class: 'ib-detail' },
    h('p', { class: 'ib-label' }, 'Capturado ' + age(cur.createdAt)),
    text,
    h('p', { class: 'ib-q' }, 'Transformar em'),
    h('div', { class: 'chips' }, KINDS.map(([v, l, k]) => chip(kind === v, l, () => { kind = v; refresh(); }, null))),
    kind !== 'projeto' ? [h('p', { class: 'ib-q' }, 'Projeto'),
      h('div', { class: 'chips' }, chip(!proj, 'Sem projeto', () => { proj = ''; refresh(); }, h('i', { class: 'sq pc-none' })),
        live.map(x => chip(proj === x.id, x.name, () => { proj = x.id; refresh(); }, h('i', { class: 'sq pc-' + colorOf(x) }))))] : null,
    kind === 'tarefa' ? [h('p', { class: 'ib-q' }, 'Prazo'),
      h('div', { class: 'chips' }, dueOptions().map(([v, l]) => chip(due === v, l, () => { due = v; refresh(); }, null)))] : null,
    h('div', { class: 'ib-actions' },
      h('button', { class: 'btn primary', type: 'button', onclick: () => create(cur, val()) },
        kind === 'tarefa' ? 'Criar tarefa' : kind === 'nota' ? 'Criar nota' : 'Criar projeto…', h('kbd', { class: 'desk-only' }, 'Enter')),
      h('button', { class: 'btn danger-text', type: 'button', onclick: discard }, 'Descartar'),
      h('span', { class: 'grow' }),
      h('span', { class: 'muted ib-hint' }, hint)));

  root.append(h('div', { class: 'ib-grid bleed' }, list, detail));
  if (text) requestAnimationFrame(() => text.dispatchEvent(new Event('input')));
}
