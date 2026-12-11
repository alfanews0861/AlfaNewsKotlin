const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * Immediately resumes all scheduled & breaking notifications and clears any stale pause or
 * artificial daily breaking quota block (e.g., count: 999 from legacy pause runs).
 *
 * Usage: node resume_notifications_now.js
 */
const configPath = path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json');
const token = JSON.parse(fs.readFileSync(configPath, 'utf8')).tokens.access_token;
const projectId = 'alfa-news-31bf7';

async function resumeNotificationsNow() {
  const { default: fetch } = await import('node-fetch');
  const todayIST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

  // 1. Re-enable master flags & clear pause timers on settings/notifications
  const notifUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/settings/notifications?updateMask.fieldPaths=breakingNotificationsEnabled&updateMask.fieldPaths=pauseBreakingUntil&updateMask.fieldPaths=scheduledNotificationsEnabled&updateMask.fieldPaths=pauseScheduledUntil`;
  const notifBody = {
    fields: {
      breakingNotificationsEnabled: { booleanValue: true },
      pauseBreakingUntil: { integerValue: '0' },
      scheduledNotificationsEnabled: { booleanValue: true },
      pauseScheduledUntil: { integerValue: '0' }
    }
  };

  const res1 = await fetch(notifUrl, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(notifBody)
  });
  console.log('Resumed settings/notifications status:', res1.status);

  // 2. Reset daily breaking counter to 0 for today IST
  const breakUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/settings/notif_daily_breaking?updateMask.fieldPaths=count&updateMask.fieldPaths=date`;
  const breakBody = {
    fields: {
      date: { stringValue: todayIST },
      count: { integerValue: '0' }
    }
  };

  const res2 = await fetch(breakUrl, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(breakBody)
  });
  console.log('Reset settings/notif_daily_breaking status:', res2.status);
}

resumeNotificationsNow().catch(console.error);
