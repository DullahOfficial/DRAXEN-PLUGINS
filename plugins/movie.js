const axios = require('axios');
const { cmd } = require('../command');

// Meer's Falcon MD .movie flow, DRAXEN-MINI version.
// Backend: Meer's OWN API only (qadeerxd-apis) — no API key in this file.
//  Search:  /movie/globalmoviesearch?q=&limit=24
//  Links:   /movie/globalmoviedl?id=detailPath  (fallback /movie/movieboxdl)
// Flow: numbered list -> reply with number -> lowest-quality MP4 as document.
const API = "https://qadeerxd-apis.onrender.com";
const FOOTER = "\n\n> *© POWERED BY ᴅʀᴀxᴇɴ-ᴍɪɴɪ*";

function variantsOf(query) {
    return [...new Set([
        query,
        query.replace(/-/g, ' '),
        query.replace(/spiderman/gi, 'spider man').replace(/ironman/gi, 'iron man')
             .replace(/superman/gi, 'super man').replace(/antman/gi, 'ant man')
             .replace(/aquaman/gi, 'aqua man').replace(/deadpool/gi, 'dead pool')
    ])];
}
function sizeText(d) {
    if (d.size_mb) return `${Math.round(d.size_mb)} MB`;
    if (d.size) return `${Math.round(d.size / 1000000)} MB`;
    return '';
}

async function downloadAndSend(conn, mek, from, reply, hit) {
    const title = hit.title || 'movie';
    try {
        await conn.sendMessage(from, { react: { text: '⏳', key: mek.key } }).catch(() => {});

        // Direct MP4 links via Meer's API (GlobalMovie, then MovieBox fallback)
        let downloads = [];
        try {
            const dl = await axios.get(`${API}/movie/globalmoviedl`, { params: { id: hit.detailPath }, timeout: 60000 });
            downloads = dl.data?.downloads || [];
        } catch {}
        if (!downloads.length && hit.subjectId) {
            try {
                const dl = await axios.get(`${API}/movie/movieboxdl`, {
                    params: { subjectId: hit.subjectId, detailPath: hit.detailPath }, timeout: 60000
                });
                downloads = dl.data?.downloads || [];
            } catch {}
        }
        downloads = downloads.filter(d => d.url && !/\.m3u8(\?|$)/i.test(d.url));
        if (!downloads.length) {
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } }).catch(() => {});
            return reply(`❌ *${title}* ka download link nahi mila, dobara try karo.${FOOTER}`);
        }

        // Lowest quality first (Falcon flow — halki file, jaldi jaati hai)
        downloads.sort((a, b) => (a.resolution || 9999) - (b.resolution || 9999));
        const pick = downloads[0];
        const quality = pick.quality || `${pick.resolution || ''}p`;
        const safeName = `${title.replace(/[^\w\s-]/g, '').trim().slice(0, 80) || 'movie'}.mp4`;

        const info = `*╭─❍══ ᴅʀᴀxᴇɴ-ᴍɪɴɪ ══⊷❍*\n┇◆┋🎬 *${title}*${hit.year ? ` (${hit.year})` : ''}\n┇◆┋📥 Quality: *${quality}* ${sizeText(pick) ? '(' + sizeText(pick) + ')' : ''}\n┇◆┋⏳ *Full movie document mein bhej raha hoon, thoda sabar karo...*\n╰═══════════════════⍟${FOOTER}`;
        if (hit.poster) {
            await conn.sendMessage(from, { image: { url: hit.poster }, caption: info }, { quoted: mek }).catch(() => reply(info));
        } else await reply(info);

        // Full movie as WhatsApp document, streamed by URL
        try {
            await conn.sendMessage(from, {
                document: { url: pick.url },
                mimetype: 'video/mp4',
                fileName: safeName,
                caption: `🎥 *Movie Downloaded*\n🎬 *Title:* ${title}\n📦 *Size:* ${sizeText(pick) || quality}${FOOTER}`
            }, { quoted: mek });
            await conn.sendMessage(from, { react: { text: '✅', key: mek.key } }).catch(() => {});
            return;
        } catch (e) {
            console.error('Movie document send failed:', e.message);
            // Fallback: Meer's API stream proxy as document URL
            try {
                const proxyUrl = `${API}/movie/movieboxdownload?subjectId=${encodeURIComponent(hit.subjectId || '')}&detailPath=${encodeURIComponent(hit.detailPath)}&quality=${pick.resolution || 360}&title=${encodeURIComponent(title)}`;
                await conn.sendMessage(from, {
                    document: { url: proxyUrl },
                    mimetype: 'video/mp4',
                    fileName: safeName,
                    caption: `🎥 *Movie Downloaded*\n🎬 *Title:* ${title}\n📦 *Size:* ${sizeText(pick) || quality}${FOOTER}`
                }, { quoted: mek });
                await conn.sendMessage(from, { react: { text: '✅', key: mek.key } }).catch(() => {});
                return;
            } catch (e2) {
                console.error('Movie proxy document failed:', e2.message);
            }
        }
        // Last fallback: direct links (honest message)
        let caption = `⚠️ *${title}* document mein nahi ja saki, ye direct download links hain:\n`;
        downloads.slice(0, 6).forEach((d, i) => {
            caption += `\n*${i + 1}. ${d.quality || d.resolution + 'p'} ${sizeText(d) ? '(' + sizeText(d) + ')' : ''}*\n${d.url}\n`;
        });
        return reply(caption + FOOTER);
    } catch (e) {
        console.error('Movie download error:', e.message);
        await conn.sendMessage(from, { react: { text: '❌', key: mek.key } }).catch(() => {});
        return reply(`❌ Download failed, dobara try karo.${FOOTER}`);
    }
}

