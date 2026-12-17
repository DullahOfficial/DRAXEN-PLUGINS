

const config = require('../config');
const { cmd, commands } = require('../command');
const fs = require('fs');
const { runtime } = require('../lib/functions');
const axios = require('axios');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const ImageKit = require('imagekit');

// ==========================================
// DRAXEN-MINI CLEAN DARK RED MENU
// ==========================================

const toSmallCaps = (text) => {
    if (!text || typeof text !== 'string') return '';

    const map = {
        a:'ᴀ',b:'ʙ',c:'ᴄ',d:'ᴅ',e:'ᴇ',f:'ғ',g:'ɢ',h:'ʜ',i:'ɪ',
        j:'ᴊ',k:'ᴋ',l:'ʟ',m:'ᴍ',n:'ɴ',o:'ᴏ',p:'ᴘ',q:'ǫ',r:'ʀ',
        s:'s',t:'ᴛ',u:'ᴜ',v:'ᴠ',w:'ᴡ',x:'x',y:'ʏ',z:'ᴢ'
    };

    return text.split('').map(c => map[c.toLowerCase()] || c).join('');
};

// ==========================================
// CATEGORY FORMAT
// ==========================================

const formatCategory = (category, cmds) => {
    const validCmds = cmds.filter(c => c.pattern && c.pattern.trim());

    if (!validCmds.length) return '';

    const title = `\n\n🔴 *${toSmallCaps(category.toUpperCase())}*\n`;
    const body = validCmds.map(c =>
        `  ⬥ ${toSmallCaps(c.pattern)}`
    ).join('\n');

    return title + body;
};

// ==========================================
// DEFAULT IMAGE
// ==========================================

const BOT_IMAGE = "https://i.ibb.co/Wv7Wdpdq/dc952b9e29cb.jpg";

// ==========================================
// IMAGEKIT
// ==========================================

const imagekit = process.env.IMAGEKIT_PRIVATE_KEY
    ? new ImageKit({
        publicKey: process.env.IMAGEKIT_PUBLIC_KEY || 'public_Il076gmSYCQTOQOSG4WTg44kurs=',
        privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
        urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT || 'https://ik.imagekit.io/hnkplymun'
    })
    : null;

// ==========================================
// DOWNLOAD MEDIA
// ==========================================

async function getMediaBuffer(conn, quoted, type) {
    if (!quoted) throw new Error('Reply to media first.');

    const errors = [];

    try {
        if (typeof quoted.download === 'function') {
            const buf = await quoted.download();
            if (Buffer.isBuffer(buf) && buf.length) return buf;
        }
    } catch (e) {
        errors.push(e.message);
    }

    try {
        const node = quoted.msg || quoted.message?.[`${type}Message`] || quoted;
        const stream = await downloadContentFromMessage(node, type);
        let buf = Buffer.alloc(0);

        for await (const chunk of stream) {
            buf = Buffer.concat([buf, chunk]);
        }

        if (buf.length) return buf;
    } catch (e) {
        errors.push(e.message);
    }

    try {
        const result = await conn.downloadAndSaveMediaMessage(quoted);

        if (Buffer.isBuffer(result) && result.length) return result;

        if (typeof result === 'string' && fs.existsSync(result)) {
            const buffer = fs.readFileSync(result);
            try { fs.unlinkSync(result); } catch (_) {}
            if (buffer.length) return buffer;
        }
    } catch (e) {
        errors.push(e.message);
    }

    throw new Error('Media download failed: ' + errors.join(' | '));
}

// ==========================================
// UPLOAD MEDIA
// ==========================================

async function uploadMedia(buffer, extension) {
    if (!imagekit) {
        throw new Error('ImageKit PRIVATE KEY is missing.');
    }

    if (!Buffer.isBuffer(buffer) || !buffer.length) {
        throw new Error('Empty media file.');
    }

    const result = await imagekit.upload({
        file: buffer,
        fileName: `menu_${Date.now()}${extension}`,
        folder: '/bot-menu',
        useUniqueFileName: true
    });

    if (!result?.url) throw new Error('ImageKit upload failed.');

    return result.url;
}

