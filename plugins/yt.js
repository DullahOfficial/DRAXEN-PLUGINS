
const axios = require('axios');
const { cmd } = require('../command');

const FOOTER = '\n\n> Draxen is fast';
const PAIR_LINK = '\n> 🔗 Pair: https://draxen-mini-bot.vercel.app';

cmd({
    pattern: 'play',
    alias: ['song', 'music', 'ytmp3', 'yts'],
    desc: 'Search and download songs from YouTube',
    category: 'download',
    react: '🎵',
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {

    try {
        if (!q) {
            return reply(
                '🎵 Please provide a song name!\nExample: .play Awara' +
                FOOTER + PAIR_LINK
            );
        }

        await conn.sendMessage(from, {
            react: { text: '⏳', key: m.key }
        });

        const apis = [
            {
                url: 'https://api.deline.web.id/downloader/ytplay',
                format: res => ({
                    url: res.result?.dlink,
                    title: res.result?.title,
                    thumbnail: res.result?.thumbnail,
                    duration: res.result?.duration,
                    views: res.result?.views,
                    author: res.result?.author
                })
            },
            {
                url: 'https://api.nexray.web.id/downloader/ytplay',
                format: res => ({
                    url: res.result?.download_url,
                    title: res.result?.title,
                    thumbnail: res.result?.thumbnail,
                    duration: res.result?.duration,
                    views: res.result?.views,
                    author: res.result?.author
                })
            }
        ];

        let song = null;

        for (const api of apis) {
            try {
                const response = await axios.get(api.url, {
                    params: { q },
                    timeout: 60000
                });

                const result = api.format(response.data);

                if (response.data?.status && result.url) {
                    song = result;
                    break;
                }
            } catch (err) {
                console.log('PLAY API ERROR:', err.message);
            }
        }

        if (!song) {
            throw new Error('Song not found or APIs unavailable.');
        }

        const title = song.title || 'Unknown Song';

        const safeTitle = title
            .replace(/[<>:"/\\|?*]/g, '_')
            .slice(0, 80);

        const caption = [
            '╭─❖ DRAXEN-MINI ❖─╮',
            '',
            '🎧 *NOW PLAYING*',
            '',
            `🎵 *Title:* ${title}`,
            `⏱️ *Duration:* ${song.duration || 'Unknown'}`,
            song.views != null
                ? `👀 *Views:* ${Number(song.views).toLocaleString('en-US')}`
                : null,
            song.author ? `📺 *Author:* ${song.author}` : null,
            '',
            '📥 *Status:* Downloading...',
            '© POWERED BY DRAXEN-MINI',
            FOOTER.trim(),
            PAIR_LINK.trim()
        ].filter(Boolean).join('\n');

        if (song.thumbnail) {
            await conn.sendMessage(from, {
                image: { url: song.thumbnail },
                caption
            }, { quoted: mek });
        } else {
            await reply(caption);
        }

        await conn.sendMessage(from, {
            audio: { url: song.url },
            mimetype: 'audio/mpeg',
            ptt: false,
            fileName: `${safeTitle}.mp3`
        }, { quoted: mek });

        await conn.sendMessage(from, {
            document: { url: song.url },
            mimetype: 'audio/mpeg',
            fileName: `${safeTitle}.mp3`,
            caption: `🎵 *${title}*${FOOTER}${PAIR_LINK}`
        }, { quoted: mek });

        await conn.sendMessage(from, {
            react: { text: '✅', key: m.key }
        });

    } catch (e) {
        console.error('DRAXEN PLAY ERROR:', e);

        await conn.sendMessage(from, {
            react: { text: '❌', key: m.key }
        });

        await reply(
            `❌ *PLAY ERROR*\n\n${e.message}` +
            FOOTER + PAIR_LINK
        );
    }
});
