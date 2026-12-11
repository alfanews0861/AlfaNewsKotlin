const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * Temporarily pauses notifications for N hours (default: 24h) using ONLY auto-expiring timestamps.
 * NEVER flips scheduledNotificationsEnabled / breakingNotificationsEnabled to false so notifications
 * automatically resume once the pause window expires!
 *
 * Usage: node pause_notifications_now.js [hours=24]
 */
const configPath = path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json');
const token = JSON.parse(fs.readFileSync(configPath, 'utf8')).tokens.access_token;
const projectId = 'alfa-news-31bf7';

async function pauseNotificationsTemporarily() {
  const { default: fetch } = await import('node-fetch');

  const hours = Math.max(1, Math.min(72, Number(process.argv[2]) || 24));
  const pauseUntil = Date.now() + hours * 60 * 60 * 1000;

  const notifUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/settings/notifications?updateMask.fieldPaths=pauseBreakingUntil&updateMask.fieldPaths=pauseScheduledUntil`;
  const notifBody = {
    fields: {
      pauseBreakingUntil: { integerValue: String(pauseUntil) },
      pauseScheduledUntil: { integerValue: String(pauseUntil) }
    }
  };

  const res = await fetch(notifUrl, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(notifBody)
  });
  console.log(`Temporarily paused notifications for ${hours}h (auto-resumes at ${new Date(pauseUntil).toISOString()}). HTTP:`, res.status);
}

pauseNotificationsTemporarily().catch(console.error);
