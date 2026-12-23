const axios = require('axios');
const { cmd } = require('../command');

// Backend: Qadeer XTech APIs (Meer's own API — Filmyzilla full movie search + download links)
const API = "https://qadeerxd-apis.onrender.com";

cmd({
    pattern: "movie",
    alias: ["film", "moviedl"],
    desc: "Download full movie (all qualities).",
    category: "download",
    react: "🎬",
    filename: __filename
},
async (conn, mek, m, { from, q, reply }) => {
    try {
        const query = (q || "").trim();
        if (!query) return reply("🎬 *ᴅʀᴀxᴇɴ-ᴍɪɴɪ Movie*\n\nMovie ka naam likho.\nExample: .movie Pathaan");

        const search = await axios.get(`${API}/movie/filmysearch`, {
            params: { q: query }, timeout: 60000
        });
        const results = search.data?.result || [];
        if (!results.length) return reply(`❌ "${query}" movie nahi mili. Naam check karke dobara try karo.\n\n> *© POWERED BY ᴅʀᴀxᴇɴ-ᴍɪɴɪ*`);

        const first = results[0];
        const dl = await axios.get(`${API}/movie/filmydl`, {
            params: { url: first.url }, timeout: 60000
        });
        const movie = dl.data?.result || {};
        const downloads = movie.downloads || [];
        if (!downloads.length) return reply(`❌ ${first.title} ke download links nahi mile, dobara try karo.\n\n> *© POWERED BY ᴅʀᴀxᴇɴ-ᴍɪɴɪ*`);

        let caption = `*╭─❍══ ᴅʀᴀxᴇɴ-ᴍɪɴɪ ══⊷❍*\n┇◆┋🎬 *${movie.title || first.title}*\n┇◆┋📥 *Full Movie Download Links:*\n`;
        downloads.slice(0, 8).forEach((d, i) => {
            caption += `\n*${i + 1}. ${d.quality || ''} ${d.size ? '(' + d.size + ')' : ''}*\n${d.url}\n`;
        });
        caption += `\n╰═══════════════════⍟\n\n> *© POWERED BY ᴅʀᴀxᴇɴ-ᴍɪɴɪ*`;

        const poster = movie.poster || first.poster;
        if (poster) {
            await conn.sendMessage(from, { image: { url: poster }, caption }, { quoted: mek });
        } else {
            await reply(caption);
        }
    } catch (e) {
        console.error('Movie command error:', e.message);
        reply(`❌ Movie download failed, dobara try karo.\n\n> *© POWERED BY ᴅʀᴀxᴇɴ-ᴍɪɴɪ*`);
    }
});
