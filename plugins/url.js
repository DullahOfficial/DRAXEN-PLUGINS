
const { cmd } = require('../command');
const fs = require('fs');
const { UploadFileUgu, TelegraPh } = require('../lib/uploader');
const path = require('path');
const os = require('os');
const axios = require('axios');
const FormData = require('form-data');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

// Download media from WhatsApp
async function downloadMedia(mediaMessage, mediaType) {
    const stream = await downloadContentFromMessage(mediaMessage, mediaType);
    let buffer = Buffer.alloc(0);

    for await (const chunk of stream) {
        buffer = Buffer.concat([buffer, chunk]);
    }

    return buffer;
}

// Upload image to Telegraph
async function uploadTelegraph(filePath) {
    const form = new FormData();

    form.append('file', fs.createReadStream(filePath));

    const response = await axios.post(
        'https://telegra.ph/upload',
        form,
        {
            headers: form.getHeaders(),
            timeout: 60000
        }
    );

    if (response.data?.[0]?.src) {
        return 'https://telegra.ph' + response.data[0].src;
    }

    throw new Error('Telegraph upload failed');
}

// Upload other media to Uguu
async function uploadUguu(filePath) {
    const form = new FormData();

    form.append('files[]', fs.createReadStream(filePath));

    const response = await axios.post(
        'https://uguu.se/upload.php',
        form,
        {
            headers: form.getHeaders(),
            timeout: 60000
        }
    );

    const file = response.data?.files?.[0];

    if (typeof file === 'string') return file;
    if (file?.url) return file.url;
    if (file?.url_full) return file.url_full;

    throw new Error('Uguu upload failed: ' + JSON.stringify(response.data));
}

// Unwrap WhatsApp message wrappers
function unwrapMessage(message) {
    let msg = message;

    while (msg) {
        if (msg.ephemeralMessage?.message) {
            msg = msg.ephemeralMessage.message;
        } else if (msg.viewOnceMessage?.message) {
            msg = msg.viewOnceMessage.message;
        } else if (msg.viewOnceMessageV2?.message) {
            msg = msg.viewOnceMessageV2.message;
        } else if (msg.documentWithCaptionMessage?.message) {
            msg = msg.documentWithCaptionMessage.message;
        } else {
            break;
        }
    }

    return msg || {};
}

cmd({
    pattern: 'url',
    alias: ['geturl'],
    desc: 'Get a public URL for media',
    category: 'General',
    react: '🔗'
}, async (conn, mek, m, {
    from,
    quoted,
    reply
}) => {
    let tempFile;

    try {
        const currentMessage = unwrapMessage(mek?.message || m?.message || {});

        let mediaMessage = null;
        let mediaType = null;

        const mediaTypes = [
            'imageMessage',
            'videoMessage',
            'audioMessage',
            'documentMessage',
            'stickerMessage'
        ];

        // Check current message first
        for (const type of mediaTypes) {
            if (currentMessage[type]) {
                mediaMessage = currentMessage[type];
                mediaType = type.replace('Message', '');
                break;
            }
        }

        // Check quoted message if current message has no media
        if (!mediaMessage && quoted) {
            const quotedMessage = unwrapMessage(
                quoted.message || quoted.msg || quoted
            );

            for (const type of mediaTypes) {
                if (quotedMessage[type]) {
                    mediaMessage = quotedMessage[type];
                    mediaType = type.replace('Message', '');
                    break;
                }
            }
        }

        // Check WhatsApp context quoted message
        if (!mediaMessage) {
            const context =
                currentMessage.extendedTextMessage?.contextInfo;

            const quotedMessage = unwrapMessage(
                context?.quotedMessage || {}
            );

            for (const type of mediaTypes) {
                if (quotedMessage[type]) {
                    mediaMessage = quotedMessage[type];
                    mediaType = type.replace('Message', '');
                    break;
                }
            }
        }

        if (!mediaMessage) {
            return reply(
                '❌ Reply to an image, video, audio, document or sticker with .url'
            );
        }

        reply('⏳ Uploading your media, please wait...');

        const buffer = await downloadMedia(mediaMessage, mediaType);

        if (!buffer.length) {
            throw new Error('Downloaded media is empty');
        }

        const extensions = {
            image: '.jpg',
            video: '.mp4',
            audio: '.ogg',
            document: '.bin',
            sticker: '.webp'
        };

        const ext = extensions[mediaType] || '.bin';

        tempFile = path.join(
            os.tmpdir(),
            `draxen-url-${Date.now()}${ext}`
        );

        fs.writeFileSync(tempFile, buffer);

        let url;

        if (mediaType === 'image') {
            url = await uploadTelegraph(tempFile);
        } else {
            url = await uploadUguu(tempFile);
        }

        await reply(
            `✅ *MEDIA UPLOADED SUCCESSFULLY*\n\n` +
            `📁 Type: ${mediaType}\n` +
            `🔗 URL: ${url}\n\n` +
            `> Powered by DRAXEN-MINI`
        );

    } catch (error) {
        console.error('URL COMMAND ERROR:', error);

        await reply(
            '❌ Failed to upload media.\n\n' +
            'Error: ' + (error.message || 'Unknown error')
        );

    } finally {
        if (tempFile && fs.existsSync(tempFile)) {
            fs.unlinkSync(tempFile);
        }
    }
});
