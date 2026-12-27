const { cmd } = require('../command');

let config = {};
try { config = require('../config') || {}; } catch (e) { config = {}; }

// Normalize a JID: strip device part (123:4@s.whatsapp.net -> 123@s.whatsapp.net)
function normJid(jid) {
    if (!jid || typeof jid !== 'string') return '';
    const [user, server] = jid.split('@');
    if (!server) return '';
    return user.split(':')[0] + '@' + server;
}

function digitsOf(jid) {
    return String(jid || '').split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
}

// All identities a participant entry can be known by (lid + phone)
function participantIds(p) {
    return [p && p.id, p && p.phoneNumber, p && p.lid].map(normJid).filter(Boolean);
}

function isAdminParticipant(p) {
    return !!(p && (p.admin === 'admin' || p.admin === 'superadmin'));
}

// Find participant matching any of the given identity JIDs.
// Phone-number JIDs also match on digits, so lid/phone mixes still resolve.
function findParticipant(participants, identities) {
    const ids = identities.map(normJid).filter(Boolean);
    const phoneDigits = ids
        .filter(j => j.endsWith('@s.whatsapp.net'))
        .map(digitsOf)
        .filter(Boolean);
    return (participants || []).find(p => {
        const pIds = participantIds(p);
        if (pIds.some(id => ids.includes(id))) return true;
        return pIds.some(id =>
            id.endsWith('@s.whatsapp.net') && phoneDigits.includes(digitsOf(id)));
    }) || null;
}

function ownerNumbers() {
    const nums = [];
    if (config.OWNER_NUMBER) nums.push(digitsOf(config.OWNER_NUMBER));
    for (const s of [].concat(config.SUDO || [])) nums.push(digitsOf(s));
    return nums.filter(Boolean);
}

// The main handler's isAdmins/isBotAdmins compare a single sender JID
// against participant ids, which fails when the sender arrives as @lid
// while participants are listed by phone number (or the reverse) —
// admins then wrongly got "Only group admins can use this command".
// So resolve admin status here from fresh group metadata, matching
// every identity (lid, phone, participantAlt) on both sides.
async function resolveAccess(conn, mek, m, ctx) {
    const { from, sender, senderNumber, isCreator } = ctx;
    const key = (mek && mek.key) || {};
    const fromMe = !!(key.fromMe || (m && m.fromMe));

    const botIds = [
        conn && conn.user && conn.user.id,
        conn && conn.user && conn.user.lid
    ].filter(Boolean);

    const senderIds = [
        sender,
        m && m.sender,
        key.participant,
        key.participantAlt,
        senderNumber ? digitsOf(senderNumber) + '@s.whatsapp.net' : ''
    ].filter(Boolean);
    if (fromMe) senderIds.push(...botIds);

    const senderDigits = senderIds
        .filter(j => normJid(j).endsWith('@s.whatsapp.net'))
        .map(digitsOf)
        .filter(Boolean);
    const isOwner = !!isCreator || fromMe ||
        senderDigits.some(d => ownerNumbers().includes(d));

    let senderAdmin = false;
    let botAdmin = false;
    let metaOk = false;
    try {
        const meta = await conn.groupMetadata(from);
        const participants = (meta && meta.participants) || [];
        metaOk = participants.length > 0;
        const sp = findParticipant(participants, senderIds);
        const bp = findParticipant(participants, botIds);
        senderAdmin = isAdminParticipant(sp);
        botAdmin = isAdminParticipant(bp);
    } catch (e) { /* metadata fail: handler flags par fallback */ }

    if (!metaOk) {
        senderAdmin = !!ctx.isAdmins;
        botAdmin = !!ctx.isBotAdmins;
    }

    return { allowed: isOwner || senderAdmin, botAdmin, isOwner };
}

function quotedKey(mek, m, from) {
    const msg = (mek && mek.message) || {};
    let contextInfo = null;
    for (const type of Object.keys(msg)) {
        const ci = msg[type] && msg[type].contextInfo;
        if (ci && ci.stanzaId) { contextInfo = ci; break; }
    }
    const stanzaId = (contextInfo && contextInfo.stanzaId) ||
        (m && m.quoted && m.quoted.id) || '';
    if (!stanzaId) return null;
    const participant = (contextInfo && contextInfo.participant) ||
        (m && m.quoted && m.quoted.sender) || '';
    const fromMe = !!(m && m.quoted && m.quoted.fromMe);
    return {
        remoteJid: from,
        id: stanzaId,
        fromMe,
        ...(participant && !fromMe ? { participant } : {})
    };
}

async function pinAction(conn, mek, m, ctx, type) {
    const { from, reply, isGroup } = ctx;
    const verb = type === 1 ? 'pin' : 'unpin';
    try {
        if (!isGroup) return reply("❌ This command is for groups only.");

        const { allowed, botAdmin } = await resolveAccess(conn, mek, m, ctx);
        if (!allowed) return reply("❌ Only group admins can use this command.");
        if (!botAdmin) return reply("❌ DRAXEN-MINI ko pehle group admin banao, phir ye command chalegi.");

        const key = quotedKey(mek, m, from);
        if (!key) {
            return reply(`📌 Jis message ko ${verb} karna hai, usay reply karke .${verb === 'pin' ? 'pini' : 'unpin'} likho.`);
        }

        await conn.sendMessage(from, {
            pin: key,
            type,
            time: 86400
        });

        return reply(type === 1
            ? "✅ Message pinned successfully!"
            : "✅ Message unpinned successfully!");
    } catch (error) {
        console.error(verb.toUpperCase() + " ERROR:", error);
        return reply(`❌ ${verb.toUpperCase()} ERROR: ${error.message}`);
    }
}

cmd({
    pattern: "pini",
    alias: ["pin"],
    desc: "Pin a group message (reply to it)",
    category: "group",
    react: "📌",
    filename: __filename
},
async (conn, mek, m, ctx) => pinAction(conn, mek, m, ctx, 1));

cmd({
    pattern: "unpin",
    alias: ["unpinmsg"],
    desc: "Unpin a group message (reply to it)",
    category: "group",
    react: "📌",
    filename: __filename
},
async (conn, mek, m, ctx) => pinAction(conn, mek, m, ctx, 2));
