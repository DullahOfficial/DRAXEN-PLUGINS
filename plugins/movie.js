const axios = require('axios');
const { cmd } = require('../command');

// Backend: Qadeer XTech APIs (Meer's own API)
//  - /movie/globalmoviesearch + /movie/globalmoviedl (CineBase/GlobalMovie)
//  - fallback: /movie/movieboxsearch + /movie/movieboxdl, then Filmyzilla links
// Full movie is sent as a WhatsApp DOCUMENT (480p preferred, streamed by URL).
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
function pickQuality(downloads) {
    const ok = (downloads || []).filter(d => d.url);
    return ok.find(d => d.resolution === 480)
        || ok.filter(d => d.resolution < 480).pop()
        || ok.find(d => d.resolution === 360)
        || ok[0];
}
function sizeText(d) {
    if (d.size_mb) return `${Math.round(d.size_mb)} MB`;
    if (d.size) return `${Math.round(d.size / 1000000)} MB`;
    return '';
}

cmd({
    pattern: "movie",
    alias: ["film", "moviedl"],
    desc: "Full movie WhatsApp document mein bhejo.",
    category: "download",
    react: "🎬",
    filename: __filename
},
async (conn, mek, m, { from, q, reply }) => {
    try {
        const query = (q || "").trim();
        if (!query) return reply("🎬 *ᴅʀᴀxᴇɴ-ᴍɪɴɪ Movie*\n\nMovie ka naam likho.\nExample: .movie Pathaan");

        // 1) Search via Meer's API (GlobalMovie, then MovieBox fallback)
        let hit = null;
        for (const v of variantsOf(query)) {
            try {
                const s = await axios.get(`${API}/movie/globalmoviesearch`, { params: { q: v, limit: 10 }, timeout: 60000 });
                const res = (s.data?.results || []).filter(x => x.type === 'movie' && x.detailPath);
                if (res.length) { hit = res[0]; break; }
            } catch {}
        }
        if (!hit) {
            for (const v of variantsOf(query)) {
                try {
                    const s = await axios.get(`${API}/movie/movieboxsearch`, { params: { q: v }, timeout: 60000 });
                    const res = (s.data?.results || []).filter(x => x.type === 'movie' && x.detailPath);
                    if (res.length) { hit = res[0]; break; }
                } catch {}
            }
        }

        if (hit) {
            // 2) Direct MP4 links via Meer's API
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
            const pick = pickQuality(downloads);
            if (pick) {
                const title = hit.title || query;
                const info = `*╭─❍══ ᴅʀᴀxᴇɴ-ᴍɪɴɪ ══⊷❍*\n┇◆┋🎬 *${title}*${hit.year ? ` (${hit.year})` : ''}\n┇◆┋📥 Quality: *${pick.quality}* ${sizeText(pick) ? '(' + sizeText(pick) + ')' : ''}\n┇◆┋⏳ *Full movie document mein bhej raha hoon, thoda sabar karo...*\n╰═══════════════════⍟${FOOTER}`;
                if (hit.poster) {
                    await conn.sendMessage(from, { image: { url: hit.poster }, caption: info }, { quoted: mek }).catch(() => reply(info));
                } else await reply(info);

                const fileName = `${title.replace(/[^\w\- ]+/g, '').trim() || 'movie'}-${pick.quality}.mp4`;
                // Document by URL — Baileys streams it, whole movie is never buffered in RAM.
                try {
                    await conn.sendMessage(from, {
                        document: { url: pick.url },
                        mimetype: 'video/mp4',
                        fileName,
                        caption: `🎬 *${title}* — Full Movie (${pick.quality})${FOOTER}`
                    }, { quoted: mek });
                    return;
                } catch (e) {
                    console.error('Movie document send failed:', e.message);
                    // Fallback: Meer's API stream proxy as document URL
                    try {
                        const proxyUrl = `${API}/movie/movieboxdownload?subjectId=${encodeURIComponent(hit.subjectId || '')}&detailPath=${encodeURIComponent(hit.detailPath)}&quality=${pick.resolution || 480}&title=${encodeURIComponent(title)}`;
                        await conn.sendMessage(from, {
                            document: { url: proxyUrl },
                            mimetype: 'video/mp4',
                            fileName,
                            caption: `🎬 *${title}* — Full Movie (${pick.quality})${FOOTER}`
                        }, { quoted: mek });
                        return;
                    } catch (e2) {
                        console.error('Movie proxy document failed:', e2.message);
                    }
                }
                // Last fallback: direct links list (honest message)
                let caption = `⚠️ *${title}* document mein nahi ja saki, ye direct download links hain:\n`;
                downloads.slice(0, 6).forEach((d, i) => {
                    caption += `\n*${i + 1}. ${d.quality} ${sizeText(d) ? '(' + sizeText(d) + ')' : ''}*\n${d.url}\n`;
                });
                return reply(caption + FOOTER);
            }
        }

        // 3) Filmyzilla fallback (links)
        let results = [];
        for (const v of variantsOf(query)) {
            const s = await axios.get(`${API}/movie/filmysearch`, { params: { q: v }, timeout: 60000 });
            results = s.data?.result || [];
            if (results.length) break;
        }
        if (!results.length) return reply(`❌ "${query}" movie nahi mili. Naam check karke dobara try karo.${FOOTER}`);
        const first = results[0];
        const dl = await axios.get(`${API}/movie/filmydl`, { params: { url: first.url }, timeout: 60000 });
        const movie = dl.data?.result || {};
        const downloads = movie.downloads || [];
        if (!downloads.length) return reply(`❌ ${first.title} ke download links nahi mile, dobara try karo.${FOOTER}`);
        let caption = `*╭─❍══ ᴅʀᴀxᴇɴ-ᴍɪɴɪ ══⊷❍*\n┇◆┋🎬 *${movie.title || first.title}*\n┇◆┋📥 *Full Movie Download Links:*\n`;
        downloads.slice(0, 8).forEach((d, i) => {
            caption += `\n*${i + 1}. ${d.quality || ''} ${d.size ? '(' + d.size + ')' : ''}*\n${d.url}\n`;
        });
        caption += `\n╰═══════════════════⍟${FOOTER}`;
        const poster = movie.poster || first.poster;
        if (poster) await conn.sendMessage(from, { image: { url: poster }, caption }, { quoted: mek });
        else await reply(caption);
    } catch (e) {
        console.error('Movie command error:', e.message);
        reply(`❌ Movie download failed, dobara try karo.${FOOTER}`);
    }
});
