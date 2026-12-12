// Formulários em sheet: projeto, tarefa, nota, link, captura rápida.
import { h, STATUS, NOTE_KINDS, AREA_COLORS, PROJECT_COLORS, today, addDays, parseDate } from './util.js';
import { sheet, field, select, toast, confirmBox } from './ui.js';
import { S, byId, save, remove, removeProject, nextProjectColor } from './store.js';
import { refresh } from './router.js';

const actions = (close, delLabel, onDelete) => h('div', { class: 'actions' },
  onDelete && h('button', { class: 'btn danger-text', type: 'button', onclick: onDelete }, delLabel),
  h('span', { class: 'grow' }),
  h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancelar'),
  h('button', { class: 'btn primary', type: 'submit' }, 'Salvar'));

export const projectOptions = (withNone = true) =>
  [...(withNone ? [['', 'Sem projeto']] : []), ...S.projects.filter(p => p.status !== 'concluido').sort((a, b) => a.name.localeCompare(b.name)).map(p => [p.id, p.name])];

// ---------- Projeto ----------
export function projectForm(p = {}, onSaved) {
  const isNew = !p.id;
  sheet(isNew ? 'Novo projeto' : 'Editar projeto', close => {
    const name = h('input', { required: true, value: p.name || '', placeholder: 'Ex.: Atualização do pacote de ícones', autofocus: true });
    const areaOpts = [['', 'Sem área'], ...S.areas.map(a => [a.id, a.name]), ['__new', '+ Nova área…']];
    const newArea = h('input', { placeholder: 'Nome da nova área', hidden: true });
    const area = select(areaOpts, p.areaId ?? S.areas[0]?.id ?? '', { onchange: () => { newArea.hidden = area.value !== '__new'; if (!newArea.hidden) newArea.focus(); } });
    const status = select(STATUS, p.status || 'planejado');
    const due = h('input', { type: 'date', value: p.due || '' });
    const next = h('input', { value: p.nextAction || '', placeholder: 'Qual é o próximo passo concreto?' });
    const desc = h('textarea', { rows: 3, value: p.description || '', placeholder: 'Contexto, objetivo…' });
    const colors = colorPicker(p.color || nextProjectColor());
    const form = h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault();
      let areaId = area.value;
      if (areaId === '__new') {
        const nm = newArea.value.trim();
        areaId = nm ? (await save('areas', { name: nm, color: AREA_COLORS[S.areas.length % AREA_COLORS.length] })).id : '';
      }
      const saved = await save('projects', { links: [], ...p, color: colors.value, name: name.value.trim(), areaId, status: status.value, due: due.value, nextAction: next.value.trim(), description: desc.value.trim() });
      close(); refresh(); onSaved?.(saved);
    } },
      field('Nome', name),
      h('div', { class: 'field' }, h('span', {}, 'Cor'), colors),
      h('div', { class: 'row2' }, field('Área', area), field('Status', status)),
      newArea,
      h('div', { class: 'row2' }, field('Prazo', due), field('Próxima ação', next)),
      field('Descrição', desc),
      actions(close, 'Excluir projeto', !isNew && (async () => {
        const n = S.tasks.filter(t => t.projectId === p.id).length;
        if (!await confirmBox(`Excluir "${p.name}" e suas ${n} tarefas e notas? Não dá para desfazer.`)) return;
        close(); await removeProject(p.id); location.hash = '#/projetos'; refresh();
      })));
    return form;
  });
}

// seis cores do sistema, como botões de rádio; .value lê a escolhida
export function colorPicker(current, onPick) {
  let value = current;
  const box = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Cor do projeto' });
  const draw = () => box.replaceChildren(...PROJECT_COLORS.map(([c, label]) =>
    h('button', { class: 'swatch pc-' + c + (c === value ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(c === value), 'aria-label': label, title: label,
      onclick: () => { value = c; draw(); onPick?.(c); } })));
  draw();
  Object.defineProperty(box, 'value', { get: () => value });
  return box;
}

// troca rápida de status (atalho S)
export function statusSheet(p) {
  sheet('Status: ' + p.name, close => h('div', { class: 'quick-dates' }, STATUS.map(([v, l]) =>
    h('button', { class: 'btn' + (p.status === v ? ' primary' : ''), type: 'button', onclick: async () => {
      close(); if (p.status === v) return;
      const before = p.status;
      await save('projects', { ...p, status: v }); refresh();
      toast(`${p.name}: ${l}`, { label: 'Desfazer', run: async () => { await save('projects', { ...p, status: before }); refresh(); } });
    } }, l))));
}

// ---------- Tarefa ----------
export function taskForm(t = {}, onSaved) {
  const isNew = !t.id;
  sheet(isNew ? 'Nova tarefa' : 'Editar tarefa', close => {
    const title = h('input', { required: true, value: t.title || '', placeholder: 'O que precisa ser feito?', autofocus: true });
    const proj = select(projectOptions(), t.projectId || '');
    const due = h('input', { type: 'date', value: t.due || '' });
    return h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault();
      const saved = await save('tasks', { done: false, ...t, title: title.value.trim(), projectId: proj.value, due: due.value });
      close(); refresh(); onSaved?.(saved);
    } },
      field('Tarefa', title),
      h('div', { class: 'row2' }, field('Projeto', proj), field('Prazo', due)),
      actions(close, 'Excluir', !isNew && (async () => { close(); await removeUndo('tasks', t, 'Tarefa excluída'); })));
  });
}

