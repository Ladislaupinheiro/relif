// Ajustes: seções em cartões com navegação lateral (no computador). Tudo muda na hora.
import { h, iso } from '../util.js';
import { icon } from '../icons.js';
import { S, save, saveQuiet, removeArea, exportData, importData, wipe, setMeta, colorOf } from '../store.js';
import { sheet, field, toast, confirmBox } from '../ui.js';
import { enableNotifications, notifySupported } from '../notify.js';
import { refresh, setFab } from '../router.js';
import { colorPicker } from '../forms.js';
import { avatarPicker, ACCENTS, SIZES, STARTS, getPref, setPref, syncThemeColor } from '../prefs.js';

const BACKUP_WARN_DAYS = 14;
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = isMac ? '⌘' : 'Ctrl';

const SECTIONS = [
  ['perfil', 'Perfil'], ['aparencia', 'Aparência'], ['cores', 'Cores dos projetos'], ['areas', 'Áreas'],
  ['lembretes', 'Lembretes'], ['atalhos', 'Atalhos', 'desk-only'], ['dados', 'Dados e backup']
];

function setTheme(v) {
  // escuro é o padrão: só claro e automático ficam guardados
  document.documentElement.dataset.theme = v;
  try { v === 'dark' ? localStorage.removeItem('relif-theme') : localStorage.setItem('relif-theme', v); } catch {}
  syncThemeColor();
}
function setNav(collapsed) {
  const el = document.documentElement;
  collapsed ? (el.dataset.nav = 'collapsed') : delete el.dataset.nav;
  try { collapsed ? localStorage.setItem('relif-nav', 'collapsed') : localStorage.removeItem('relif-nav'); } catch {}
}

function areaForm(a) {
  sheet('Editar área', close => {
    const name = h('input', { required: true, value: a.name, autofocus: true });
    const color = h('input', { type: 'color', value: a.color });
    return h('form', { class: 'form', onsubmit: async e => { e.preventDefault(); await save('areas', { ...a, name: name.value.trim(), color: color.value }); close(); refresh(); } },
      field('Nome', name), field('Cor', color),
      h('div', { class: 'actions' },
        h('button', { class: 'btn danger-text', type: 'button', onclick: async () => {
          if (!await confirmBox(`Excluir a área "${a.name}"? Os projetos dela ficam sem área.`)) return;
          close(); await removeArea(a.id); refresh();
        } }, 'Excluir'),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancelar'),
        h('button', { class: 'btn primary', type: 'submit' }, 'Salvar')));
  });
}

// linha: rótulo + explicação à esquerda, controle à direita
const row = (label, hint, control, cls = '') => h('div', { class: 'set-row ' + cls },
  h('span', { class: 'set-l' }, h('span', { class: 'set-t' }, label), hint ? h('span', { class: 'set-h' }, hint) : null), control);
const seg = (label, opts, cur, pick) => h('div', { class: 'seg-group', role: 'group', 'aria-label': label },
  opts.map(([v, l]) => h('button', { class: 'seg' + (cur === v ? ' on' : ''), type: 'button', 'aria-pressed': String(cur === v), onclick: () => { if (cur !== v) { pick(v); refresh(); } } }, l)));
const section = (id, title, ...kids) => h('section', { class: 'set-sec ' + (SECTIONS.find(s => s[0] === id)[2] || ''), id: 'set-' + id, 'aria-labelledby': 'set-h-' + id },
  h('h2', { class: 'set-title', id: 'set-h-' + id }, title), ...kids);

