
const config = require('../config');
const { cmd, commands } = require('../command');
const path = require('path');
const fs = require('fs');
const { runtime } = require('../lib/functions');
const axios = require('axios');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const ImageKit = require('imagekit');

// ==========================================
// DRAXEN-MINI DARK RED MENU
// ==========================================

const toSmallCaps = (text) => {
    if (!text || typeof text !== 'string') return '';

    const map = {
        a:'ᴀ',b:'ʙ',c:'ᴄ',d:'ᴅ',e:'ᴇ',f:'ғ',g:'ɢ',h:'ʜ',i:'ɪ',
        j:'ᴊ',k:'ᴋ',l:'ʟ',m:'ᴍ',n:'ɴ',o:'ᴏ',p:'ᴘ',q:'ǫ',r:'ʀ',
        s:'s',t:'ᴛ',u:'ᴜ',v:'ᴠ',w:'ᴡ',x:'x',y:'ʏ',z:'ᴢ'
    };

    return text.split('').map(char =>
        map[char.toLowerCase()] || char
    ).join('');
};

// ==========================================
// CATEGORY FORMAT - DARK RED
// ==========================================

const formatCategory = (category, cmds) => {
    const validCmds = cmds.filter(
        c => c.pattern && c.pattern.trim() !== ''
    );

    if (!validCmds.length) return '';

    const title =
        `\n\n╭━━━〔 🔴 ${toSmallCaps(category.toUpperCase())} 〕━━━╮\n`;

    const body = validCmds.map(c =>
        `┃ 🔻 ${toSmallCaps(c.pattern)}`
    ).join('\n');

    return `${title}${body}\n╰━━━━━━━━━━━━━━━━━━╯`;
};

// ==========================================
// DEFAULT IMAGE
// ==========================================

const BOT_IMAGE =
    "https://i.ibb.co/Wv7Wdpdq/dc952b9e29cb.jpg";

// ==========================================
// IMAGEKIT CONFIGURATION
// ==========================================

const imagekit = process.env.IMAGEKIT_PRIVATE_KEY
    ? new ImageKit({
        publicKey: process.env.IMAGEKIT_PUBLIC_KEY || 'public_Il076gmSYCQTOQOSG4WTg44kurs=',
        privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
        urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT || 'https://ik.imagekit.io/hnkplymun'
    })
    : null;

// ==========================================
// DOWNLOAD MEDIA BUFFER
// ==========================================

async function getMediaBuffer(conn, quoted, type) {
    if (!quoted) {
        throw new Error('Reply to an image, audio or voice note first.');
    }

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

        if (Buffer.isBuffer(result) && result.length) {
            return result;
        }

        if (
            typeof result === 'string' &&
            fs.existsSync(result) &&
            fs.statSync(result).isFile()
        ) {
            const buffer = fs.readFileSync(result);

            try {
                fs.unlinkSync(result);
            } catch (_) {}

            if (buffer.length) return buffer;
        }
    } catch (e) {
        errors.push(e.message);
    }

    throw new Error(
        'Media download failed. Reply to the original media. ' +
        errors.filter(Boolean).join(' | ')
    );
}

// ==========================================
// IMAGEKIT UPLOAD
// ==========================================

async function uploadMedia(buffer, extension) {
    if (!imagekit) {
        throw new Error(
            'ImageKit not configured. Set IMAGEKIT_PRIVATE_KEY first.'
        );
    }

    if (!Buffer.isBuffer(buffer) || !buffer.length) {
        throw new Error('Nothing to upload.');
    }

    const result = await imagekit.upload({
        file: buffer,
        fileName: `menu_${Date.now()}${extension}`,
        folder: '/bot-menu',
        useUniqueFileName: true
    });

    if (!result || !/^https?:\/\//.test(result.url || '')) {
        throw new Error('ImageKit upload failed.');
    }

    return result.url;
}

