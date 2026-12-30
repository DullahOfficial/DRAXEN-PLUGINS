// Auto status view (DRAXEN-MINI) — view only, no like/react.
// Root cause fixed here: the built-in handler in the obfuscated main
// converts an @lid status participant into a fake phone JID
// (178847169405119@lid -> 178847169405119@s.whatsapp.net), so the read
// receipt goes to a number that does not exist and the view never
// registers. This handler sends the receipt with the ORIGINAL key
// (participant untouched), plus the participantAlt form when present
// (Falcon-proven LID fix), deduped per paired number + status id.
// It also attaches its own messages.upsert listener per session, because
// on:'body' plugin handlers never fire for message-less status arrivals.
const { cmd } = require('../command');

const seen = new Map(); // dedupeKey -> timestamp
const SEEN_TTL = 24 * 60 * 60 * 1000;
const SEEN_MAX = 2000;
const attached = new WeakSet();
const latestConfig = new WeakMap();

function pruneSeen(now) {
  for (const [k, t] of seen) {
    if (now - t > SEEN_TTL) seen.delete(k);
  }
  while (seen.size > SEEN_MAX) {
    seen.delete(seen.keys().next().value);
  }
}

function isEnabled(userConfig) {
  const cfg = userConfig || {};
  // .statusview/.autoview toggle writes AUTO_STATUS_SEEN.
  if (cfg.AUTO_STATUS_SEEN !== undefined && cfg.AUTO_STATUS_SEEN !== null) {
    return cfg.AUTO_STATUS_SEEN === true || cfg.AUTO_STATUS_SEEN === 'true';
  }
  if (cfg.AUTO_VIEW_STATUS !== undefined && cfg.AUTO_VIEW_STATUS !== null) {
    return cfg.AUTO_VIEW_STATUS === true || cfg.AUTO_VIEW_STATUS === 'true';
  }
  return true; // config default is 'true'
}

async function viewStatus(conn, key, userConfig) {
  if (!key || !key.id || key.fromMe) return;
  if (key.remoteJid !== 'status@broadcast') return;
  if (!isEnabled(userConfig)) { console.log(`[AutoStatusView] skip setting-off id=${key.id}`); return; }

  const participant = key.participant || key.participantAlt || null;
  if (!participant) { console.log(`[AutoStatusView] skip no-participant id=${key.id}`); return; }

  const botId = (conn && conn.user && conn.user.id) || 'unknown';
  const dedupeKey = `${botId}|${key.id}|${participant}`;
  const now = Date.now();
  pruneSeen(now);
  if (seen.has(dedupeKey)) { console.log(`[AutoStatusView] skip dedupe id=${key.id}`); return; }
  seen.set(dedupeKey, now);

  // Receipt keys: original participant form first, then the alternate
  // identity form (lid <-> phone) when WhatsApp supplied both.
  const forms = [participant];
  if (key.participant && key.participantAlt && key.participantAlt !== key.participant) {
    forms.push(key.participantAlt);
  }

  let ok = false;
  for (const form of forms) {
    try {
      // Direct 'read' receipt: readMessages() downgrades to 'read-self'
      // when the bot number's blue-tick privacy is not 'all', and a
      // read-self view never appears in the poster's viewers list.
      if (typeof conn.sendReceipt === 'function') {
        await conn.sendReceipt('status@broadcast', form, [key.id], 'read');
      } else {
        await conn.readMessages([{
          remoteJid: 'status@broadcast',
          id: key.id,
          participant: form,
          fromMe: false
        }]);
      }
      ok = true;
      console.log(`[AutoStatusView] viewed id=${key.id} participant=${form}`);
    } catch (e) {
      console.log(`[AutoStatusView] receipt failed id=${key.id} participant=${form} err=${e && e.message}`);
    }
  }
  if (!ok) seen.delete(dedupeKey); // allow retry on a later arrival
}

function attachListener(conn) {
  if (!conn || attached.has(conn)) return;
  if (!conn.ev || typeof conn.ev.on !== 'function') return;
  attached.add(conn);
  conn.ev.on('messages.upsert', async (upsert) => {
    try {
      const messages = (upsert && upsert.messages) || [];
      for (const msg of messages) {
        if (msg && msg.key && msg.key.remoteJid === 'status@broadcast') {
          const cfg = latestConfig.get(conn) || {};
          console.log(`[AutoStatusView] listener status id=${msg.key.id} seen=${cfg.AUTO_STATUS_SEEN} view=${cfg.AUTO_VIEW_STATUS}`);
          await viewStatus(conn, msg.key, latestConfig.get(conn));
        }
      }
    } catch (e) {
      console.log(`[AutoStatusView] listener error: ${e && e.message}`);
    }
  });
  console.log('[AutoStatusView] listener attached');
}

async function handler(conn, mek, m, ctx) {
  try {
    if (conn && ctx && ctx.userConfig) latestConfig.set(conn, ctx.userConfig);
    attachListener(conn);
    const from = (ctx && ctx.from) || (mek && mek.key && mek.key.remoteJid) || (m && m.chat);
    if (from === 'status@broadcast') {
      const cfg = (ctx && ctx.userConfig) || {};
      console.log(`[AutoStatusView] handler status seen=${cfg.AUTO_STATUS_SEEN} view=${cfg.AUTO_VIEW_STATUS} body=${ctx && ctx.body ? 'yes' : 'no'}`);
    }
    if (from !== 'status@broadcast') return;
    const raw = (mek && mek.key) ? mek : (m && m.mek && m.mek.key ? m.mek : m);
    await viewStatus(conn, raw && raw.key, ctx && ctx.userConfig);
  } catch (e) {
    console.log(`[AutoStatusView] error: ${e && e.message}`);
  }
}

// Round 2: index.js registers every Baileys socket it creates in
// global.__draxenSockets at creation time. Scan it so the listener is
// attached from boot, not only after the first chat message reaches the
// on:'body' handler (9/30 servers had users but no listener after restart).
function scanSockets() {
  try {
    const set = global.__draxenSockets;
    if (set) for (const sock of set) attachListener(sock);
  } catch (e) { console.log(`[AutoStatusView] scan error: ${e && e.message}`); }
}
scanSockets();
const scanTimer = setInterval(scanSockets, 3000);
if (scanTimer.unref) scanTimer.unref();
console.log('[AutoStatusView] plugin loaded, socket scan started');

cmd({
  on: 'body',
  dontAddCommandList: true,
  filename: __filename
}, handler);

module.exports = { handler, viewStatus, attachListener, isEnabled, _seen: seen };