// ---------- Nota / ideia / decisão ----------
export function noteForm(n = {}, onSaved) {
  const isNew = !n.id;
  sheet(isNew ? 'Nova nota' : 'Editar nota', close => {
    const title = h('input', { required: true, value: n.title || '', placeholder: 'Título', autofocus: true });
    const kind = select(NOTE_KINDS, n.kind || 'nota');
    const proj = select(projectOptions(), n.projectId || '');
    const body = h('textarea', { rows: 6, value: n.body || '', placeholder: 'Escreva livremente…' });
    return h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault();
      const saved = await save('notes', { ...n, title: title.value.trim(), kind: kind.value, projectId: proj.value, body: body.value.trim() });
      close(); refresh(); onSaved?.(saved);
    } },
      field('Título', title),
      h('div', { class: 'row2' }, field('Tipo', kind), field('Projeto', proj)),
      field('Texto', body),
      actions(close, 'Excluir', !isNew && (async () => { close(); await removeUndo('notes', n, 'Nota excluída'); })));
  });
}

// ---------- Link ----------
export function linkForm(project, index = -1) {
  const cur = index >= 0 ? project.links[index] : {};
  sheet(index >= 0 ? 'Editar link' : 'Novo link', close => {
    const title = h('input', { value: cur.title || '', placeholder: 'Ex.: Pasta de referências' });
    const url = h('input', { type: 'url', required: true, value: cur.url || '', placeholder: 'https://…', autofocus: true });
    return h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault();
      const links = [...(project.links || [])];
      const item = { title: title.value.trim() || url.value, url: url.value.trim() };
      if (index >= 0) links[index] = item; else links.push(item);
      await save('projects', { ...project, links });
      close(); refresh();
    } },
      field('Endereço (URL)', url), field('Título', title),
      actions(close, 'Excluir', index >= 0 && (async () => {
        close();
        const before = project.links;
        await save('projects', { ...project, links: before.filter((_, i) => i !== index) }); refresh();
        toast('Link excluído', { label: 'Desfazer', run: async () => { await save('projects', { ...project, links: before }); refresh(); } });
      })));
  });
}

// ---------- Captura rápida ----------
export function quickCapture() {
  sheet('Captura rápida', close => {
    const text = h('textarea', { rows: 3, required: true, placeholder: 'Anote agora, organize depois…', autofocus: true });
    const form = h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault();
      const v = text.value.trim();
      if (!v) return;
      await save('inbox', { text: v });
      close(); refresh(); toast('Anotado na caixa de entrada');
    } }, text,
      h('div', { class: 'actions' }, h('span', { class: 'grow' }),
        h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancelar'),
        h('button', { class: 'btn primary', type: 'submit' }, 'Anotar')));
    text.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit(); });
    return form;
  });
}

// ---------- Exclusão com "Desfazer" ----------
export async function removeUndo(store, item, msg) {
  await remove(store, item.id);
  refresh();
  toast(msg, { label: 'Desfazer', run: async () => { await save(store, item); refresh(); } });
}

// ---------- Prazo rápido ----------
// day: [rótulo, data] de um dia em foco (ex.: o escolhido na Agenda), oferecido primeiro
// edit: mostra "Abrir tarefa" (no toque, o bloco abre esta janela em vez do formulário)
export function dueSheet(t, { day = null, edit = false } = {}) {
  sheet('Prazo', close => {
    const set = async v => { close(); await save('tasks', { ...t, due: v }); refresh(); };
    const monday = addDays(today(), (8 - parseDate(today()).getDay()) % 7 || 7);
    let opts = [['Hoje', today()], ['Amanhã', addDays(today(), 1)], ['Próxima segunda', monday], ['Em 1 semana', addDays(today(), 7)]];
    if (day && !opts.some(o => o[1] === day[1])) opts = [day, ...opts.slice(0, 3)];
    const date = h('input', { type: 'date', value: t.due || '', onchange: e => { if (e.target.value) set(e.target.value); } });
    return h('div', { class: 'form' }, h('p', { class: 'muted' }, t.title),
      h('div', { class: 'quick-dates' }, opts.map(([l, v]) =>
        h('button', { class: 'btn' + (t.due === v ? ' primary' : ''), type: 'button', onclick: () => set(v) }, l))),
      field('Outra data', date),
      (t.due || edit) && h('div', { class: 'actions' },
        t.due && h('button', { class: 'btn danger-text', type: 'button', onclick: () => set('') }, 'Remover prazo'),
        h('span', { class: 'grow' }),
        edit && h('button', { class: 'btn', type: 'button', onclick: () => { close(); taskForm(t); } }, 'Abrir tarefa')));
  });
}
