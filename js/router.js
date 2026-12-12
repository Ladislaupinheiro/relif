// Roteador por hash: #/projetos, #/projeto/ID ...
import { h, today } from './util.js';
import { icon } from './icons.js';
import { S, colorOf } from './store.js';
import { getPref } from './prefs.js';
import { quickCapture, taskForm } from './forms.js';
import { renderSearch } from './views/search.js';
import { renderToday } from './views/today.js';
import { renderProjects } from './views/projects.js';
import { renderProject } from './views/project.js';
import { renderAgenda } from './views/agenda.js';
import { renderNotes } from './views/notes.js';
import { renderInbox } from './views/inbox.js';
import { renderSettings } from './views/settings.js';

const ROUTES = {
  '': [renderToday, 'Hoje', 'today'],
  hoje: [renderToday, 'Hoje', 'today'],
  projetos: [renderProjects, 'Projetos', 'projects'],
  projeto: [renderProject, 'Projeto', 'projects'],
  agenda: [renderAgenda, 'Agenda', 'agenda'],
  notas: [renderNotes, 'Notas', 'notes'],
  entrada: [renderInbox, 'Caixa de entrada', 'inbox'],
  busca: [renderSearch, 'Buscar', 'search'],
  ajustes: [renderSettings, 'Ajustes', 'settings']
};

let lastHash = null;

// menu: lateral no computador (com contagens e projetos), barra inferior no celular.
// É refeito a cada render para as contagens acompanharem os dados.
function buildNav(navKey, projectId) {
  const nav = document.getElementById('nav');
  const t = today();
  const live = S.projects.filter(p => p.status !== 'concluido');
  const counts = { today: S.tasks.filter(x => !x.done && x.due && x.due <= t).length, inbox: S.inbox.length, projects: live.length };
  // short: rótulo curto para a barra de baixo do celular
  const link = (path, label, ic, cls = '', extra = null, short = null) => h('a', { href: '#/' + path, 'data-route': ic, title: label,
    class: [cls, navKey === ic ? 'active' : ''].filter(Boolean).join(' ') || null, 'aria-current': navKey === ic ? 'page' : null },
    icon(ic, 20), h('span', { class: 'lbl' }, short ? [h('span', { class: 'lbl-d' }, label), h('span', { class: 'lbl-m' }, short)] : label), extra);
  const n = (v, warn) => v ? h('span', { class: 'n' + (warn ? ' warn' : '') }, v) : null;

  const projs = live.sort((a, b) => (b.status === 'andamento') - (a.status === 'andamento') || a.name.localeCompare(b.name)).slice(0, 10).map(p => {
    const ts = S.tasks.filter(x => x.projectId === p.id), pct = ts.length ? Math.round(ts.filter(x => x.done).length / ts.length * 100) : 0;
    return h('a', { href: '#/projeto/' + p.id, class: 'nav-proj desk pc-' + colorOf(p) + (p.id === projectId ? ' active' : ''), title: p.name },
      h('i', { class: 'sq' }), h('span', { class: 'lbl' }, p.name), h('span', { class: 'mini', 'aria-hidden': 'true' }, h('i', { style: `width:${pct}%` })));
  });

  nav.replaceChildren(...[
    h('div', { class: 'brand' }, h('span', { class: 'brand-mark' }), h('span', { class: 'brand-name' }, 'Relif'),
      h('button', { class: 'nav-toggle', type: 'button', onclick: toggleNav }, icon('chevL', 16))),
    link('busca', 'Buscar', 'search', 'nav-search desk', h('kbd', {}, '/')),
    link('hoje', 'Hoje', 'today', '', n(counts.today)),
    link('entrada', 'Caixa de entrada', 'inbox', '', [n(counts.inbox, true),
      counts.inbox ? h('span', { class: 'badge', 'aria-label': `${counts.inbox} para organizar` }, counts.inbox) : null], 'Entrada'),
    link('projetos', 'Projetos', 'projects', '', n(counts.projects)),
    link('agenda', 'Agenda', 'agenda'),
    link('notas', 'Notas', 'notes'),
    projs.length ? h('p', { class: 'nav-label desk' }, 'Projetos') : null,
    projs,
    link('ajustes', 'Ajustes', 'settings', 'nav-settings')
  ].flat().filter(Boolean)); // replaceChildren não aceita listas nem nulos (viram texto)
  syncNavToggle();
}

