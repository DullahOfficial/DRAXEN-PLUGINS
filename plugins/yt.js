const axios = require('axios');
const { cmd } = require("../command");

const FOOTER = '\n\n> Draxen is fast';
const PAIR_LINK = '\n> 🔗 Pair: https://draxen-mini-bot.vercel.app';

module.exports = {
    name: 'play',
    description: 'Search and download songs from YouTube',

    async execute(socket, msg, number, userConfig, loadUserConfigFromMongo, activeSockets, socketCreationTime) {

        const jid = msg.key.remoteJid;

        const fakeQuoted = {
            key: {
                participant: '0@s.whatsapp.net',
                remoteJid: '0@s.whatsapp.net',
                id: msg.key.id
            },
            message: { conversation: 'Verified' },
            contextInfo: {
                mentionedJid: [],
                forwardingScore: 999,
                isForwarded: true
            }
        };

        try {
            const body =
                msg.message?.conversation ||
                msg.message?.extendedTextMessage?.text ||
                '';

            const query = body.split(' ').slice(1).join(' ').trim();

            if (!query) {
                return socket.sendMessage(jid, {
                    text: '🎵 Please provide a song name!\nExample: .play Awara' + FOOTER + PAIR_LINK
                }, { quoted: fakeQuoted });
            }

            await socket.sendMessage(jid, {
                react: { text: '🎵', key: msg.key }
            });

            // Original APIs remain unchanged
            const apis = [
                {
                    url: `https://api.deline.web.id/downloader/ytplay?q=${encodeURIComponent(query)}`,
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
                    url: `https://api.nexray.web.id/downloader/ytplay?q=${encodeURIComponent(query)}`,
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
                        timeout: 60000
                    });

                    const result = api.format(response.data);

                    if (response.data?.status && result.url) {
                        song = result;
                        break;
                    }
                } catch (err) {
                    continue;
                }
            }

            if (!song) {
                throw new Error('No song found or both download APIs failed.');
            }

            const title = song.title || 'Unknown Song';

            const safeTitle = title
                .replace(/[<>:"/\\|?*]/g, '_')
                .slice(0, 80);

            // Song information card
            const caption = [
                '╭─❖ DRAXEN-Ai ❖─╮',
                '',
                '🎧 *PLAY*',
                '',
                `🎵 *Title:* ${title}`,
                `⏱️ *Duration:* ${song.duration || 'Unknown'}`,
                song.views != null
                    ? `👀 *Views:* ${Number(song.views).toLocaleString('en-US')}`
                    : null,
                song.author ? `📺 *Author:* ${song.author}` : null,
                '',
                '📥 *Status:* Downloading...',
                '© POWERED BY DRAXEN-Ai',
                FOOTER.trim(),
                PAIR_LINK.trim()
            ].filter(Boolean).join('\n');

            if (song.thumbnail) {
                await socket.sendMessage(jid, {
                    image: { url: song.thumbnail },
                    caption
                }, { quoted: fakeQuoted });
            } else {
                await socket.sendMessage(jid, {
                    text: caption
                }, { quoted: fakeQuoted });
            }

            // Send audio
            await socket.sendMessage(jid, {
                audio: { url: song.url },
                mimetype: 'audio/mpeg',
                ptt: false,
                fileName: `${safeTitle}.mp3`
            }, { quoted: fakeQuoted });

            // Send MP3 document
            await socket.sendMessage(jid, {
                document: { url: song.url },
                mimetype: 'audio/mpeg',
                fileName: `${safeTitle}.mp3`,
                caption: `🎵 *${title}*${FOOTER}${PAIR_LINK}`
            }, { quoted: fakeQuoted });

            await socket.sendMessage(jid, {
                react: { text: '✅', key: msg.key }
            });

        } catch (error) {
            console.error('DRAXEN PLAY ERROR:', error.message);

            await socket.sendMessage(jid, {
                react: { text: '❌', key: msg.key }
            });

            await socket.sendMessage(jid, {
                text: `❌ *PLAY ERROR*\n\n${error.message}${FOOTER}${PAIR_LINK}`
            }, { quoted: fakeQuoted });
        }
    }
};
