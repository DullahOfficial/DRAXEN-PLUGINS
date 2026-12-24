const axios = require('axios');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { cmd } = require('../command');

// Meer's Falcon MD .movie flow, DRAXEN-MINI version.
// Backend: Meer's OWN API only (qadeerxd-apis) — no API key in this file.
//  Search:  /movie/globalmoviesearch?q=&limit=24
//  Links:   /movie/globalmoviedl?id=detailPath  (fallback /movie/movieboxdl)
// Flow: numbered list -> reply with number -> lowest-quality MP4 as document.
const API = "https://qadeerxd-apis.onrender.com";
const FOOTER = "\n\n> *© POWERED BY ᴅʀᴀxᴇɴ-ᴍɪɴɪ*";


// ─── Falcon MD streamdl helpers (self-contained copy) ───
// Baileys ka { url } fetch CDN se fail hota hai ("Failed to fetch stream"),
// is liye Falcon ki tarah pehle temp file mein download, phir disk se bhejo.
async function downloadToTempFile(url, { timeout = 180000, headers = {}, maxBytes = 2 * 1024 * 1024 * 1024, label = 'file' } = {}) {
    const tmp = path.join(os.tmpdir(), `draxen-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`);
    const res = await axios.get(url, {
        responseType: 'stream', timeout, maxRedirects: 5,
        headers: { 'User-Agent': 'Mozilla/5.0', ...headers },
        validateStatus: st => st >= 200 && st < 300
    });
    let size = 0;
    await new Promise((resolve, reject) => {
        const ws = fs.createWriteStream(tmp);
        const fail = (e) => { try { res.data.destroy(); } catch {} try { ws.destroy(); } catch {} reject(e); };
        res.data.on('data', (chunk) => {
            size += chunk.length;
            if (size > maxBytes) { const e = new Error('File too large — max 2GB.'); e.tooLarge = true; fail(e); }
        });
        res.data.on('error', fail);
        ws.on('error', fail);
        ws.on('finish', resolve);
        res.data.pipe(ws);
    }).catch(async (e) => { await fs.promises.unlink(tmp).catch(() => {}); throw e; });
    if (!size) { await fs.promises.unlink(tmp).catch(() => {}); throw new Error('Downloaded file empty hai'); }
    return { path: tmp, size };
}
async function sendWithLogs(file, sendFn) {
    console.log(`Movie sending document from disk: ${(file.size / 1024 / 1024).toFixed(1)} MB`);
    return sendFn(fs.createReadStream(file.path));
}
async function cleanupTempFile(file) {
    if (file?.path) await fs.promises.unlink(file.path).catch(() => {});
}
let movieBusy = false;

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

        // Falcon method: temp file mein download, phir disk se document
        if (movieBusy) return reply(`⏳ Ek movie pehle se download ho rahi hai, thoda sabar karke dobara try karo.${FOOTER}`);
        movieBusy = true;
        let videoFile = null;
        try {
            // Meer API proxy FIRST: GlobalMovie /proxy-api/dl CDN 429 ko bypass
            // karta hai (Falcon MD isi liye chalta hai). Key Render env mein hai.
            const gmProxyUrl = `${API}/movie/globalmovieproxy?url=${encodeURIComponent(pick.url)}&name=${encodeURIComponent(safeName)}&dp=${encodeURIComponent(hit.detailPath)}`;
            const mbProxyUrl = `${API}/movie/movieboxdownload?subjectId=${encodeURIComponent(hit.subjectId || '')}&detailPath=${encodeURIComponent(hit.detailPath)}&quality=${pick.resolution || 360}&title=${encodeURIComponent(title)}`;
            const tryUrls = [gmProxyUrl, pick.url, mbProxyUrl];
            let lastErr = null;
            for (const u of tryUrls) {
                try {
                    videoFile = await downloadToTempFile(u, {
                        timeout: 900000,
                        headers: { 'User-Agent': 'Mozilla/5.0' },
                        maxBytes: 2 * 1024 * 1024 * 1024,
                        label: 'movie'
                    });
                    break;
                } catch (e) {
                    lastErr = e;
                    console.error('Movie temp download failed:', e.response?.status || '', e.message);
                }
            }
            if (!videoFile) throw lastErr || new Error('download failed');
            const fileSizeMB = (videoFile.size / 1024 / 1024).toFixed(2);
            await sendWithLogs(videoFile, (stream) => conn.sendMessage(from, {
                document: { stream },
                mimetype: 'video/mp4',
                fileName: safeName,
                caption: `🎥 *Movie Downloaded*\n🎬 *Title:* ${title}\n📦 *Size:* ${sizeText(pick) || fileSizeMB + ' MB'}${FOOTER}`
            }, { quoted: mek }));
            await conn.sendMessage(from, { react: { text: '✅', key: mek.key } }).catch(() => {});
            return;
        } catch (e) {
            console.error('Movie document send failed:', e.response?.status || '', e.message);
            if (e.tooLarge) return reply(`❌ File too large — max 2GB.${FOOTER}`);
        } finally {
            await cleanupTempFile(videoFile);
            movieBusy = false;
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
