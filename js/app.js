// Ponto de entrada.
import { init } from './store.js';
import { start, refresh, fabClick, newClick, viewKey } from './router.js';
import { icon } from './icons.js';
import { maybeNotify } from './notify.js';
import { applyPrefs } from './prefs.js';

async function main() {
  applyPrefs();
  await init();
  const fab = document.getElementById('fab');
  fab.append(icon('plus', 26));
  fab.addEventListener('click', fabClick);
  start();
  maybeNotify();

  // atalhos (fora de campos de texto e janelas abertas):
  // "/" ou Ctrl/Cmd+K busca · C nova tarefa · X conclui e D muda o prazo da tarefa sob o mouse (ou com foco)
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented) return; // um campo já tratou a tecla
    const k = (e.key || '').toLowerCase();
    if (k === 'k' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); location.hash = '#/busca'; return; }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable || document.querySelector('dialog[open]');
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const own = viewKey(k);
    // a tela pode recusar a tecla (retornando false), e aí o navegador segue normal
    if (own) { if (own(e) !== false) e.preventDefault(); return; }
    if (k === '/') { e.preventDefault(); location.hash = '#/busca'; }
    else if (k === 'c') { e.preventDefault(); newClick(); }
    else if (k === 'x' || k === 'd') {
      const row = document.activeElement?.closest?.('.task[data-id]') || document.querySelector('.task[data-id]:hover');
      const target = row?.querySelector(k === 'x' ? '.check' : '.due-btn');
      if (target) { e.preventDefault(); target.click(); }
    }
  });

  // ao voltar para o app (dia seguinte, por exemplo), atualiza a tela e o lembrete
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]')) { refresh(); maybeNotify(); }
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

main().catch(err => {
  document.getElementById('view').textContent = 'Não foi possível abrir o banco de dados local: ' + err.message;
});
