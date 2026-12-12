// Notas, ideias e decisões: lista à esquerda, editor à direita que salva sozinho.
// No celular, #/notas mostra a lista e #/notas/ID abre o editor em tela cheia.
import { h, NOTE_KINDS, kindLabel } from '../util.js';
import { icon } from '../icons.js';
import { S, byId, save, remove, colorOf } from '../store.js';
import { emptyState } from '../ui.js';
import { removeUndo } from '../forms.js';
import { refresh, setKeys, setNew, setFab } from '../router.js';
import { ago } from '../components.js';

const KIND_ICON = { nota: 1, ideia: 1, decisao: 1 };
const FILTERS = [['todas', 'Todas'], ['nota', 'Notas'], ['ideia', 'Ideias'], ['decisao', 'Decisões']];
let filter = 'todas';
let query = '';
let focusTitle = false;      // nota recém-criada: cursor no título
const drafts = new Set();    // notas criadas aqui; se ficarem vazias, somem ao sair delas

// gravação adiada enquanto digita (o objeto em S já muda na hora; o banco espera uma pausa)
let pending = null, timer = 0;
function flush() { clearTimeout(timer); const n = pending; pending = null; return n ? save('notes', n) : null; }
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

const isMobile = () => matchMedia('(max-width: 899px)').matches;
const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const preview = n => (n.body || '').replace(/\s*\n+\s*/g, ' ').trim();
const go = (id, push) => { const url = '#/notas/' + id; push ? (location.hash = url) : location.replace(url); };

async function newNote() {
  await flush();
  const n = await save('notes', { kind: FILTERS.some(([v]) => v === filter && v !== 'todas') ? filter : 'nota', title: '', body: '', projectId: '' });
  drafts.add(n.id); focusTitle = true; query = '';
  go(n.id, isMobile());
}

