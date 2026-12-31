const axios = require("axios");
const { cmd } = require("../command");

// ᴅʀᴀxᴇɴ-ᴍɪɴɪ YouTube play / video
// Backend: KnightBot API (knightbotapi.stream)
// Free shared key ki daily limit hai; apni key ho to KNIGHT_API_KEY env mein daalo.
const API = "https://knightbotapi.stream";
const API_KEY = process.env.KNIGHT_API_KEY || "knight";

function isYoutubeUrl(text) {
    return /(?:youtube\.com\/(?:watch|shorts|live)|youtu\.be\/)/i.test(String(text || ""));
}

function pick(obj, keys) {
    if (!obj || typeof obj !== "object") return null;
    for (const k of keys) {
        if (obj[k] != null && obj[k] !== "") return obj[k];
    }
    for (const v of Object.values(obj)) {
        if (v && typeof v === "object") {
            const found = pick(v, keys);
            if (found != null) return found;
        }
    }
    return null;
}

async function knight(kind, query) {
    const isUrl = isYoutubeUrl(query);
    const path = kind === "audio"
        ? (isUrl ? "/api/download/ytaudio" : "/api/ytmp3")
        : (isUrl ? "/api/download/ytmp4" : "/api/ytmp4");
    const params = { apikey: API_KEY };
    if (isUrl) {
        params.url = query;
        params.format = kind === "audio" ? "128kbps" : "480p";
    } else {
        params.query = query;
    }
    const res = await axios.get(`${API}${path}`, {
        params,
        timeout: 120000,
        validateStatus: () => true
    });
    const data = res.data || {};
    let downloadUrl = pick(data, ["download", "downloadUrl", "download_url", "url", "link"]);
    if (downloadUrl && String(downloadUrl).startsWith("/")) {
        downloadUrl = API + downloadUrl;
    }
    if (!data.success || !downloadUrl || !/^https?:\/\//i.test(String(downloadUrl))) {
        const apiError = pick(data, ["error", "message"]) || `HTTP ${res.status}`;
        throw new Error(String(apiError));
    }
    return {
        downloadUrl: String(downloadUrl),
        title: pick(data, ["title", "name"]) || query,
        duration: pick(data, ["duration", "timestamp"]),
        views: pick(data, ["views", "viewCount"]),
        author: pick(data, ["author", "channel", "uploader"]),
        thumbnail: pick(data, ["thumbnail", "thumb", "image", "cover"])
    };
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

async function sendCard(conn, mek, from, reply, kind, meta) {
    if (meta.thumbnail && /^https?:\/\//i.test(String(meta.thumbnail))) {
        try {
            await conn.sendMessage(from, {
                image: { url: meta.thumbnail },
                caption: card(kind, meta)
            }, { quoted: mek });
            return;
        } catch (e) { /* thumbnail fail ho to text card */ }
    }
    await reply(card(kind, meta));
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
        const meta = await knight("audio", q);
        await sendCard(conn, mek, from, reply, "PLAY", meta);
        await conn.sendMessage(from, {
            audio: { url: meta.downloadUrl },
            mimetype: "audio/mpeg",
            ptt: false,
            fileName: `${String(meta.title || "draxen-mini").slice(0, 60)}.mp3`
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
        const meta = await knight("video", q);
        await sendCard(conn, mek, from, reply, "VIDEO", meta);
        await conn.sendMessage(from, {
            video: { url: meta.downloadUrl },
            mimetype: "video/mp4",
            caption: `🎬 *${meta.title || "Video"}*\n\n© POWERED BY ᴅʀᴀxᴇɴ-ᴍɪɴɪ`
        }, { quoted: mek });
    } catch (e) {
        console.error("DRAXEN VIDEO ERROR:", e.message);
        reply(`❌ Error: ${e.message}`);
    }
});