export function refresh() { render(); }

// tecla C: "nova coisa" da tela (padrão: nova tarefa)
let newAct = null;
export function setNew(fn) { newAct = fn; }

// atalhos próprios de cada tela ({ tecla: função }), trocados a cada render
let viewKeys = {};
export function setKeys(map) { viewKeys = map || {}; }
export const viewKey = k => viewKeys[k];
export const newClick = () => (newAct || (() => taskForm({})))();

// botão flutuante: cada tela escolhe a ação (padrão: captura rápida); fn nulo esconde o botão
let fabAct = quickCapture;
export function setFab(fn, label = 'Captura rápida') {
  fabAct = fn;
  const f = document.getElementById('fab'); if (!f) return;
  f.hidden = !fn; f.setAttribute('aria-label', label); f.title = label;
}
export const fabClick = () => fabAct && fabAct();

export function render() {
  const [seg, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  const [view, title, navKey] = ROUTES[seg] || ROUTES[''];
  const root = document.getElementById('view');
  const keep = location.hash === lastHash ? window.scrollY : 0;
  lastHash = location.hash;
  root.replaceChildren();
  root.className = 'view';
  setFab(quickCapture);
  setNew(null);
  setKeys(null);
  view(root, rest);
  document.title = (title === 'Hoje' ? '' : title + ' · ') + 'Relif';
  buildNav(navKey, seg === 'projeto' ? rest[0] : null);
  window.scrollTo(0, keep);
  requestAnimationFrame(() => sideScroll(root));
}

// abas e segmentos que rolam de lado (celular): mantém a opção escolhida à vista
// e marca de que lado há mais opções escondidas, para o CSS esfumar aquela borda
function sideScroll(root) {
  for (const el of root.querySelectorAll('.tabs, .seg-group')) {
    if (el.dataset.side) continue;
    el.dataset.side = '1';
    const mark = () => {
      const more = el.scrollWidth - el.clientWidth > 2;
      el.classList.toggle('more-l', more && el.scrollLeft > 2);
      el.classList.toggle('more-r', more && el.scrollLeft < el.scrollWidth - el.clientWidth - 2);
    };
    const on = el.querySelector('.on');
    if (on && el.scrollWidth > el.clientWidth) el.scrollLeft = Math.max(0, on.offsetLeft - el.offsetLeft - 24);
    el.addEventListener('scroll', mark, { passive: true });
    mark();
  }
}

export function start() {
  // tela inicial escolhida em Ajustes (só quando o app abre sem rota)
  const home = getPref('start');
  if (!location.hash && home !== 'hoje' && ROUTES[home]) location.hash = '#/' + home;
  addEventListener('hashchange', render);
  render();
}

// menu lateral retrátil (desktop): estado guardado no aparelho
function toggleNav() {
  const el = document.documentElement;
  const collapsed = el.dataset.nav !== 'collapsed';
  collapsed ? (el.dataset.nav = 'collapsed') : delete el.dataset.nav;
  try { collapsed ? localStorage.setItem('relif-nav', 'collapsed') : localStorage.removeItem('relif-nav'); } catch {}
  syncNavToggle();
}
function syncNavToggle() {
  const collapsed = document.documentElement.dataset.nav === 'collapsed';
  const b = document.querySelector('#nav .nav-toggle'); if (!b) return;
  b.replaceChildren(icon(collapsed ? 'chevR' : 'chevL', 16));
  b.setAttribute('aria-label', collapsed ? 'Expandir menu' : 'Recolher menu');
  b.setAttribute('aria-expanded', String(!collapsed));
  b.title = b.getAttribute('aria-label');
}
