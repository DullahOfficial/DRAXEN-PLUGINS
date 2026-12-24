
const axios = require("axios");
const { cmd } = require("../command");

cmd({
    pattern: "quote",
    alias: ["inspire", "wisdom"],
    desc: "Get an inspirational quote",
    category: "fun",
    react: "💬",
    filename: __filename
},
async (conn, mek, m, { from, reply }) => {
    try {
        const { data } = await axios.get(
            "https://pro-apis.zone.id/api/fun/quote",
            {
                params: { key: "freekey" },
                headers: {
                    "x-api-key": "freekey",
                    "Accept": "application/json"
                },
                timeout: 30000
            }
        );

        if (!data?.success || !data?.data?.quote) {
            throw new Error("No quote received from API.");
        }

        const quote = data.data.quote;
        const author = data.data.author || "Unknown";

        await reply(
            `╭━━〔 💬 DAILY QUOTE 〕━━╮\n\n` +
            `❝ ${quote} ❞\n\n` +
            `✍️ Author: ${author}\n\n` +
            `╰━━〔 DRAXEN-MINI 〕━━╯`
        );

    } catch (error) {
        console.error("QUOTE ERROR:", error.message);
        await reply("❌ Failed to fetch a quote. Please try again later.");
    }
});