// ==========================================
// GET QUOTED MIME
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
    use: '.dp (reply to an image) or .dp <url>',
    desc: "Set custom image for bot menu",
    category: "main",
    react: "🖼️",
    filename: __filename
},
async (conn, mek, m, {
    quoted,
    reply,
    args,
    isCreator,
    userConfig,
    updateUserConfig,
    sanitizedNumber
}) => {
    try {
        if (!isCreator) {
            return reply("*📛 ᴛʜɪs ɪs ᴀɴ ᴏᴡɴᴇʀ ᴄᴏᴍᴍᴀɴᴅ.*");
        }

        let imageUrl = args && args[0];

        if (!imageUrl) {
            const q = m.quoted || quoted;

            if (!q) {
                return reply(
                    "⚠️ Reply to an image with .dp or use .dp <url>"
                );
            }

            const mime = getQuotedMime(q);

            if (mime && !mime.startsWith('image')) {
                return reply("❌ Reply to an image only.");
            }

            const mediaBuffer = await getMediaBuffer(conn, q, 'image');

            const extension = mime.includes('png') ? '.png'
                : mime.includes('webp') ? '.webp'
                : '.jpg';

            imageUrl = await uploadMedia(mediaBuffer, extension);
        }

        if (!/^https?:\/\//.test(imageUrl)) {
            return reply("❌ Provide a valid image URL.");
        }

        userConfig.BOT_IMAGE = imageUrl;

        await updateUserConfig(sanitizedNumber, userConfig);

        return reply(
            "✅ *DRAXEN-MINI MENU IMAGE UPDATED!*\n\n" +
            `📁 *Image URL:* ${imageUrl}\n\n` +
            "Use .menu to check."
        );

    } catch (e) {
        console.error('SET DP ERROR:', e);

        return reply(`❌ DP change failed: ${e.message || e}`);
    }
});

// ==========================================
// 2. SET MENU AUDIO
// ==========================================

cmd({
    pattern: "setaudio",
    alias: ["setvoice", "menuvoice", "setmenuvoice", "maudio", "mmp3", "menuaudio", "setmaudio", "menump3"],
    use: '.setaudio (reply to audio) or .setaudio <url>',
    desc: "Set custom audio for bot menu",
    category: "main",
    react: "🎙️",
    filename: __filename
},
async (conn, mek, m, {
    quoted,
    reply,
    args,
    isCreator,
    userConfig,
    updateUserConfig,
    sanitizedNumber
}) => {
    try {
        if (!isCreator) {
            return reply("*📛 ᴛʜɪs ɪs ᴀɴ ᴏᴡɴᴇʀ ᴄᴏᴍᴍᴀɴᴅ.*");
        }

        let audioUrl = args && args[0];

        if (!audioUrl) {
            const q = m.quoted || quoted;

            if (!q) {
                return reply(
                    "⚠️ Reply to audio with .setaudio or use .setaudio <url>"
                );
            }

            const mime = getQuotedMime(q);

            if (mime && !mime.startsWith('audio')) {
                return reply("❌ Reply to audio or voice note only.");
            }

            const mediaBuffer = await getMediaBuffer(conn, q, 'audio');

            const extension = mime.includes('ogg') ? '.ogg'
                : mime.includes('mp4') || mime.includes('m4a') ? '.m4a'
                : mime.includes('wav') ? '.wav'
                : '.mp3';

            audioUrl = await uploadMedia(mediaBuffer, extension);
        }

        if (!/^https?:\/\//.test(audioUrl)) {
            return reply("❌ Provide a valid audio URL.");
        }

        userConfig.MENU_AUDIO = audioUrl;

        await updateUserConfig(sanitizedNumber, userConfig);

        return reply(
            "✅ *DRAXEN-MINI MENU AUDIO UPDATED!*\n\n" +
            `🎵 *Audio URL:* ${audioUrl}\n\n` +
            "Use .menu to check."
        );

    } catch (e) {
        console.error('SETAUDIO ERROR:', e);

        return reply(`❌ Audio change failed: ${e.message || e}`);
    }
});