export function renderNotes(root, [id] = []) {
  root.classList.add('wide');
  flush();
  // rascunhos que ficaram vazios e não estão abertos: descarta
  for (const d of drafts) {
    const n = byId('notes', d);
    if (!n) drafts.delete(d);
    else if (d !== id && !n.title.trim() && !(n.body || '').trim()) { remove('notes', d); drafts.delete(d); }
  }

  const all = [...S.notes].sort((a, b) => b.updatedAt - a.updatedAt);
  setNew(newNote); setFab(newNote, 'Nova nota');

  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const decided = all.filter(n => n.kind === 'decisao' && n.createdAt >= +month).length;
  root.append(h('header', { class: 'page-head' },
    h('div', {}, h('h1', {}, 'Notas'),
      h('span', { class: 'eyebrow' }, [all.length ? `${all.length} ${all.length === 1 ? 'nota' : 'notas'}` : 'nenhuma nota', decided ? `${decided} ${decided === 1 ? 'decisão registrada' : 'decisões registradas'} este mês` : ''].filter(Boolean).join(' · '))),
    h('div', { class: 'head-actions' },
      h('button', { class: 'btn primary desk-only', type: 'button', onclick: newNote }, 'Nova nota', h('kbd', {}, 'N')))));

  if (!all.length) {
    root.append(emptyState('Sem notas ainda', 'Registre ideias, referências e o porquê das suas decisões.', 'Nova nota', newNote));
    setKeys({ n: newNote });
    return;
  }

  const shown = () => {
    const q = norm(query.trim());
    return all.filter(n => (filter === 'todas' || n.kind === filter) && (!q || norm(n.title + ' ' + n.body).includes(q)));
  };
  let cur = id ? byId('notes', id) : null;
  if (!cur && !isMobile()) cur = shown()[0] || null;
  const mobileEditor = isMobile() && cur;

  // ---------- lista ----------
  const listBox = h('div', { class: 'nt-items' });
  const segBox = h('div', { class: 'seg-group nt-filters', role: 'group', 'aria-label': 'Tipo' });
  const search = h('input', { type: 'search', class: 'nt-search', placeholder: 'Buscar nas notas…', value: query, 'aria-label': 'Buscar nas notas',
    oninput: e => { query = e.target.value; drawList(); },
    onkeydown: e => { if (e.key === 'Escape' && query) { e.stopPropagation(); query = ''; search.value = ''; drawList(); } } });

  function row(n) {
    const p = n.projectId ? byId('projects', n.projectId) : null;
    return h('button', { class: 'nt-row' + (n === cur ? ' on' : ''), type: 'button', 'data-id': n.id, 'aria-current': n === cur ? 'true' : null,
      onclick: () => go(n.id, isMobile()) },
      h('span', { class: 'nt-meta' }, icon(n.kind in KIND_ICON ? n.kind : 'nota', 12), h('span', { class: 'nt-kind' }, kindLabel(n.kind)),
        p ? h('span', { class: 'nt-proj pc-' + colorOf(p) }, '·', h('i', { class: 'sq' }), p.name) : null,
        h('span', { class: 'nt-when' }, ago(n.updatedAt))),
      h('span', { class: 'nt-title' + (n.title.trim() ? '' : ' untitled') }, n.title.trim() || 'Sem título'),
      preview(n) ? h('span', { class: 'nt-prev' }, preview(n)) : null);
  }
  function drawList() {
    const q = norm(query.trim());
    const byQ = all.filter(n => !q || norm(n.title + ' ' + n.body).includes(q));
    segBox.replaceChildren(...FILTERS.map(([v, l]) => h('button', { class: 'seg' + (filter === v ? ' on' : ''), type: 'button', 'aria-pressed': String(filter === v),
      onclick: () => { filter = v; drawList(); } }, l, ' ', h('span', { class: 'seg-n' }, byQ.filter(n => v === 'todas' || n.kind === v).length))));
    const list = shown();
    listBox.replaceChildren(...(list.length ? list.map(row) : [h('p', { class: 'muted nt-none' }, 'Nada encontrado para essa busca.')]));
  }
  drawList();

  const listCol = h('section', { class: 'nt-list', 'aria-label': 'Notas' },
    h('div', { class: 'nt-tools' }, search, segBox), listBox);

  // ---------- editor ----------
  let editor = null;
  if (cur) {
    const n = cur;
    const p = n.projectId ? byId('projects', n.projectId) : null;
    const a = ago(n.updatedAt);
    const status = h('span', { class: 'nt-status' }, `Editada ${/^\d/.test(a) ? 'há ' + a : a} · salva sozinha`);
    const listRow = () => listBox.querySelector(`[data-id="${n.id}"]`);
    const changed = () => {
      pending = n; clearTimeout(timer);
      status.textContent = 'Salvando…';
      timer = setTimeout(async () => { await flush(); status.textContent = 'Salva agora'; }, 500);
      const r = listRow(); if (r) r.replaceWith(row(n));
    };
    const escOut = e => { if (e.key === 'Escape') { e.preventDefault(); e.target.blur(); } };
    const title = h('input', { class: 'nt-ttl', value: n.title, placeholder: 'Título', 'aria-label': 'Título',
      oninput: () => { n.title = title.value; changed(); },
      onkeydown: e => { escOut(e); if (e.key === 'Enter') { e.preventDefault(); body.focus(); body.setSelectionRange(0, 0); } } });
    const body = h('textarea', { class: 'nt-body', value: n.body || '', placeholder: 'Escreva livremente…', 'aria-label': 'Texto da nota',
      oninput: () => { n.body = body.value; grow(); changed(); }, onkeydown: escOut });
    const grow = () => { body.style.height = 'auto'; body.style.height = Math.max(body.scrollHeight + 2, 260) + 'px'; };

    // tipo e projeto: gravam na hora e redesenham
    const setField = async patch => { await flush(); Object.assign(n, patch); await save('notes', n); refresh(); };
    const kinds = h('div', { class: 'seg-group', role: 'group', 'aria-label': 'Tipo da nota' },
      NOTE_KINDS.map(([v, l]) => h('button', { class: 'seg' + (n.kind === v ? ' on' : ''), type: 'button', 'aria-pressed': String(n.kind === v),
        onclick: () => n.kind !== v && setField({ kind: v }) }, l)));
    const projs = S.projects.filter(x => x.status !== 'concluido' || x.id === n.projectId).sort((a, b) => a.name.localeCompare(b.name));
    const projSel = h('label', { class: 'nt-psel pc-' + colorOf(p) }, h('i', { class: 'sq' }),
      h('select', { 'aria-label': 'Projeto', onchange: e => setField({ projectId: e.target.value }) },
        h('option', { value: '' }, 'Sem projeto'),
        projs.map(x => h('option', { value: x.id, selected: x.id === n.projectId }, x.name))));

    editor = h('section', { class: 'nt-editor', 'aria-label': 'Editor' },
      h('div', { class: 'nt-bar' }, kinds, projSel, status),
      title, body,
      h('div', { class: 'nt-foot' },
        p ? h('span', {}, 'Ligada a ', h('a', { href: '#/projeto/' + p.id }, p.name)) : h('span', {}, 'Nota solta'),
        h('span', { class: 'desk-only' }, h('kbd', {}, 'Esc'), ' sai do texto'),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn danger-text', type: 'button', onclick: async () => {
          await flush(); drafts.delete(n.id);
          const next = shown().filter(x => x !== n)[0];
          if (!isMobile() && next) location.replace('#/notas/' + next.id);
          else if (isMobile()) location.replace('#/notas');
          removeUndo('notes', n, 'Nota excluída');
        } }, 'Excluir')));
    requestAnimationFrame(() => { grow(); if (focusTitle) { focusTitle = false; title.focus(); } });
  }

  // ---------- teclado ----------
  const move = dir => {
    const list = shown(); if (!list.length) return;
    const i = list.indexOf(cur);
    const nx = list[i < 0 ? 0 : Math.min(list.length - 1, Math.max(0, i + dir))];
    if (nx && nx !== cur) go(nx.id, false);
  };
  setKeys({
    n: newNote,
    arrowdown: () => move(1), j: () => move(1), arrowup: () => move(-1), k: () => move(-1),
    enter: () => { if (/^(BUTTON|A)$/.test(document.activeElement?.tagName)) return false; root.querySelector('.nt-body')?.focus(); },
    f: () => { search.focus(); search.select(); }
  });

  if (mobileEditor) {
    root.querySelector('.page-head').replaceWith(h('header', { class: 'page-head' },
      h('div', { class: 'crumbs' }, h('a', { href: '#/notas' }, h('span', { class: 'mob-back' }, icon('back', 16)), 'Notas'))));
    root.append(h('div', { class: 'bleed' }, editor));
  } else {
    root.append(h('div', { class: 'nt-grid bleed' }, listCol, editor || h('p', { class: 'muted nt-pick' }, 'Escolha uma nota na lista.')));
  }
}
