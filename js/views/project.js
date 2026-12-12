// Detalhe de um projeto: cabeçalho com status e prazo, métricas, próxima ação, tarefas, notas e links.
import { h, STATUS, kindLabel, today, diffDays, shortDate } from '../util.js';
import { icon } from '../icons.js';
import { S, byId, save, colorOf } from '../store.js';
import { taskRow, ring, ago, timeline, searchBtn } from '../components.js';
import { toast } from '../ui.js';
import { projectForm, noteForm, linkForm } from '../forms.js';
import { refresh, setFab, setNew, setKeys } from '../router.js';

const showDone = new Set(); // projetos com as concluídas abertas
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const host = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

function dueText(p) {
  if (!p.due) return h('span', {}, 'Sem prazo');
  const n = diffDays(p.due, today());
  const rel = n === 0 ? 'hoje' : n > 0 ? `em ${plural(n, 'dia', 'dias')}` : `atrasado há ${plural(-n, 'dia', 'dias')}`;
  return h('span', { class: n < 0 && p.status !== 'concluido' ? 'warn-text' : '' }, 'Prazo ', h('strong', {}, shortDate(p.due)), ' · ' + rel);
}

// próxima ação: cartão em destaque; clicar transforma em campo (Enter salva, Esc cancela)
function nextBox(p) {
  const label = h('p', { class: 'next-l' }, 'Próxima ação');
  const box = h('div', { class: 'next-box', role: 'button', tabindex: '0', title: 'Clique para editar',
    onclick: () => edit(), onkeydown: e => { if (e.key === 'Enter' && e.target === box) { e.preventDefault(); edit(); } } },
    label, p.nextAction ? h('p', { class: 'next-v' }, p.nextAction) : h('p', { class: 'next-v empty' }, 'Qual é o próximo passo concreto?'));
  let editing = false;
  function edit() {
    if (editing) return; editing = true;
    let finished = false; // Enter, Esc ou sair do campo: só a primeira conta
    const commit = async keep => {
      if (finished) return; finished = true;
      const v = inp.value.trim();
      if (keep && v !== (p.nextAction || '')) { await save('projects', { ...p, nextAction: v }); toast('Próxima ação salva'); }
      refresh();
    };
    const inp = h('input', { value: p.nextAction || '', placeholder: 'Qual é o próximo passo concreto?', 'aria-label': 'Próxima ação',
      onkeydown: e => { if (e.key === 'Escape') commit(false); },
      onblur: () => commit(true) });
    box.replaceChildren(label, h('form', { onsubmit: e => { e.preventDefault(); commit(true); } }, inp));
    inp.focus(); inp.select();
  }
  return box;
}

