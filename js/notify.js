// Lembretes locais. Sem servidor de push, o aviso aparece quando o app é aberto/retomado,
// no máximo uma vez por dia, resumindo o que vence hoje e o que está atrasado.
import { S, setMeta } from './store.js';
import { today } from './util.js';

export const notifySupported = () => 'Notification' in window;

export async function enableNotifications() {
  if (!notifySupported()) return 'unsupported';
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  await setMeta('notify', perm === 'granted');
  return perm;
}

export function dueSummary() {
  const t = today();
  const open = S.tasks.filter(x => !x.done && x.due);
  const proj = S.projects.filter(p => p.status !== 'concluido' && p.due);
  const late = [...open, ...proj].filter(x => x.due < t).length;
  const now = [...open, ...proj].filter(x => x.due === t).length;
  return { late, now };
}

export async function maybeNotify() {
  if (!S.meta.notify || !notifySupported() || Notification.permission !== 'granted') return;
  if (S.meta.lastNotified === today()) return;
  const { late, now } = dueSummary();
  if (!late && !now) return;
  await setMeta('lastNotified', today());
  const parts = [];
  if (now) parts.push(`${now} para hoje`);
  if (late) parts.push(`${late} em atraso`);
  const reg = await navigator.serviceWorker?.getRegistration();
  const opts = { body: parts.join(' · '), icon: 'icons/icon-192.png', tag: 'relif-daily' };
  if (reg) reg.showNotification('Relif', opts); else new Notification('Relif', opts);
}