cmd({
    pattern: "movie",
    alias: ["film", "moviedl"],
    desc: "Search and download movies – reply with number to choose",
    category: "download",
    react: "🎬",
    filename: __filename
},
async (conn, mek, m, { from, q, reply, prefix }) => {
    try {
        const query = (q || "").trim();
        if (!query) return reply(`🎬 *ᴅʀᴀxᴇɴ-ᴍɪɴɪ Movie*\n\nMovie ka naam likho.\nExample: ${prefix || '.'}movie Spider-Man${FOOTER}`);

        await conn.sendMessage(from, { react: { text: '⏳', key: mek.key } }).catch(() => {});

        // Search via Meer's API (spiderman normalization ke saath)
        let results = [];
        for (const v of variantsOf(query)) {
            try {
                const s = await axios.get(`${API}/movie/globalmoviesearch`, { params: { q: v, limit: 24 }, timeout: 60000 });
                results = (s.data?.results || [])
                    .filter(x => x.title && x.detailPath && x.type === 'movie' && x.hasResource !== false)
                    .slice(0, 10);
                if (results.length) break;
            } catch {}
        }
        if (!results.length) {
            await conn.sendMessage(from, { react: { text: '❌', key: mek.key } }).catch(() => {});
            return reply(`❌ "${query}" movie nahi mili. Naam check karke dobara try karo.${FOOTER}`);
        }

        let listMessage = `🎬 *Search results for:* ${query}\n\n`;
        results.forEach((item, i) => {
            listMessage += `${i + 1}. ${item.title}${item.year ? ` (${item.year})` : ''}\n`;
        });
        listMessage += `\n➡️ *Reply with a number (1-${results.length}) to download.*${FOOTER}`;

        const sentMsg = await conn.sendMessage(from, { text: listMessage }, { quoted: mek });
        const messageID = sentMsg.key.id;

        const listener = async (msgData) => {
            try {
                const receivedMsg = msgData.messages?.[0];
                if (!receivedMsg?.message) return;
                if (receivedMsg.message.extendedTextMessage?.contextInfo?.stanzaId !== messageID) return;

                const text = receivedMsg.message.conversation || receivedMsg.message.extendedTextMessage?.text || '';
                const num = parseInt(String(text).trim(), 10);
                if (isNaN(num) || num < 1 || num > results.length) {
                    await conn.sendMessage(from, { react: { text: '❌', key: receivedMsg.key } }).catch(() => {});
                    await reply(`❌ Please reply with a number between 1 and ${results.length}.`);
                    return;
                }
                conn.ev.off('messages.upsert', listener);
                await downloadAndSend(conn, receivedMsg, from, reply, results[num - 1]);
            } catch (e) {
                console.error('Movie listener error:', e.message);
            }
        };

        conn.ev.on('messages.upsert', listener);
        setTimeout(() => conn.ev.off('messages.upsert', listener), 120000);
        await conn.sendMessage(from, { react: { text: '📋', key: mek.key } }).catch(() => {});
    } catch (e) {
        console.error('Movie search error:', e.message);
        await conn.sendMessage(from, { react: { text: '❌', key: mek.key } }).catch(() => {});
        reply(`❌ Movie search failed, dobara try karo.${FOOTER}`);
    }
});
