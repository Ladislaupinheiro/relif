// Utilitários: criação de DOM, datas e constantes.

/** h('div', {class:'x', onclick:fn}, filhos...) — sempre via DOM, nunca innerHTML com dados do usuário. */
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') value = v;
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  const add = k => {
    if (k == null || k === false) return;
    if (Array.isArray(k)) k.forEach(add);
    else e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  };
  kids.forEach(add);
  if (value !== undefined) e.value = value;
  return e;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---- datas (strings 'AAAA-MM-DD', sempre no fuso local) ----
const pad = n => String(n).padStart(2, '0');
export const iso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso();
export const parseDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parseDate(a) - parseDate(b)) / 864e5);

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const shortDate = s => { const d = parseDate(s); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}` + (d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''); };

// prazo relativo e curto: Hoje, Amanhã, Ontem, há 3 dias, Quinta, 18 dez
export function relDate(s) {
  if (!s) return '';
  const n = diffDays(s, today());
  if (n === 0) return 'Hoje';
  if (n === 1) return 'Amanhã';
  if (n === -1) return 'Ontem';
  if (n < 0) return `há ${-n} dias`;
  if (n < 7) return WEEKDAYS[parseDate(s).getDay()];
  return shortDate(s);
}
export const longDate = (d = new Date()) => d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
export const isToday = ts => !!ts && iso(new Date(ts)) === today();

export const dueClass = s => {
  if (!s) return '';
  const n = diffDays(s, today());
  return n < 0 ? 'overdue' : n === 0 ? 'today' : '';
};

// ---- domínio ----
export const STATUS = [
  ['ideia', 'Ideia'],
  ['planejado', 'Planejado'],
  ['andamento', 'Em andamento'],
  ['pausado', 'Pausado'],
  ['concluido', 'Concluído']
];
export const statusLabel = v => (STATUS.find(s => s[0] === v) || [, v])[1];
export const NOTE_KINDS = [['nota', 'Nota'], ['ideia', 'Ideia'], ['decisao', 'Decisão']];
export const kindLabel = v => (NOTE_KINDS.find(s => s[0] === v) || [, v])[1];
// cor = projeto: seis tons do sistema visual (classes .pc-* no CSS)
export const PROJECT_COLORS = [['violet', 'Violeta'], ['sky', 'Azul'], ['orange', 'Laranja'], ['mint', 'Menta'], ['pink', 'Rosa'], ['gray', 'Cinza']];
export const AREA_COLORS =['#2f6f6a', '#b5651d', '#5b6bb5', '#a8456b', '#7a8f2a', '#3a7ca5', '#8a5fb0', '#c4953a'];

export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
