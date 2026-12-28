// ᴅʀᴀxᴇɴ-ᴍɪɴɪ — .url command
// Reply/quote any image, video, audio, document or sticker with .url
// and get a direct public URL for it. Fast: media is downloaded with the
// handler's own quoted.download() and uploaded straight from memory
// (no temp file), with backup hosts if the first one fails.

const { cmd } = require('../command');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

const MEDIA_TYPES = [
    'imageMessage',
    'videoMessage',
    'audioMessage',
    'documentMessage',
    'stickerMessage'
];

const EXT_BY_TYPE = {
    imageMessage: '.jpg',
    videoMessage: '.mp4',
    audioMessage: '.ogg',
    documentMessage: '.bin',
    stickerMessage: '.webp'
};

const MIME_BY_EXT = {
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.mkv': 'video/x-matroska',
    '.mov': 'video/quicktime',
    '.ogg': 'audio/ogg',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.wav': 'audio/wav',
    '.pdf': 'application/pdf'
};

function extFromMime(mimetype, fallback) {
    const mime = String(mimetype || '').split(';')[0].trim().toLowerCase();
    for (const [ext, m] of Object.entries(MIME_BY_EXT)) {
        if (m === mime) return ext;
    }
    if (mime.startsWith('image/')) return '.' + mime.split('/')[1].replace('jpeg', 'jpg');
    if (mime.startsWith('video/')) return '.' + mime.split('/')[1];
    if (mime.startsWith('audio/')) return '.' + mime.split('/')[1].replace('mpeg', 'mp3');
    return fallback;
}

// Unwrap ephemeral / view-once / document-with-caption wrappers
function unwrapMessage(message) {
    let msg = message || {};
    for (let i = 0; i < 5; i++) {
        if (msg.ephemeralMessage?.message) msg = msg.ephemeralMessage.message;
        else if (msg.viewOnceMessage?.message) msg = msg.viewOnceMessage.message;
        else if (msg.viewOnceMessageV2?.message) msg = msg.viewOnceMessageV2.message;
        else if (msg.viewOnceMessageV2Extension?.message) msg = msg.viewOnceMessageV2Extension.message;
        else if (msg.documentWithCaptionMessage?.message) msg = msg.documentWithCaptionMessage.message;
        else break;
    }
    return msg || {};
}

function findMedia(message) {
    const msg = unwrapMessage(message);
    for (const type of MEDIA_TYPES) {
        if (msg[type]) return { type, media: msg[type] };
    }
    return null;
}

async function downloadRaw(media, type) {
    const stream = await downloadContentFromMessage(
        media,
        type.replace('Message', '')
    );
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
}

async function fetchWithTimeout(url, options, ms) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
        return await fetch(url, {
            ...options,
            headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36', ...(options.headers || {}) },
            signal: controller.signal
        });
    } finally {
        clearTimeout(timer);
    }
}

// Primary host: pomf.lain.la — direct file URL, image/video/audio sab chalta hai
async function uploadPomf(buffer, filename, mime) {
    const form = new FormData();
    form.append('files[]', new Blob([buffer], { type: mime }), filename);
    const res = await fetchWithTimeout('https://pomf.lain.la/upload.php', {
        method: 'POST',
        body: form
    }, 45000);
    const data = await res.json().catch(() => null);
    const url = data?.files?.[0]?.url;
    if (!res.ok || !url) throw new Error('pomf upload failed');
    return url;
}

// Backup host: tmpfiles.org — page URL deta hai, lekin har type chalta hai
async function uploadTmpfiles(buffer, filename, mime) {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mime }), filename);
    const res = await fetchWithTimeout('https://tmpfiles.org/api/v1/upload', {
        method: 'POST',
        body: form
    }, 45000);
    const data = await res.json().catch(() => null);
    const url = data?.data?.url;
    if (!res.ok || !url) throw new Error('tmpfiles upload failed');
    return url;
}