export function renderSettings(root) {
  root.classList.add('wide');
  setFab(null);
  root.append(h('header', { class: 'page-head' },
    h('div', {}, h('h1', {}, 'Ajustes'), h('span', { class: 'eyebrow' }, 'tudo fica salvo neste aparelho'))));

  // ---- perfil ----
  const name = h('input', { class: 'name-in', placeholder: 'Seu nome', value: S.meta.name || '', maxlength: 40,
    onchange: async e => { await setMeta('name', e.target.value.trim()); toast('Nome salvo'); } });
  const perfil = section('perfil', 'Perfil', h('div', { class: 'set-card set-profile' },
    avatarPicker(48, refresh),
    h('label', { class: 'field' }, h('span', {}, 'Nome na saudação'), name),
    h('span', { class: 'set-h' }, S.meta.avatar ? 'Toque na foto para trocar · ' : 'Toque no círculo para pôr uma foto',
      S.meta.avatar ? h('a', { href: '#', class: 'danger-text', onclick: async e => { e.preventDefault(); await setMeta('avatar', null); refresh(); } }, 'Remover') : null)));

  // ---- aparência ----
  const theme = document.documentElement.dataset.theme || 'dark';
  const aparencia = section('aparencia', 'Aparência', h('div', { class: 'set-card' },
    row('Tema', 'Escuro é o padrão. Automático segue o sistema do aparelho.', seg('Tema', [['dark', 'Escuro'], ['light', 'Claro'], ['auto', 'Automático']], theme, setTheme)),
    row('Cor de destaque', 'Botões, seleção e marcas de hoje.', h('div', { class: 'accents', role: 'radiogroup', 'aria-label': 'Cor de destaque' },
      ACCENTS.map(([v, l, c]) => h('button', { class: 'accent-sw' + (getPref('accent') === v ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(getPref('accent') === v),
        'aria-label': l, title: l, style: `--sw:${c}`, onclick: () => { setPref('accent', v); refresh(); } })))),
    row('Tamanho do texto', 'Muda tudo junto, mantendo a densidade.', seg('Tamanho do texto', SIZES, getPref('size'), v => setPref('size', v))),
    row('Menu lateral', 'Recolhido mostra só os ícones.', seg('Menu lateral', [['open', 'Expandido'], ['collapsed', 'Recolhido']],
      document.documentElement.dataset.nav === 'collapsed' ? 'collapsed' : 'open', v => setNav(v === 'collapsed')), 'desk-only'),
    row('Tela inicial', 'Onde o app abre.', seg('Tela inicial', STARTS, getPref('start'), v => setPref('start', v)))));

  // ---- cores dos projetos ----
  const areaName = id => S.areas.find(a => a.id === id)?.name || 'Sem área';
  const projs = S.projects.filter(p => p.status !== 'concluido')
    .sort((a, b) => areaName(a.areaId).localeCompare(areaName(b.areaId)) || a.name.localeCompare(b.name));
  const cores = section('cores', 'Cores dos projetos', projs.length ? h('div', { class: 'set-card' },
    projs.map(p => row(h('span', { class: 'pchip pc-' + colorOf(p) }, p.name), areaName(p.areaId),
      colorPicker(colorOf(p), async c => { await saveQuiet('projects', { ...p, color: c }); refresh(); }), 'set-color')))
    : h('p', { class: 'set-empty' }, 'Os projetos ativos aparecem aqui.'));

  // ---- áreas ----
  const areas = section('areas', 'Áreas', S.areas.length ? h('div', { class: 'set-card' },
    S.areas.map(a => {
      const n = S.projects.filter(p => p.areaId === a.id).length;
      return row(h('span', { class: 'set-area' }, h('i', { class: 'dot', style: `background:${a.color}` }), a.name), `${n} ${n === 1 ? 'projeto' : 'projetos'}`,
        h('button', { class: 'btn', type: 'button', onclick: () => areaForm(a) }, 'Editar'));
    }))
    : h('p', { class: 'set-empty' }, 'As áreas agrupam seus projetos. Crie uma ao criar um projeto.'));

  // ---- lembretes ----
  const perm = notifySupported() ? Notification.permission : 'unsupported';
  const on = !!S.meta.notify && perm === 'granted';
  const blocked = perm === 'unsupported' || perm === 'denied';
  const lembretes = section('lembretes', 'Lembretes', h('div', { class: 'set-card' },
    row('Aviso diário',
      perm === 'unsupported' ? 'Este navegador não mostra notificações.'
        : perm === 'denied' ? 'Notificações bloqueadas nas permissões do navegador.'
          : 'O que vence hoje e o que está atrasado, ao abrir o app.',
      h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': 'Aviso diário', disabled: blocked,
        onclick: async () => {
          if (on) await setMeta('notify', false);
          else { const r = await enableNotifications(); if (r !== 'granted') toast('O navegador não liberou as notificações'); }
          refresh();
        } }, h('i')))));

  // ---- atalhos ----
  const KEYS = [
    ['Nova tarefa (ou o item da tela)', 'C'], ['Buscar', `/  ·  ${MOD} K`],
    ['Concluir a tarefa sob o mouse', 'X'], ['Mudar o prazo', 'D'],
    ['Novo projeto (Projetos)', 'P'], ['Mudar status (Projetos)', 'S'],
    ['Nova nota (Notas, Projeto)', 'N'], ['Editar projeto', 'E'],
    ['Andar pela lista', '↑ ↓'], ['Mês · Semana (Agenda)', 'M · W'],
    ['Voltar para hoje (Agenda)', 'T'], ['Fechar janela · sair do campo', 'Esc']
  ];
  const atalhos = section('atalhos', 'Atalhos', h('div', { class: 'set-card set-keys' },
    KEYS.map(([w, k]) => h('span', { class: 'key-row' }, h('span', {}, w), h('kbd', {}, k)))));

  // ---- dados ----
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const json = JSON.parse(await f.text());
      if (!await confirmBox('Importar substitui TODOS os dados atuais pelos do arquivo. Continuar?', 'Importar')) return;
      await importData(json); refresh(); toast('Backup importado');
    } catch (err) { toast('Falha ao importar: ' + err.message); }
    e.target.value = '';
  } });
  const hasData = S.projects.length + S.tasks.length + S.notes.length > 0;
  const days = S.meta.lastBackup ? Math.floor((Date.now() - S.meta.lastBackup) / 864e5) : null;
  const status = days == null ? 'Você ainda não fez backup.' : days === 0 ? 'Último backup hoje.' : `Último backup há ${days} ${days === 1 ? 'dia' : 'dias'}.`;
  const late = hasData && (days == null || days >= BACKUP_WARN_DAYS);
  const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const dados = section('dados', 'Dados e backup',
    h('p', { class: 'set-note' + (late ? ' warn' : '') }, status, ' Seus dados ficam só neste aparelho; para levar a outro, exporte aqui e importe lá.'),
    h('div', { class: 'set-card' }, h('div', { class: 'set-row set-data' },
      h('span', { class: 'set-h' }, [plural(S.projects.length, 'projeto', 'projetos'), plural(S.tasks.length, 'tarefa', 'tarefas'), plural(S.notes.length, 'nota', 'notas')].join(' · ')),
      h('span', { class: 'set-btns' },
        h('button', { class: 'btn primary', type: 'button', onclick: async () => {
          await setMeta('lastBackup', Date.now()); // antes de exportar, para constar no arquivo
          const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: 'application/json' });
          const a = h('a', { href: URL.createObjectURL(blob), download: `relif-backup-${iso()}.json` });
          document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          toast('Backup exportado'); refresh();
        } }, 'Exportar backup'),
        h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, 'Importar'),
        h('button', { class: 'btn danger-text', type: 'button', onclick: async () => {
          if (!await confirmBox('Apagar TODOS os projetos, tarefas e notas deste aparelho? Exporte um backup antes se quiser manter uma cópia.', 'Apagar tudo')) return;
          const keep = { avatar: S.meta.avatar, name: S.meta.name }; await wipe(); await setMeta('seeded', true);
          for (const [k, v] of Object.entries(keep)) if (v) await setMeta(k, v);
          refresh(); toast('Dados apagados');
        } }, 'Apagar tudo')), file)),
    h('p', { class: 'set-foot' }, 'Relif · do inglês "relieve": aliviar.'));

  // ---- navegação lateral: rola até a seção e acompanha a rolagem ----
  const links = SECTIONS.map(([id, label, cls]) => h('a', { href: '#/ajustes', class: 'set-link ' + (cls || ''), 'data-sec': id,
    onclick: e => { e.preventDefault(); document.getElementById('set-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); mark(id); } }, label));
  const mark = id => links.forEach(a => a.classList.toggle('on', a.dataset.sec === id));
  mark('perfil');
  const nav = h('nav', { class: 'set-nav', 'aria-label': 'Seções' }, links);
  const body = h('div', { class: 'set-body' }, perfil, aparencia, cores, areas, lembretes, atalhos, dados);
  root.append(h('div', { class: 'set-grid' }, nav, body));

  const secs = [...body.querySelectorAll('.set-sec')];
  const onScroll = () => {
    if (!document.body.contains(body)) return removeEventListener('scroll', onScroll);
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const cur = atEnd ? secs.filter(s => s.offsetParent).pop() : secs.filter(s => s.offsetParent && s.getBoundingClientRect().top < 140).pop();
    mark((cur || secs[0]).id.slice(4));
  };
  addEventListener('scroll', onScroll, { passive: true });
  requestAnimationFrame(onScroll);
}
