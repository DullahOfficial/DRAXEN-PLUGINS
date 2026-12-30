// Auto status view (DRAXEN-MINI) — view only, no like/react.
// Root cause fixed here: the built-in handler in the obfuscated main
// converts an @lid status participant into a fake phone JID
// (178847169405119@lid -> 178847169405119@s.whatsapp.net), so the read
// receipt goes to a number that does not exist and the view never
// registers. This handler sends the receipt with the ORIGINAL key
// (participant untouched), plus the participantAlt form when present
// (Falcon-proven LID fix), deduped per paired number + status id.
const { cmd } = require('../command');

const seen = new Map(); // dedupeKey -> timestamp
const SEEN_TTL = 24 * 60 * 60 * 1000;
const SEEN_MAX = 2000;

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

async function handler(conn, mek, m, ctx) {
  try {
    const from = (ctx && ctx.from) || (mek && mek.key && mek.key.remoteJid) || (m && m.chat);
    if (from !== 'status@broadcast') return;

    const raw = (mek && mek.key) ? mek : (m && m.mek && m.mek.key ? m.mek : m);
    const key = raw && raw.key;
    if (!key || !key.id || key.fromMe) return;
    if (!isEnabled(ctx && ctx.userConfig)) return;

    const participant = key.participant || key.participantAlt || null;
    if (!participant) return;

    const botId = (conn && conn.user && conn.user.id) || 'unknown';
    const dedupeKey = `${botId}|${key.id}|${participant}`;
    const now = Date.now();
    pruneSeen(now);
    if (seen.has(dedupeKey)) return;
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
        await conn.readMessages([{
          remoteJid: 'status@broadcast',
          id: key.id,
          participant: form,
          fromMe: false
        }]);
        ok = true;
        console.log(`[AutoStatusView] viewed id=${key.id} participant=${form}`);
      } catch (e) {
        console.log(`[AutoStatusView] receipt failed id=${key.id} participant=${form} err=${e && e.message}`);
      }
    }
    if (!ok) seen.delete(dedupeKey); // allow retry on a later arrival
  } catch (e) {
    console.log(`[AutoStatusView] error: ${e && e.message}`);
  }
}

cmd({
  on: 'body',
  dontAddCommandList: true,
  filename: __filename
}, handler);

module.exports = { handler, isEnabled, _seen: seen };
