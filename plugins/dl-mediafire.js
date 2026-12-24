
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
            return reply("❌ Please provide a valid MediaFire URL.");
        }

        await conn.sendMessage(from, {
            react: { text: "⏳", key: m.key }
        });

        // QADEER-XTECH API
        const apiUrl = "https://qadeer-xtech-apis.vercel.app/downloader/mediafire";

        // STEP 1: Get file information
        const apiResponse = await axios.get(apiUrl, {
            params: { url },
            timeout: 60000,
            validateStatus: () => true
        });

        console.log("MEDIAFIRE API STATUS:", apiResponse.status);
        console.log("MEDIAFIRE API RESPONSE:", apiResponse.data);

        if (apiResponse.status !== 200) {
            throw new Error(`API Error: HTTP ${apiResponse.status}`);
        }

        const data = apiResponse.data;
        const result = data?.result?.result;

        if (!data?.status || !result?.downloads?.length) {
            throw new Error("API did not return a download link.");
        }

        const fileName = result.filename || result.title || "MediaFire_File";

        const downloadUrl = result.downloads.find(
            item => item.type === "file" && item.url
        )?.url;

        if (!downloadUrl) {
            throw new Error("Direct download URL not found.");
        }

        // STEP 2: Download the actual file
        const fileResponse = await axios.get(downloadUrl, {
            responseType: "arraybuffer",
            timeout: 180000,
            maxContentLength: 100 * 1024 * 1024,
            maxBodyLength: 100 * 1024 * 1024,
            headers: {
                "User-Agent": "Mozilla/5.0"
            },
            validateStatus: () => true
        });

        console.log("MEDIAFIRE FILE STATUS:", fileResponse.status);
        console.log("MEDIAFIRE FILE TYPE:", fileResponse.headers["content-type"]);

        if (fileResponse.status < 200 || fileResponse.status >= 300) {
            throw new Error(`File Download Error: HTTP ${fileResponse.status}`);
        }

        if ((fileResponse.headers["content-type"] || "").includes("text/html")) {
            throw new Error("MediaFire returned a webpage instead of the file.");
        }

        const fileBuffer = Buffer.from(fileResponse.data);

        if (!fileBuffer.length) {
            throw new Error("Downloaded file is empty.");
        }

        const ext = fileName.split(".").pop().toLowerCase();

        let mimetype = "application/octet-stream";

        if (ext === "mp4") mimetype = "video/mp4";
        else if (ext === "apk") mimetype = "application/vnd.android.package-archive";
        else if (ext === "zip") mimetype = "application/zip";
        else if (ext === "js") mimetype = "text/javascript";
        else if (ext === "pdf") mimetype = "application/pdf";
        else if (ext === "mp3") mimetype = "audio/mpeg";
        else if (ext === "jpg" || ext === "jpeg") mimetype = "image/jpeg";
        else if (ext === "png") mimetype = "image/png";

        // STEP 3: Send file
        await conn.sendMessage(from, {
            document: fileBuffer,
            fileName: fileName,
            mimetype: mimetype,
            caption:
                `*MediaFire Download*\n\n` +
                `📄 *File:* ${fileName}\n\n` +
                `Powered by ᴅʀᴀxᴇɴ-ᴍɪɴɪ`
        }, { quoted: mek });

        await conn.sendMessage(from, {
            react: { text: "✅", key: m.key }
        });

    } catch (error) {
        console.error("MediaFire Error:", error.message);

        await conn.sendMessage(from, {
            react: { text: "❌", key: m.key }
        });

        return reply(
            `❌ *MediaFire Download Failed*\n\nReason: ${error.message}`
        );
    }
});