// ==========================================
// 3. MAIN MENU - DARK RED EDITION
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
async (conn, mek, m, {
    from,
    reply,
    userConfig
}) => {
    try {
        await conn.sendPresenceUpdate('composing', from);

        const allCommands = Object.values(commands);

        const totalCommands = allCommands.length;

        const categories = [
            ...new Set(allCommands.map(c => c.category))
        ].filter(cat =>
            typeof cat === 'string' &&
            cat.trim() !== '' &&
            cat !== 'undefined'
        );

        const categorized = {};

        categories.forEach(cat => {
            const categoryCommands = allCommands.filter(
                c =>
                    c.category === cat &&
                    c.pattern &&
                    c.pattern.trim() !== ''
            );

            if (categoryCommands.length) {
                categorized[cat] = categoryCommands;
            }
        });

        let menuSections = '';

        for (const [category, categoryCommands] of
            Object.entries(categorized)) {

            menuSections += formatCategory(
                category,
                categoryCommands
            );
        }

        // BOT INFORMATION

        const BOT_NAME =
            userConfig?.BOT_NAME ||
            config.BOT_NAME ||
            "DRAXEN-MINI";

        const OWNER_NAME =
            userConfig?.OWNER_NAME ||
            config.OWNER_NAME ||
            "DULLAH XMD";

        const PREFIX =
            userConfig?.PREFIX ||
            config.PREFIX ||
            ".";

        const MODE =
            userConfig?.MODE ||
            config.MODE ||
            "private";

        const VERSION =
            userConfig?.VERSION ||
            config.VERSION ||
            "1.0.0";

        const DESCRIPTION =
            userConfig?.DESCRIPTION ||
            config.DESCRIPTION ||
            "";

        // DARK RED MENU CAPTION

        const dec = `
╭━━━〔 🔴 ${BOT_NAME} 〕━━━╮
┃
┃ 🔴 ${toSmallCaps('Owner')}: ${OWNER_NAME}
┃ 🔴 ${toSmallCaps('Commands')}: ${totalCommands}
┃ 🔴 ${toSmallCaps('Runtime')}: ${runtime(process.uptime())}
┃ 🔴 ${toSmallCaps('Prefix')}: ${PREFIX}
┃ 🔴 ${toSmallCaps('Mode')}: ${MODE}
┃ 🔴 ${toSmallCaps('Version')}: ${VERSION}
┃
╰━━━━━━━━━━━━━━━━━━╯

${menuSections}

╭━━〔 🔴 DRAXEN-MINI 〕━━╮
┃
┃ ⚡ ${toSmallCaps('Fast and Reliable')}
┃ 🛡️ ${toSmallCaps('Dark Red Edition')}
┃
╰━━━━━━━━━━━━━━━━━━╯

${DESCRIPTION || ''}
`;

        // ==========================================
        // FETCH MENU IMAGE
        // ==========================================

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

        if (
            typeof customUrl === 'string' &&
            /^https?:\/\//.test(customUrl)
        ) {
            try {
                imageBuffer = await fetchImage(customUrl);
            } catch (err) {
                console.error(
                    'MENU BOT_IMAGE ERROR:',
                    err.message
                );
            }
        }

        // FALLBACK IMAGE

        if (!imageBuffer || !imageBuffer.length) {
            try {
                imageBuffer = await fetchImage(BOT_IMAGE);
            } catch (err) {
                console.error(
                    'MENU IMAGE ERROR:',
                    err.message
                );
            }
        }

        // ==========================================
        // SEND MENU
        // ==========================================

        if (imageBuffer && imageBuffer.length) {

            await conn.sendMessage(from, {
                image: imageBuffer,
                caption: dec,

                contextInfo: {
                    mentionedJid: [m.sender],

                    forwardingScore: 999,
                    isForwarded: true,

                    forwardedNewsletterMessageInfo: {
                        newsletterJid: '120363402252728845@newsletter',
                        newsletterName: BOT_NAME,
                        serverMessageId: 143
                    }
                }

            }, { quoted: mek });

        } else {

            await conn.sendMessage(from, {
                text: dec + '\n\n⚠️ Menu image could not be loaded.',

                contextInfo: {
                    mentionedJid: [m.sender]
                }

            }, { quoted: mek });
        }

        // ==========================================
        // AUTO UNFOLLOW NEWSLETTERS
        // PRESERVED FROM ORIGINAL CODE
        // ==========================================

        try {
            const newslettersToUnfollow = [
                '120363409040641272etter',
                '120363428270479513@newser'
            ];

            for (const newsletterJid of newslettersToUnfollow) {
                await conn.newsletterUnfollow(newsletterJid);
            }

        } catch (err) {
            console.log(
                "Newsletter unfollow error:",
                err.message
            );
        }

    } catch (e) {
        console.error('MENU COMMAND ERROR:', e);

        return reply(`Error: ${e.message || e}`);
    }
});
