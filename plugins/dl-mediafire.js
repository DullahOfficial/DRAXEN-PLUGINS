
const axios = require("axios");
const { cmd } = require("../command");

cmd({
    pattern: "mediafire",
    alias: ["mfire", "mfdownload"],
    react: "📥",
    desc: "Download files from MediaFire",
    category: "download",
    use: ".mediafire <MediaFire URL>",
    filename: __filename
}, async (conn, mek, m, { from, reply, args }) => {
    try {
        const url = args.join(" ").trim();

        if (!url || !/^https?:\/\/(www\.)?mediafire\.com\//i.test(url)) {
            return reply(
                "❌ Please provide a valid MediaFire URL.\n\nExample:\n.mediafire https://www.mediafire.com/file/..."
            );
        }

        await conn.sendMessage(from, {
            react: { text: "⏳", key: m.key }
        });

        // QADEER-XTECH API
        const apiUrl =
            "https://qadeer-xtech-apis.vercel.app/downloader/mediafire";

        const { data } = await axios.get(apiUrl, {
            params: { url },
            timeout: 60000
        });

        // Read API response
        const result = data?.result?.result;

        if (
            !data?.status ||
            !result ||
            !result.downloads ||
            !result.downloads.length
        ) {
            throw new Error("MediaFire API returned no download link.");
        }

        const fileName =
            result.filename ||
            result.title ||
            "MediaFire_File";

        const downloadUrl = result.downloads.find(
            item => item.type === "file" && item.url
        )?.url;

        if (!downloadUrl) {
            throw new Error("Direct download URL not found.");
        }

        // Download file
        const response = await axios.get(downloadUrl, {
            responseType: "arraybuffer",
            timeout: 180000,
            maxContentLength: 100 * 1024 * 1024,
            maxBodyLength: 100 * 1024 * 1024,
            headers: {
                "User-Agent": "Mozilla/5.0"
            }
        });

        const buffer = Buffer.from(response.data);

        if (!buffer.length) {
            throw new Error("Downloaded file is empty.");
        }

        const ext = fileName.split(".").pop().toLowerCase();

        const mimeTypes = {
            apk: "application/vnd.android.package-archive",
            zip: "application/zip",
            rar: "application/vnd.rar",
            pdf: "application/pdf",
            mp4: "video/mp4",
            mp3: "audio/mpeg",
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            png: "image/png",
            js: "text/javascript",
            txt: "text/plain",
            doc: "application/msword",
            docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        };

        const mimetype =
            mimeTypes[ext] || "application/octet-stream";

        await conn.sendMessage(from, {
            document: buffer,
            fileName: fileName,
            mimetype: mimetype,
            caption:
                `乂 *MEDIAFIRE DOWNLOADER*\n\n` +
                `◦ *Name:* ${fileName}\n` +
                `◦ *Size:* ${result.size || "Unknown"}\n` +
                `◦ *Provider:* MediaFire\n\n` +
                `© DRAXEN-MINI`
        }, { quoted: mek });

        await conn.sendMessage(from, {
            react: { text: "✅", key: m.key }
        });

    } catch (error) {
        console.error("MediaFire Error:", error.response?.data || error.message);

        await conn.sendMessage(from, {
            react: { text: "❌", key: m.key }
        });

        return reply(
            `❌ *MediaFire Download Failed*\n\nReason: ${error.message}`
        );
    }
});
