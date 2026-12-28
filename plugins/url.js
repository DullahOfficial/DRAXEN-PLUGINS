
const { cmd } = require('../command');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');
const { UploadFileUgu, TelegraPh } = require('../lib/uploader');

async function getMediaBufferAndExt(message) {
    const m = message?.message || {};

    const mediaTypes = [
        ['imageMessage', 'image', '.jpg'],
        ['videoMessage', 'video', '.mp4'],
        ['audioMessage', 'audio', '.ogg'],
        ['documentMessage', 'document', null],
        ['stickerMessage', 'sticker', '.webp']
    ];

    for (const [key, type, defaultExt] of mediaTypes) {
        if (!m[key]) continue;

        const mediaMessage = m[key];
        const stream = await downloadContentFromMessage(mediaMessage, type);
        const chunks = [];

        for await (const chunk of stream) {
            chunks.push(chunk);
        }

        let ext = defaultExt;

        if (key === 'documentMessage') {
            ext = path.extname(mediaMessage.fileName || '') || '.bin';
        }

        if (key === 'audioMessage') {
            const mime = mediaMessage.mimetype || '';

            if (mime.includes('mpeg')) ext = '.mp3';
            else if (mime.includes('mp4')) ext = '.m4a';
            else if (mime.includes('ogg')) ext = '.ogg';
            else if (mime.includes('wav')) ext = '.wav';
        }

        return {
            buffer: Buffer.concat(chunks),
            ext
        };
    }

    return null;
}

async function getQuotedMediaBufferAndExt(mek) {
    const quoted =
        mek?.message?.extendedTextMessage?.contextInfo?.quotedMessage;

    if (!quoted) return null;

    return getMediaBufferAndExt({ message: quoted });
}

cmd({
    pattern: 'url',
    alias: ['tourl', 'upload'],
    desc: 'Convert media into a URL',
    category: 'tools',
    react: '🔗',
    filename: __filename
},
async (conn, mek, m, { from, reply }) => {
    let tempPath;

    try {
        let media = await getMediaBufferAndExt(mek);

        if (!media) {
            media = await getQuotedMediaBufferAndExt(mek);
        }

        if (!media) {
            return reply(
                '🔗 *MEDIA TO URL*\n\n' +
                'Send an image, video, audio, sticker or document with .url\n\n' +
                'Or reply to a media message with .url.'
            );
        }

        const tempDir = path.join(__dirname, '../temp');

        if (!fs.existsSync(tempDir)) {
            fs.mkdirSync(tempDir, { recursive: true });
        }

        tempPath = path.join(
            tempDir,
            `media_${Date.now()}${media.ext}`
        );

        fs.writeFileSync(tempPath, media.buffer);

        let url = '';

        try {
            if (['.jpg', '.jpeg', '.png', '.webp'].includes(media.ext.toLowerCase())) {
                try {
                    url = await TelegraPh(tempPath);
                } catch (e) {
                    console.log('[URL] TelegraPh failed:', e.message);
                }
            }

            if (!url) {
                const result = await UploadFileUgu(tempPath);

                url = typeof result === 'string'
                    ? result
                    : result?.url || result?.url_full || '';
            }
        } finally {
            if (fs.existsSync(tempPath)) {
                fs.unlinkSync(tempPath);
            }
        }

        if (!url || !/^https?:\/\//i.test(url)) {
            return reply('❌ Upload failed. No valid URL received.');
        }

        return reply(
            `✅ *MEDIA UPLOADED SUCCESSFULLY*\n\n🔗 ${url}`
        );

    } catch (e) {
        console.error('[URL] Error:', e);

        if (tempPath && fs.existsSync(tempPath)) {
            try {
                fs.unlinkSync(tempPath);
            } catch {}
        }

        return reply('❌ Failed to upload media. Please try again later.');
    }
});