// Backup host: catbox.moe — direct URL, permanent
async function uploadCatbox(buffer, filename, mime) {
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    form.append('fileToUpload', new Blob([buffer], { type: mime }), filename);
    const res = await fetchWithTimeout('https://catbox.moe/user/api.php', {
        method: 'POST',
        body: form
    }, 45000);
    const text = (await res.text()).trim();
    if (!res.ok || !text.startsWith('http')) throw new Error('catbox upload failed');
    return text;
}

async function uploadMedia(buffer, filename, mime) {
    const hosts = [uploadPomf, uploadTmpfiles, uploadCatbox];
    let lastError;
    for (const host of hosts) {
        try {
            return await host(buffer, filename, mime);
        } catch (e) {
            lastError = e;
        }
    }
    throw lastError || new Error('All upload hosts failed');
}

cmd({
    pattern: 'url',
    alias: ['geturl', 'tourl'],
    desc: 'Get a direct URL for image/video/audio media',
    category: 'General',
    react: '🔗',
    use: '<reply image/video/audio>',
    filename: __filename
}, async (conn, mek, m, { quoted, reply }) => {
    try {
        let buffer = null;
        let type = null;
        let mimetype = '';
        let fileName = '';

        // 1) Fast path: handler ka apna quoted object (sticker command jaisa)
        const q = mek?.quoted || m?.quoted || quoted;
        if (q && typeof q.download === 'function' &&
            MEDIA_TYPES.includes(q.mtype)) {
            type = q.mtype;
            mimetype = q.msg?.mimetype || q.mimetype || '';
            fileName = q.msg?.fileName || '';
            buffer = await q.download();
        }

        // 2) Quoted message raw structure se
        if (!buffer) {
            const current = unwrapMessage(mek?.message || m?.message || {});
            let found = findMedia(current);

            if (!found) {
                const ctxMsg =
                    current.extendedTextMessage?.contextInfo?.quotedMessage ||
                    current.imageMessage?.contextInfo?.quotedMessage ||
                    current.videoMessage?.contextInfo?.quotedMessage ||
                    current.audioMessage?.contextInfo?.quotedMessage ||
                    current.documentMessage?.contextInfo?.quotedMessage;
                if (ctxMsg) found = findMedia(ctxMsg);
            }

            if (!found && quoted) {
                found = findMedia(quoted.message || quoted.msg || quoted);
            }

            if (!found) {
                return reply(
                    '❌ Kisi *pic, video ya audio* ko reply karke *.url* likho.\n\n' +
                    '> ᴅʀᴀxᴇɴ-ᴍɪɴɪ'
                );
            }

            type = found.type;
            mimetype = found.media.mimetype || '';
            fileName = found.media.fileName || '';
            buffer = await downloadRaw(found.media, type);
        }

        if (!buffer || !buffer.length) {
            throw new Error('Media download khaali aaya, dobara try karo');
        }

        const ext = fileName && fileName.includes('.')
            ? '.' + fileName.split('.').pop().toLowerCase()
            : extFromMime(mimetype, EXT_BY_TYPE[type] || '.bin');
        const filename = `draxen-${Date.now()}${ext}`;
        const mime = MIME_BY_EXT[ext] ||
            String(mimetype || '').split(';')[0] ||
            'application/octet-stream';

        const url = await uploadMedia(buffer, filename, mime);
        const label = type.replace('Message', '');
        const sizeMb = (buffer.length / (1024 * 1024)).toFixed(2);

        await reply(
            `✅ *ᴅʀᴀxᴇɴ-ᴍɪɴɪ — URL READY*\n\n` +
            `📁 Type: ${label}\n` +
            `📦 Size: ${sizeMb} MB\n` +
            `🔗 URL: ${url}\n\n` +
            `> Powered by ᴅʀᴀxᴇɴ-ᴍɪɴɪ`
        );
    } catch (error) {
        console.error('URL COMMAND ERROR:', error);
        await reply(
            '❌ URL nahi ban saka, dobara try karo.\n\n' +
            'Error: ' + (error.message || 'Unknown error') + '\n\n' +
            '> ᴅʀᴀxᴇɴ-ᴍɪɴɪ'
        );
    }
});