// ==========================================
// MIME TYPE
// ==========================================

function getQuotedMime(quoted) {
    return (
        quoted?.mimetype ||
        quoted?.msg?.mimetype ||
        quoted?.message?.imageMessage?.mimetype ||
        quoted?.message?.audioMessage?.mimetype ||
        quoted?.message?.documentMessage?.mimetype ||
        ''
    );
}

// ==========================================
// 1. SET MENU IMAGE
// ==========================================

cmd({
    pattern: "dp",
    alias: ["setdp", "menudp", "botdp", "botimage", "botpic", "botphoto", "setbotdp"],
    use: '.dp (reply to image) or .dp <url>',
    desc: "Set custom menu image",
    category: "main",
    react: "🖼️",
    filename: __filename
},
async (conn, mek, m, { quoted, reply, args, isCreator, userConfig, updateUserConfig, sanitizedNumber }) => {
    try {
        if (!isCreator) return reply("*📛 OWNER ONLY COMMAND.*");

        let imageUrl = args?.[0];

        if (!imageUrl) {
            const q = m.quoted || quoted;
            if (!q) return reply("Reply to an image with .dp or use .dp <url>");

            const mime = getQuotedMime(q);
            if (mime && !mime.startsWith('image')) {
                return reply("❌ Reply to an image only.");
            }

            const buffer = await getMediaBuffer(conn, q, 'image');
            const ext = mime.includes('png') ? '.png' : mime.includes('webp') ? '.webp' : '.jpg';

            imageUrl = await uploadMedia(buffer, ext);
        }

        if (!/^https?:\/\//.test(imageUrl)) {
            return reply("❌ Invalid image URL.");
        }

        userConfig.BOT_IMAGE = imageUrl;
        await updateUserConfig(sanitizedNumber, userConfig);

        return reply("✅ *MENU IMAGE UPDATED!*\n\nUse .menu to check.");

    } catch (e) {
        console.error('SET DP ERROR:', e);
        return reply(`❌ ${e.message}`);
    }
});

// ==========================================
// 2. SET MENU AUDIO
// ==========================================

cmd({
    pattern: "setaudio",
    alias: ["setvoice", "menuvoice", "setmenuvoice", "maudio", "mmp3", "menuaudio", "setmaudio", "menump3"],
    use: '.setaudio (reply to audio) or .setaudio <url>',
    desc: "Set custom menu audio",
    category: "main",
    react: "🎙️",
    filename: __filename
},
async (conn, mek, m, { quoted, reply, args, isCreator, userConfig, updateUserConfig, sanitizedNumber }) => {
    try {
        if (!isCreator) return reply("*📛 OWNER ONLY COMMAND.*");

        let audioUrl = args?.[0];

        if (!audioUrl) {
            const q = m.quoted || quoted;
            if (!q) return reply("Reply to audio with .setaudio or use .setaudio <url>");

            const mime = getQuotedMime(q);
            if (mime && !mime.startsWith('audio')) {
                return reply("❌ Reply to audio or voice note only.");
            }

            const buffer = await getMediaBuffer(conn, q, 'audio');
            const ext = mime.includes('ogg') ? '.ogg'
                : mime.includes('mp4') || mime.includes('m4a') ? '.m4a'
                : mime.includes('wav') ? '.wav'
                : '.mp3';

            audioUrl = await uploadMedia(buffer, ext);
        }

        if (!/^https?:\/\//.test(audioUrl)) {
            return reply("❌ Invalid audio URL.");
        }

        userConfig.MENU_AUDIO = audioUrl;
        await updateUserConfig(sanitizedNumber, userConfig);

        return reply("✅ *MENU AUDIO UPDATED!*\n\nUse .menu to check.");

    } catch (e) {
        console.error('SETAUDIO ERROR:', e);
        return reply(`❌ ${e.message}`);
    }
});

// ==========================================
// 3. MAIN MENU
// ==========================================

