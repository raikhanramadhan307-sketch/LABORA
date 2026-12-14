import cron from 'node-cron';
import { maintenanceReminder, loanDueReminder, loanOverdueScan, dispatchNotifications } from './lib/scheduler';

if (!globalThis.__limmsCron) {
  globalThis.__limmsCron = true;
  const tz = { timezone: 'Asia/Makassar' };
  const safe = (fn) => () => fn().catch((e) => console.error('[scheduler]', e.message));
  cron.schedule('0 7 * * *', safe(maintenanceReminder), tz); // harian 07:00 WITA
  cron.schedule('0 7 * * *', safe(loanDueReminder), tz);
  cron.schedule('*/15 * * * *', safe(loanOverdueScan), tz);
  cron.schedule('* * * * *', safe(dispatchNotifications), tz);
  console.log('[scheduler] job Labora aktif (zona waktu Asia/Makassar)');
}
