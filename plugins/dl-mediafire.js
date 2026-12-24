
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
        "❌ Please provide a valid MediaFire URL\n\nExample:\n.mediafire https://www.mediafire.com/file/..."
      );
    }

    await conn.sendMessage(from, {
      react: { text: "⏳", key: m.key }
    });

    // QADEER-XTECH MEDIADOWN API
    const apiUrl =
      "https://qadeer-xtech-apis.vercel.app/downloader/mediadown";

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

    const result = apiResponse.data?.result;

    if (!apiResponse.data?.status || !result?.media?.length) {
      throw new Error("API did not return a downloadable file.");
    }

    const media = result.media.find(
      item => item.type === "file" && item.url
    );

    if (!media) {
      throw new Error("No file URL was returned by the API.");
    }

    const downloadUrl = media.url;
    const fileName =
      result.title ||
      `MediaFire_File.${media.extension || "bin"}`;

    // Download and verify the returned URL
    const fileResponse = await axios.get(downloadUrl, {
      responseType: "arraybuffer",
      timeout: 120000,
      maxContentLength: 100 * 1024 * 1024,
      maxBodyLength: 100 * 1024 * 1024,
      validateStatus: () => true
    });

    const contentType =
      (fileResponse.headers["content-type"] || "").toLowerCase();

    console.log("MEDIAFIRE FILE STATUS:", fileResponse.status);
    console.log("MEDIAFIRE FILE TYPE:", contentType);

    if (fileResponse.status !== 200) {
      throw new Error(`File download failed: HTTP ${fileResponse.status}`);
    }

    if (
      contentType.includes("text/html") ||
      contentType.includes("application/json")
    ) {
      throw new Error(
        "The API returned a MediaFire webpage instead of the actual file. A direct download link is needed."
      );
    }

    const fileBuffer = Buffer.from(fileResponse.data);

    if (!fileBuffer.length) {
      throw new Error("Downloaded file is empty.");
    }

    const ext = (
      media.extension ||
      fileName.split(".").pop() ||
      "bin"
    ).toLowerCase();

    const mimeTypes = {
      mp4: "video/mp4",
      apk: "application/vnd.android.package-archive",
      zip: "application/zip",
      js: "text/javascript",
      pdf: "application/pdf",
      mp3: "audio/mpeg",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      txt: "text/plain",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      xls: "application/vnd.ms-excel",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    };

    const mimetype =
      mimeTypes[ext] || "application/octet-stream";

    await conn.sendMessage(
      from,
      {
        document: fileBuffer,
        fileName: fileName.includes(".")
          ? fileName
          : `${fileName}.${ext}`,
        mimetype,
        caption: `*MediaFire Download*\n\n📄 *File:* ${fileName}\n\nPowered by ᴅʀᴀxᴇɴ-ᴍɪɴɪ`
      },
      { quoted: mek }
    );

    await conn.sendMessage(from, {
      react: { text: "✅", key: m.key }
    });

  } catch (error) {
    console.error("MEDIAFIRE ERROR:", error);

    await reply(
      `❌ *MediaFire Download Failed*\n\nReason: ${error.message}`
    );

    await conn.sendMessage(from, {
      react: { text: "❌", key: m.key }
    });
  }
});

