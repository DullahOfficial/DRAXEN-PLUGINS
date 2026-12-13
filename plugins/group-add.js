const { cmd } = require("../command");

cmd({
  pattern: "add",
  desc: "Add user to group (.add <number>)",
  category: "group",
  filename: __filename,
  react: "➕"
}, async (conn, mek, m, {
  from,
  args,
  q,
  isGroup,
  isBotAdmins,
  isCreator,
  reply
}) => {
  try {
    if (!isGroup) return await reply("⚠️ Group only.");
    if (!isBotAdmins) return await reply("❌ I need admin.");
    if (!isCreator) return await reply("🔐 Owner only.");

    // User extraction.
    // NOTE: main handler context has no mentionedJid, and its `quoted`
    // is [] (truthy) when nothing is quoted — so read mention/quote
    // from `m` (lib/msg.js sms object) and check the number arg first.
    let userJid = null;

    // 1) Number from args: .add 923001234567 / .add +92 300 1234567
    const argText = (Array.isArray(args) && args.length ? args.join(" ") : (q || "")).trim();
    if (argText) {
      let num = argText.replace(/[^0-9]/g, "");
      if (num.startsWith("00")) num = num.slice(2);
      // Local PK format 03xxxxxxxxx -> 923xxxxxxxxx
      if (num.startsWith("0") && num.length === 11) num = "92" + num.slice(1);
      if (num.length >= 7 && num.length <= 15) userJid = num + "@s.whatsapp.net";
    }

    // 2) Mentioned user
    if (!userJid && m && Array.isArray(m.mentionedJid) && m.mentionedJid.length > 0) {
      userJid = m.mentionedJid[0];
    }

    // 3) Quoted message sender
    if (!userJid && m && m.quoted && m.quoted.sender) {
      userJid = m.quoted.sender;
    }

    if (!userJid) {
      return await reply("❓ Number likho, maslan: .add 923001234567\nYa user ko mention / quote karo.");
    }

    // Already in group?
    try {
      const meta = await conn.groupMetadata(from);
      const already = (meta.participants || []).some(p =>
        p.id === userJid || p.phoneNumber === userJid || p.lid === userJid
      );
      if (already) return await reply("ℹ️ Ye user pehle se group me hai.");
    } catch (e) { /* metadata fail ho to add try karte hain */ }

    // Number WhatsApp pe hai?
    if (userJid.endsWith("@s.whatsapp.net") && typeof conn.onWhatsApp === "function") {
      try {
        const check = await conn.onWhatsApp(userJid);
        if (!check || !check[0] || !check[0].exists) {
          return await reply("❌ Ye number WhatsApp pe nahi hai.");
        }
        if (check[0].jid) userJid = check[0].jid;
      } catch (e) { /* check fail ho to add try karte hain */ }
    }

    const res = await conn.groupParticipantsUpdate(from, [userJid], "add");
    const status = res && res[0] ? String(res[0].status) : "";

    if (status === "200" || status === "") {
      await conn.sendMessage(from, {
        text: `✅ Added @${userJid.split("@")[0]}`,
        mentions: [userJid]
      }, { quoted: mek });
    } else if (status === "403") {
      await reply("❌ User ki privacy settings ki wajah se add nahi ho saka. Usay group invite link bhej do.");
    } else if (status === "409") {
      await reply("ℹ️ Ye user pehle se group me hai.");
    } else if (status === "408") {
      await reply("❌ User ko pehle invite bhejna parega (recently left / privacy). Invite link bhej do.");
    } else {
      await reply(`❌ Add nahi ho saka (status ${status}).`);
    }
  } catch (err) {
    console.error(err);
    await reply("❌ Failed to add user. Bot admin hai ya nahi, check karo.");
  }
});
