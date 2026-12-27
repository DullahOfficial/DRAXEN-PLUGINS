const axios = require("axios");
const { cmd } = require('../command');

cmd({
    pattern: "pini",
    alias: ["pinned"],
    desc: "Pin a group message",
    category: "group",
    react: "📌",
    filename: __filename
},
async (conn, mek, m, { from, reply, isGroup, isAdmins, isBotAdmins }) => {
    try {
        if (!isGroup) return reply("❌ This command is for groups only.");

        if (!isAdmins) return reply("❌ Only group admins can use this command.");

        if (!isBotAdmins) return reply("❌ Make DRAXEN-MINI an admin first.");

        const quoted = mek.message?.extendedTextMessage?.contextInfo;

        if (!quoted?.stanzaId) {
            return reply("📌 Reply to the message you want to pin.");
        }

        const key = {
            remoteJid: from,
            id: quoted.stanzaId,
            fromMe: quoted.participant
                ? false
                : true,
            ...(quoted.participant && { participant: quoted.participant })
        };

        await conn.sendMessage(from, {
            pin: key,
            type: 1,
            time: 86400
        });

        return reply("✅ Message pinned successfully!");

    } catch (error) {
        console.error("PIN ERROR:", error);
        return reply(`❌ PIN ERROR: ${error.message}`);
    }
});

cmd({
    pattern: "unpin",
    alias: ["unpinmsg"],
    desc: "Unpin a group message",
    category: "group",
    react: "📌",
    filename: __filename
},
async (conn, mek, m, { from, reply, isGroup, isAdmins, isBotAdmins }) => {
    try {
        if (!isGroup) return reply("❌ This command is for groups only.");

        if (!isAdmins) return reply("❌ Only group admins can use this command.");

        if (!isBotAdmins) return reply("❌ Make DRAXEN-MINI an admin first.");

        const quoted = mek.message?.extendedTextMessage?.contextInfo;

        if (!quoted?.stanzaId) {
            return reply("📌 Reply to the message you want to unpin.");
        }

        const key = {
            remoteJid: from,
            id: quoted.stanzaId,
            fromMe: quoted.participant
                ? false
                : true,
            ...(quoted.participant && { participant: quoted.participant })
        };

        await conn.sendMessage(from, {
            pin: key,
            type: 2,
            time: 86400
        });

        return reply("✅ Message unpinned successfully!");

    } catch (error) {
        console.error("UNPIN ERROR:", error);
        return reply(`❌ UNPIN ERROR: ${error.message}`);
    }
});