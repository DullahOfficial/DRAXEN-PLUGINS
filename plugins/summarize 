
const axios = require("axios");
const { cmd } = require("../command");

cmd({
    pattern: "password",
    alias: ["genpass", "pass"],
    desc: "Generate a secure random password",
    category: "tools",
    react: "🔐",
    filename: __filename
},
async (conn, mek, m, { from, args, q, reply, react }) => {
    try {
        let length = parseInt(q || args[0]) || 16;

        if (length < 8 || length > 64) {
            return reply(
                "❌ Password length must be between 8 and 64.\n\nExample: .password 16"
            );
        }

        await react("⏳");

        const { data } = await axios.get(
            "https://pro-apis.zone.id/api/tools/password",
            {
                params: {
                    key: "freekey",
                    length: length
                },
                headers: {
                    "x-api-key": "freekey",
                    "Accept": "application/json"
                },
                timeout: 30000
            }
        );

        if (!data?.success || !data?.data?.password) {
            throw new Error("Invalid API response.");
        }

        const password = data.data.password;
        const passLength = data.data.length;
        const entropy = data.data.entropy;

        await reply(
            `╭━━〔 🔐 PASSWORD GENERATOR 〕━━╮\n\n` +
            `🔑 *Password:*\n${password}\n\n` +
            `📏 *Length:* ${passLength}\n` +
            `🛡️ *Security:* ${entropy}\n\n` +
            `╰━━〔 DRAXEN-MINI 〕━━╯`
        );

        await react("✅");

    } catch (error) {
        console.error("PASSWORD ERROR:", error.response?.data || error.message);
        await react("❌");
        return reply("❌ Failed to generate password. Please try again later.");
    }
});
