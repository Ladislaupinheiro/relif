// Tela "Hoje": o que fazer agora (lista), a semana (arrastar para reagendar) e as próximas ações.
import { h, today, addDays, diffDays, parseDate, relDate, dueClass, longDate, isToday, WEEKDAYS } from '../util.js';
import { icon } from '../icons.js';
import { avatarPicker } from '../prefs.js';
import { refresh, setNew } from '../router.js';
import { S, byId, setMeta, colorOf } from '../store.js';
import { taskRow, searchBtn, ring, weekColumn } from '../components.js';
import { emptyState } from '../ui.js';
import { projectForm, taskForm } from '../forms.js';

const STALE_DAYS = 14;
const BACKUP_DAYS = 14;
const WEEK_MAX = 8; // blocos por dia antes de "+N"

const projOf = t => t.projectId ? byId('projects', t.projectId) : null;
const pcOf = t => 'pc-' + colorOf(projOf(t));
const byDue = (a, b) => a.due.localeCompare(b.due);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const ageDays = p => Math.floor((Date.now() - p.updatedAt) / 864e5);

// ---------- peças ----------
function projectDueRow(p) {
  return h('li', { class: 'task' },
    h('span', { class: 'proj-ic pc-' + colorOf(p), style: 'color:var(--pc)' }, icon('flag', 15)),
    h('a', { class: 'task-main', href: '#/projeto/' + p.id }, h('span', { class: 'task-title' }, 'Prazo do projeto: ' + p.name)),
    h('span', { class: 'due-btn ' + dueClass(p.due) }, relDate(p.due)));
}

function group(title, openCount, rows, cls = '') {
  return [
    h('h2', { class: 'grp ' + cls }, title, h('span', { class: 'count' }, openCount)),
    h('ul', { class: 'list' }, rows)
  ];
}

