
const axios = require('axios');
const { cmd } = require('../command');

const BASE_URL = 'https://dullahxmd-apis-2bd4d68b234d.herokuapp.com';

cmd({
    pattern: 'screenshot',
    alias: ['ss', 'webshot'],
    desc: 'Take a screenshot of any website',
    category: 'tools',
    react: '📸',
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {

    try {
        if (!q) {
            return reply(
                '📸 Please provide a website URL.\n\n' +
                'Example: .screenshot https://google.com'
            );
        }

        let website = q.trim();

        if (!/^https?:\/\//i.test(website)) {
            website = 'https://' + website;
        }

        await conn.sendMessage(from, {
            react: { text: '⏳', key: m.key }
        });

        const response = await axios.get(
            `${BASE_URL}/api/tools/screenshot`,
            {
                params: { url: website },
                timeout: 120000
            }
        );

        const result = response.data?.result;

        const imageUrl =
            result?.screenshot ||
            result?.screenshotUrl ||
            result?.image ||
            result?.url;

        if (!response.data?.status || !imageUrl) {
            throw new Error('Screenshot image was not returned by the API.');
        }

        await conn.sendMessage(from, {
            image: { url: imageUrl },
            caption:
                '📸 *WEBSITE SCREENSHOT*\n\n' +
                `🌐 *Website:* ${website}\n\n` +
                '> Draxen is fast'
        }, { quoted: mek });

        await conn.sendMessage(from, {
            react: { text: '✅', key: m.key }
        });

    } catch (e) {
        console.error('SCREENSHOT ERROR:', e.message);

        await conn.sendMessage(from, {
            react: { text: '❌', key: m.key }
        });

        await reply(`❌ Screenshot failed: ${e.message}`);
    }
});
