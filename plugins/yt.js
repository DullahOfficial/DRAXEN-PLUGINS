
const axios = require("axios");
const { cmd } = require("../command");

// ᴅʀᴀxᴇɴ-ᴍɪɴɪ YouTube play / video
// Backend: Qadeer XTech APIs (search + play/video race engines)
const API = "https://dullahxmd-apis-2bd4d68b234d.herokuapp.com";

async function searchFirst(query) {
    const res = await axios.get(`${API}/search/youtube`, {
        params: { q: query },
        timeout: 30000
    });
    const first = res.data?.results?.[0];
    if (!first) throw new Error("No results found");
    return first;
}

function card(kind, meta) {
    return [
        `╭─❖ ᴅʀᴀxᴇɴ-ᴍɪɴɪ ❖─╮`,
        ``,
        `🎧 *${kind}*`,
        ``,
        `🎵 *Title:* ${meta.title || "Unknown"}`,
        `⏱️ *Duration:* ${meta.duration || "Unknown"}`,
        meta.views != null ? `👀 *Views:* ${Number(meta.views).toLocaleString("en-US")}` : null,
        meta.author ? `📺 *Author:* ${meta.author}` : null,
        `📥 *Status:* Downloading...`,
        ``,
        `© POWERED BY ᴅʀᴀxᴇɴ-ᴍɪɴɪ`
    ].filter(Boolean).join("\n");
}

cmd({
    pattern: "play",
    alias: ["yts", "song", "ytmp3", "music"],
    use: ".play <song name>",
    desc: "Search and download song audio from YouTube.",
    category: "download",
    react: "🎵",
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {
    try {
        if (!q) return reply("🎵 Song ka naam do!\nExample: .play awara");
        const meta = await searchFirst(q);
        if (meta.thumbnail) {
            await conn.sendMessage(from, {
                image: { url: meta.thumbnail },
                caption: card("PLAY", meta)
            }, { quoted: mek });
        } else {
            await reply(card("PLAY", meta));
        }
        const res = await axios.get(`${API}/media/play`, {
            params: { query: meta.url || q },
            timeout: 120000
        });
        const downloadUrl = res.data?.downloadUrl;
        if (!res.data?.status || !downloadUrl) {
            return reply("❌ Audio download nahi ho saka, dobara try karo.");
        }
        await conn.sendMessage(from, {
            audio: { url: downloadUrl },
            mimetype: "audio/mpeg",
            ptt: false,
            fileName: `${(meta.title || "draxen-mini").slice(0, 60)}.mp3`
        }, { quoted: mek });
    } catch (e) {
        console.error("DRAXEN PLAY ERROR:", e.message);
        reply(`❌ Error: ${e.message}`);
    }
});

cmd({
    pattern: "video",
    alias: ["ytmp4", "ytv", "ytvideo"],
    use: ".video <video name>",
    desc: "Search and download video from YouTube.",
    category: "download",
    react: "🎬",
    filename: __filename
}, async (conn, mek, m, { from, q, reply }) => {
    try {
        if (!q) return reply("🎬 Video ka naam do!\nExample: .video awara");
        const meta = await searchFirst(q);
        if (meta.thumbnail) {
            await conn.sendMessage(from, {
                image: { url: meta.thumbnail },
                caption: card("VIDEO", meta)
            }, { quoted: mek });
        } else {
            await reply(card("VIDEO", meta));
        }
        const res = await axios.get(`${API}/media/video`, {
            params: { query: meta.url || q },
            timeout: 120000
        });
        const downloadUrl = res.data?.downloadUrl;
        if (!res.data?.status || !downloadUrl) {
            return reply("❌ Video download nahi ho saka, dobara try karo.");
        }
        await conn.sendMessage(from, {
            video: { url: downloadUrl },
            mimetype: "video/mp4",
            caption: `🎬 *${meta.title || "Video"}*\n\n© POWERED BY ᴅʀᴀxᴇɴ-ᴍɪɴɪ`
        }, { quoted: mek });
    } catch (e) {
        console.error("DRAXEN VIDEO ERROR:", e.message);
        reply(`❌ Error: ${e.message}`);
    }
});