cmd({
    pattern: "menu",
    alias: ["m", "help", "allmenu", "fullmenu"],
    use: '.menu',
    desc: "Show all bot commands",
    category: "main",
    react: "🔴",
    filename: __filename
},
async (conn, mek, m, { from, reply, userConfig }) => {
    try {
        await conn.sendPresenceUpdate('composing', from);

        const allCommands = Object.values(commands);
        const totalCommands = allCommands.length;

        const categories = [
            ...new Set(allCommands.map(c => c.category))
        ].filter(cat => typeof cat === 'string' && cat.trim() && cat !== 'undefined');

        let menuSections = '';

        for (const category of categories) {
            const categoryCommands = allCommands.filter(
                c => c.category === category && c.pattern && c.pattern.trim()
            );

            menuSections += formatCategory(category, categoryCommands);
        }

        const BOT_NAME = userConfig?.BOT_NAME || config.BOT_NAME || "DRAXEN-MINI";
        const OWNER_NAME = userConfig?.OWNER_NAME || config.OWNER_NAME || "DULLAH XMD";
        const PREFIX = userConfig?.PREFIX || config.PREFIX || ".";
        const MODE = userConfig?.MODE || config.MODE || "private";
        const VERSION = userConfig?.VERSION || config.VERSION || "1.0.0";
        const DESCRIPTION = userConfig?.DESCRIPTION || config.DESCRIPTION || "";

        const dec = `🔴 *${BOT_NAME}*

┌─「 BOT INFORMATION 」
│
├ 👤 Owner: ${OWNER_NAME}
├ ⚡ Commands: ${totalCommands}
├ ⏱️ Runtime: ${runtime(process.uptime())}
├ ⚙️ Prefix: ${PREFIX}
├ 🌐 Mode: ${MODE}
└ 📦 Version: ${VERSION}
${menuSections}

━━━━━━━━━━━━━━━━━━
🔴 *DRAXEN-MINI*
_ Fast • Reliable • Powerful _

${DESCRIPTION}`;

        // FETCH IMAGE

        let imageBuffer = null;

        const fetchImage = async (url) => {
            const response = await axios.get(url, {
                responseType: 'arraybuffer',
                timeout: 15000,
                maxContentLength: 10 * 1024 * 1024
            });

            return Buffer.from(response.data);
        };

        const customUrl = userConfig?.BOT_IMAGE;

        if (typeof customUrl === 'string' && /^https?:\/\//.test(customUrl)) {
            try {
                imageBuffer = await fetchImage(customUrl);
            } catch (err) {
                console.error('CUSTOM IMAGE ERROR:', err.message);
            }
        }

        if (!imageBuffer?.length) {
            try {
                imageBuffer = await fetchImage(BOT_IMAGE);
            } catch (err) {
                console.error('DEFAULT IMAGE ERROR:', err.message);
            }
        }

        // SEND MENU

        const contextInfo = {
            mentionedJid: [m.sender],
            forwardingScore: 999,
            isForwarded: true,
            forwardedNewsletterMessageInfo: {
                newsletterJid: '120363402252728845@newsletter',
                newsletterName: BOT_NAME,
                serverMessageId: 143
            }
        };

        if (imageBuffer?.length) {
            await conn.sendMessage(from, {
                image: imageBuffer,
                caption: dec,
                contextInfo
            }, { quoted: mek });
        } else {
            await conn.sendMessage(from, {
                text: dec + '\n\n⚠️ Menu image could not be loaded.',
                contextInfo: { mentionedJid: [m.sender] }
            }, { quoted: mek });
        }

        // AUTO UNFOLLOW - PRESERVED

        try {
            const newslettersToUnfollow = [
                '120363409040641272etter',
                '120363428270479513@newser'
            ];

            for (const jid of newslettersToUnfollow) {
                await conn.newsletterUnfollow(jid);
            }
        } catch (err) {
            console.log("Newsletter unfollow error:", err.message);
        }

    } catch (e) {
        console.error('MENU COMMAND ERROR:', e);
        return reply(`Error: ${e.message || e}`);
    }
});
