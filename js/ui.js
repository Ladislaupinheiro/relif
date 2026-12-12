// Componentes de interface genéricos: sheet (modal), toast, confirmação, campo de formulário.
import { h } from './util.js';
import { icon } from './icons.js';

export function sheet(title, build, onClosed) {
  const dlg = h('dialog', { class: 'sheet' });
  const close = () => { if (dlg.open) dlg.close(); dlg.remove(); };
  dlg.append(
    h('div', { class: 'sheet-head' },
      h('h2', {}, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fechar', onclick: close }, '✕')),
    h('div', { class: 'sheet-body' }, build(close))
  );
  dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
  dlg.addEventListener('close', () => { dlg.remove(); onClosed?.(); });
  document.body.append(dlg);
  dlg.showModal();
  return close;
}

export function toast(msg, action) {
  const box = document.getElementById('toasts');
  const t = h('div', { class: 'toast' }, h('span', {}, msg));
  if (action) t.append(h('button', { type: 'button', onclick: () => { action.run(); t.remove(); } }, action.label));
  box.append(t);
  setTimeout(() => t.remove(), action ? 6000 : 2600);
}

export function confirmBox(message, okLabel = 'Excluir') {
  return new Promise(resolve => {
    let answer = false;
    sheet('Confirmar', close => h('div', {},
      h('p', { class: 'confirm-msg' }, message),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancelar'),
        h('button', { class: 'btn danger', type: 'button', onclick: () => { answer = true; close(); } }, okLabel))),
      () => resolve(answer));
  });
}

export const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);

export const select = (options, value, props = {}) =>
  h('select', { ...props, value }, ...options.map(([v, l]) => h('option', { value: v }, l)));

export function emptyState(title, text, actionLabel, onAction) {
  return h('div', { class: 'empty-state' },
    h('p', { class: 'empty-title' }, title),
    text && h('p', {}, text),
    actionLabel && h('button', { class: 'btn primary', type: 'button', onclick: onAction }, icon('plus', 18), actionLabel));
}