export function renderProject(root, [id]) {
  const p = byId('projects', id);
  if (!p) {
    root.append(h('p', { class: 'muted pad' }, 'Projeto não encontrado.'), h('a', { class: 'btn', href: '#/projetos' }, 'Voltar'));
    return;
  }
  root.classList.add('wide');
  const pc = 'pc-' + colorOf(p);
  const t = today();
  const tasks = S.tasks.filter(x => x.projectId === p.id);
  const open = tasks.filter(x => !x.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const done = tasks.filter(x => x.done).sort((a, b) => (b.doneAt || b.updatedAt) - (a.doneAt || a.updatedAt));
  const late = open.filter(x => x.due && x.due < t);
  const notes = S.notes.filter(n => n.projectId === p.id).sort((a, b) => b.updatedAt - a.updatedAt);
  const links = p.links || [];
  const area = byId('areas', p.areaId);

  const taskInput = h('input', { class: 'add-in', placeholder: 'Nova tarefa… Enter para adicionar', 'aria-label': 'Nova tarefa' });
  const focusTask = () => { taskInput.focus(); taskInput.scrollIntoView({ block: 'center' }); };
  setFab(focusTask, 'Nova tarefa neste projeto');
  setNew(focusTask);
  setKeys({ e: () => projectForm(p), n: () => noteForm({ projectId: p.id }) });

  // ---- cabeçalho ----
  root.append(h('header', { class: 'page-head' },
    h('div', { class: 'crumbs' }, h('a', { href: '#/projetos' }, h('span', { class: 'mob-back' }, icon('back', 16)), 'Projetos'), h('span', { class: 'sep', 'aria-hidden': 'true' }, '›'), h('span', { class: 'cur' }, p.name)),
    h('div', { class: 'head-actions' },
      searchBtn(),
      h('button', { class: 'btn', type: 'button', onclick: () => projectForm(p), title: 'Editar projeto' }, 'Editar', h('kbd', { class: 'desk-only' }, 'E')),
      h('button', { class: 'btn primary desk-only', type: 'button', onclick: focusTask }, 'Nova tarefa', h('kbd', {}, 'C')))));

  root.append(h('section', { class: 'proj-hero bleed ' + pc },
    h('div', { class: 'ph-title' }, h('i', { class: 'sq' }), h('h1', {}, p.name)),
    h('div', { class: 'ph-meta' },
      area ? h('span', {}, area.name) : null,
      h('div', { class: 'seg-group', role: 'radiogroup', 'aria-label': 'Status' }, STATUS.map(([v, l]) =>
        h('button', { class: 'seg s-' + v + (p.status === v ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(p.status === v),
          onclick: async () => {
            if (p.status === v) return;
            const before = p.status;
            await save('projects', { ...p, status: v }); refresh();
            if (v === 'concluido') toast('Projeto concluído', { label: 'Desfazer', run: async () => { await save('projects', { ...p, status: before }); refresh(); } });
          } }, l))),
      dueText(p)),
    p.description ? h('p', { class: 'ph-desc' }, p.description) : null));

  // ---- métricas ----
  let tl;
  if (p.due) {
    const firstDue = open.reduce((m, x) => x.due && x.due < m ? x.due : m, t);
    const end = p.due > firstDue ? p.due : firstDue;
    tl = h('div', { class: 'metric tl-metric' }, h('p', { class: 'metric-l', style: 'margin:0 0 18px' }, 'Até o prazo do projeto'),
      timeline(firstDue < p.due ? firstDue : t, end, [
        ...open.filter(x => x.due).map(x => ({ date: x.due, cls: x.due < t ? 'warn dot' : pc + ' dot', title: `${x.title} · ${shortDate(x.due)}` })),
        { date: p.due, cls: pc + ' deadline', title: 'Prazo do projeto', label: shortDate(p.due) }]));
  } else {
    tl = h('div', { class: 'metric tl-metric' }, h('p', { class: 'metric-l', style: 'margin:0' }, 'Sem prazo definido'),
      h('button', { class: 'link-btn', type: 'button', onclick: () => projectForm(p) }, 'Definir um prazo'));
  }
  root.append(h('div', { class: 'metrics bleed top-line' },
    h('div', { class: 'metric ring ' + pc }, ring(done.length, tasks.length, `${done.length} de ${tasks.length} tarefas feitas`),
      h('div', {}, h('p', { class: 'metric-v' }, done.length, ' ', h('small', {}, `de ${tasks.length}`)), h('p', { class: 'metric-l' }, 'tarefas feitas'))),
    h('div', { class: 'metric late' + (late.length ? '' : ' zero') }, h('p', { class: 'metric-v' }, late.length), h('p', { class: 'metric-l' }, late.length === 1 ? 'atrasada' : 'atrasadas')),
    tl));

  // ---- tarefas ----
  const isOpen = showDone.has(p.id);
  const main = h('section', { class: 'proj-main' },
    nextBox(p),
    h('div', { class: 'sec-row' }, h('h2', {}, 'Tarefas'), h('span', { class: 'muted' }, open.length ? plural(open.length, 'aberta', 'abertas') : (tasks.length ? 'tudo concluído' : ''))),
    h('form', { class: 'add-form', onsubmit: async e => {
      e.preventDefault();
      const title = taskInput.value.trim();
      if (!title) return;
      await save('tasks', { projectId: p.id, title, done: false, due: '' });
      refresh();
      document.querySelector('#view .add-in')?.focus();
    } }, taskInput),
    open.length ? h('ul', { class: 'list flat' }, open.map(x => taskRow(x))) : (tasks.length ? null : h('p', { class: 'note-line' }, 'Nenhuma tarefa ainda. Comece pela próxima ação.')),
    done.length ? h('button', { class: 'done-toggle', type: 'button', 'aria-expanded': String(isOpen),
      onclick: () => { isOpen ? showDone.delete(p.id) : showDone.add(p.id); refresh(); } }, `${isOpen ? '▾' : '▸'} ${plural(done.length, 'concluída', 'concluídas')}`) : null,
    isOpen && done.length ? h('ul', { class: 'list flat' }, done.map(x => taskRow(x))) : null);

  // ---- notas e links ----
  const side = h('aside', { class: 'proj-side' },
    h('div', {},
      h('div', { class: 'side-h' }, h('h2', {}, `Notas e decisões · ${notes.length}`), h('kbd', { class: 'desk-only' }, 'N'),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Nova nota', title: 'Nova nota  N', onclick: () => noteForm({ projectId: p.id }) }, icon('plus', 16))),
      notes.length ? notes.map(n => h('a', { class: 'note-card', href: '#/notas/' + n.id },
        h('span', { class: 'nc-top' }, h('span', { class: 'nc-kind' }, kindLabel(n.kind)), h('span', {}, ago(n.updatedAt))),
        h('span', { class: 'nc-title' }, n.title),
        n.body ? h('span', { class: 'nc-body' }, n.body) : null))
        : h('p', { class: 'muted' }, 'Registre ideias e o porquê das decisões.')),
    h('div', {},
      h('div', { class: 'side-h' }, h('h2', {}, `Links · ${links.length}`),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Novo link', title: 'Novo link', onclick: () => linkForm(p) }, icon('plus', 16))),
      links.length ? links.map((l, i) => h('div', { class: 'link-row' },
        h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, icon('link', 14), h('span', { class: 'lr-t' }, l.title), h('span', { class: 'lr-h' }, host(l.url))),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Editar link', onclick: () => linkForm(p, i) }, icon('edit', 14))))
        : h('p', { class: 'muted' }, 'Pastas, arquivos na nuvem, referências.')));

  root.append(h('div', { class: 'proj-grid bleed' }, main, side));
}