// ---------- tela ----------
export function renderToday(root) {
  const t = today();
  root.classList.add('wide');
  setNew(() => taskForm({ due: t }));

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Bom dia' : hour < 19 ? 'Boa tarde' : 'Boa noite';
  root.append(h('header', { class: 'page-head' },
    h('div', {}, h('h1', {}, 'Hoje'), h('span', { class: 'eyebrow' }, `${S.meta.name ? `${greet}, ${S.meta.name}` : greet} · ${longDate()}`)),
    h('div', { class: 'head-actions' },
      searchBtn(),
      h('button', { class: 'btn primary desk-only', type: 'button', onclick: () => taskForm({ due: t }), title: 'Nova tarefa para hoje' }, 'Nova tarefa', h('kbd', {}, 'C')),
      avatarPicker(28, refresh))));

  if (!S.projects.length && !S.tasks.length) {
    root.append(emptyState('Tudo limpo', 'Crie seu primeiro projeto para começar.', 'Novo projeto', () => projectForm({})));
    return;
  }

  // ---- dados ----
  const open = S.tasks.filter(x => !x.done);
  const live = S.projects.filter(p => p.status !== 'concluido');
  const withDue = live.filter(p => p.due);
  const week = Array.from({ length: 7 }, (_, i) => addDays(t, i));
  const late = open.filter(x => x.due && x.due < t).sort(byDue);
  const nowOpen = open.filter(x => x.due === t);
  const doneToday = S.tasks.filter(x => x.done && isToday(x.doneAt));
  const soon = open.filter(x => x.due > t && x.due <= addDays(t, 7)).sort(byDue);
  const stale = live.filter(p => p.status === 'andamento' && ageDays(p) > STALE_DAYS).sort((a, b) => a.updatedAt - b.updatedAt);
  const nexts = live.filter(p => p.status === 'andamento' && p.nextAction);

  // ---- métricas ----
  const total = nowOpen.length + doneToday.length;
  const lateAge = late.length ? diffDays(t, late[0].due) : 0;
  root.append(h('div', { class: 'metrics bleed' },
    h('div', { class: 'metric ring' }, ring(doneToday.length, total, `${doneToday.length} de ${total} feitas hoje`),
      h('div', {}, h('p', { class: 'metric-v' }, doneToday.length, ' ', h('small', {}, `de ${total}`)), h('p', { class: 'metric-l' }, 'feitas hoje'))),
    h('div', { class: 'metric late' + (late.length ? '' : ' zero') },
      h('p', { class: 'metric-v' }, late.length),
      h('p', { class: 'metric-l' }, late.length ? `${late.length === 1 ? 'atrasada' : 'atrasadas'} · a mais antiga há ${plural(lateAge, 'dia', 'dias')}` : 'nada atrasado')),
    h('div', { class: 'metric load' },
      h('p', { class: 'metric-l', style: 'margin:0' }, 'Carga da semana'),
      h('div', { class: 'load-bars' }, week.map((d, i) => {
        const ts = open.filter(x => x.due === d);
        return h('div', { class: 'load-day' + (i === 0 ? ' is-today' : ''), title: `${relDate(d)}: ${plural(ts.length, 'tarefa', 'tarefas')}` },
          h('div', { class: 'load-stack' }, ts.slice(0, 4).map(x => h('i', { class: pcOf(x) }))),
          h('span', {}, WEEKDAYS[parseDate(d).getDay()][0]));
      }))),
    stale.length
      ? h('a', { class: 'metric stale', href: '#/projeto/' + stale[0].id },
          h('p', { class: 'metric-v' }, stale.length),
          h('p', { class: 'metric-l' }, `parado: ${stale[0].name}, ${ageDays(stale[0])} dias`))
      : h('div', { class: 'metric stale' }, h('p', { class: 'metric-v', style: 'color:var(--faint)' }, 0), h('p', { class: 'metric-l' }, 'nenhum projeto parado'))));

  // ---- avisos ----
  if (S.inbox.length) {
    root.append(h('a', { class: 'banner mobile-only', href: '#/entrada', style: 'display:flex' }, icon('inbox', 18),
      h('span', {}, `${plural(S.inbox.length, 'item', 'itens')} na caixa de entrada para organizar`), icon('chevR', 16)));
  }
  // lembrete de backup: os dados vivem só neste aparelho
  const hasData = S.projects.length || S.tasks.length || S.notes.length;
  if (hasData && !S.meta.lastBackup && !S.meta.backupBase) setMeta('backupBase', Date.now());
  const since = S.meta.lastBackup || S.meta.backupBase;
  const bdays = since ? Math.floor((Date.now() - since) / 864e5) : 0;
  if (hasData && bdays >= BACKUP_DAYS && !(S.meta.backupSnooze > Date.now())) {
    root.append(h('div', { class: 'banner warn' }, icon('inbox', 18),
      h('a', { href: '#/ajustes' }, S.meta.lastBackup ? `Último backup há ${bdays} dias. Seus dados ficam só neste aparelho.` : 'Você ainda não fez backup. Seus dados ficam só neste aparelho.'),
      h('button', { class: 'btn', type: 'button', onclick: async () => { await setMeta('backupSnooze', Date.now() + 7 * 864e5); refresh(); } }, 'Depois')));
  }

  // ---- lista ----
  const rows = (tasks, dues) => [
    ...dues.map(p => ({ due: p.due, el: projectDueRow(p) })),
    ...tasks.map(x => ({ due: x.due, el: taskRow(x, { showProject: true, drag: true }) }))
  ].sort(byDue).map(i => i.el);
  const lateDues = withDue.filter(p => p.due < t), nowDues = withDue.filter(p => p.due === t), soonDues = withDue.filter(p => p.due > t && p.due <= addDays(t, 7));
  const nowRows = [...rows(nowOpen, nowDues), ...doneToday.map(x => taskRow(x, { showProject: true }))];

  const list = h('section', { class: 'today-list', 'aria-label': 'Tarefas' },
    late.length || lateDues.length ? group('Atrasado', late.length + lateDues.length, rows(late, lateDues), 'late') : null,
    nowRows.length ? group('Hoje', nowOpen.length + nowDues.length, nowRows)
      : [h('h2', { class: 'grp' }, 'Hoje'), h('p', { class: 'note-line' }, late.length ? 'Nada novo vence hoje.' : 'Nada vence hoje. Respire.')],
    soon.length || soonDues.length ? group('Próximos 7 dias', soon.length + soonDues.length, rows(soon, soonDues)) : null,
    h('p', { class: 'kbd-hints' }, h('kbd', {}, 'C'), ' nova · ', h('kbd', {}, '/'), ' buscar · ', h('kbd', {}, 'X'), ' concluir · ', h('kbd', {}, 'D'), ' prazo · arraste para a semana'));

  // ---- semana + próximas ações ----
  const side = h('section', { class: 'week' },
    h('div', { class: 'week-wrap' },
      h('div', { class: 'week-head' }, h('h2', {}, 'Esta semana'), h('span', { class: 'muted' }, 'Arraste uma tarefa para outro dia')),
      h('div', { class: 'week-board' }, week.map(d => weekColumn(d, withDue, WEEK_MAX)))),
    nexts.length ? h('div', { class: 'next-sec' },
      h('h2', { class: 'sec-h' }, 'Próximas ações'),
      h('div', { class: 'next-cards' }, nexts.map(p => h('a', { class: 'next-card', href: '#/projeto/' + p.id },
        h('span', { class: 'ptag pc-' + colorOf(p) }, h('i', { class: 'sq' }), h('span', {}, p.name)),
        h('p', {}, p.nextAction))))) : null);

  root.append(h('div', { class: 'today-grid bleed' }, list, side));
}
