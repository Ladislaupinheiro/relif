import { h } from './util.js';
import { S, setMeta } from './store.js';
import { toast } from './ui.js';

// Preferências de personalização (guardadas em localStorage, aplicadas via atributos no <html>).
export const ACCENTS = [
  ['teal', 'Verde', '#3ecf9e'], ['blue', 'Azul', '#6ea8fe'], ['violet', 'Violeta', '#a594ff'],
  ['rose', 'Rosa', '#f07aa6'], ['amber', 'Âmbar', '#f0b45a'], ['graphite', 'Grafite', '#c6c9cf']
];
export const SIZES = [['s', 'Pequeno'], ['m', 'Normal'], ['l', 'Grande'], ['xl', 'Maior']];
export const STARTS = [['hoje', 'Hoje'], ['projetos', 'Projetos'], ['agenda', 'Agenda'], ['notas', 'Notas']];

const DEFAULTS = { accent: 'teal', size: 'm', start: 'hoje' };
const KEY = k => 'relif-' + k;

export function getPref(k) {
  try { return localStorage.getItem(KEY(k)) || DEFAULTS[k]; } catch { return DEFAULTS[k]; }
}

export function setPref(k, v) {
  try { v === DEFAULTS[k] ? localStorage.removeItem(KEY(k)) : localStorage.setItem(KEY(k), v); } catch {}
  applyPrefs();
}

export function applyPrefs() {
  const el = document.documentElement;
  const accent = getPref('accent'), size = getPref('size');
  accent === DEFAULTS.accent ? delete el.dataset.accent : (el.dataset.accent = accent);
  size === DEFAULTS.size ? delete el.dataset.size : (el.dataset.size = size);
  syncThemeColor();
}

// cor da barra do navegador: a mesma do menu (fundo rebaixado do tema ativo)
export function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]'); if (!meta) return;
  const t = document.documentElement.dataset.theme || 'dark';
  const dark = t === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : t !== 'light';
  meta.content = dark ? '#0c0d0f' : '#f3f3f1';
}

// no modo automático, a barra acompanha quando o sistema troca de claro para escuro
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeColor); } catch {}

// foto de perfil: reduzida e recortada em quadrado (256px, JPEG) para ficar leve no banco local
export function resizeAvatar(file, size = 256) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height), c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagem inválida')); };
    img.src = url;
  });
}

// círculo com a foto de perfil, ou um espaço neutro quando não há foto
export function avatarEl(px = 40) {
  const st = `width:${px}px;height:${px}px`;
  return S.meta.avatar
    ? h('img', { class: 'avatar', src: S.meta.avatar, alt: 'Foto de perfil', style: st })
    : h('span', { class: 'avatar blank', style: st, 'aria-hidden': 'true' });
}

// avatar tocável: tocar abre o seletor de imagem (câmera/galeria) e salva a nova foto
export function avatarPicker(px, onDone) {
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    try { await setMeta('avatar', await resizeAvatar(f)); onDone && onDone(); toast('Foto atualizada'); }
    catch (err) { toast('Não foi possível usar a foto: ' + err.message); }
    e.target.value = '';
  } });
  return h('button', { class: 'avatar-btn', type: 'button', 'aria-label': S.meta.avatar ? 'Trocar foto de perfil' : 'Adicionar foto de perfil', onclick: () => input.click() },
    avatarEl(px), S.meta.avatar ? null : h('span', { class: 'avatar-plus', 'aria-hidden': 'true' }, '+'), input);
}
