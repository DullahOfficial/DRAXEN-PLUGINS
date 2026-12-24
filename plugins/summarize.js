
const axios = require("axios");
const { cmd } = require("../command");

cmd({
    pattern: "summarize",
    alias: ["summary", "shorten"],
    desc: "Summarize long text using AI",
    category: "ai",
    react: "📝",
    filename: __filename
},
async (conn, mek, m, { from, args, q, reply, react }) => {
    try {
        const text = (q || args.join(" ")).trim();

        if (!text) {
            return reply(
                "📝 Please provide text to summarize.\n\nExample:\n.summarize Artificial Intelligence is changing the world..."
            );
        }

        await react("⏳");

        const { data } = await axios.get(
            "https://pro-apis.zone.id/api/ai/summarize",
            {
                params: {
                    key: "freekey",
                    q: text
                },
                headers: {
                    "x-api-key": "freekey",
                    "Accept": "application/json"
                },
                timeout: 60000
            }
        );

        if (!data?.success || !data?.data?.response) {
            throw new Error("Invalid API response.");
        }

        await reply(
            `╭━━〔 📝 AI SUMMARY 〕━━╮\n\n` +
            `${data.data.response}\n\n` +
            `╰━━〔 DRAXEN-MINI 〕━━╯`
        );

        await react("✅");

    } catch (error) {
        console.error(
            "SUMMARIZE ERROR:",
            error.response?.data || error.message
        );

        await react("❌");
        return reply(
            "❌ Failed to summarize the text. Please try again later."
        );
    }
});
