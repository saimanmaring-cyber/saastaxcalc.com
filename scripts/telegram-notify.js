const fs = require("fs");
const path = require("path");

function getTelegramEnv() {
  const envPath = path.resolve(__dirname, "../.env.local");
  let botToken = process.env.TELEGRAM_BOT_TOKEN;
  let chatId = process.env.TELEGRAM_CHAT_ID;

  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf8").split("\n");
    for (const line of lines) {
      const match = line.trim().match(/^([^=]+)=(.*)$/);
      if (match) {
        const k = match[1].trim();
        let v = match[2].trim().replace(/^["']|["']$/g, "");
        if (k === "TELEGRAM_BOT_TOKEN") botToken = v;
        if (k === "TELEGRAM_CHAT_ID") chatId = v;
      }
    }
  }

  return { botToken, chatId };
}

/**
 * Sends a message to Telegram.
 */
async function sendTelegramAlert(text) {
  const { botToken, chatId } = getTelegramEnv();
  if (!botToken || !chatId) return;

  try {
    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        parse_mode: "Markdown"
      })
    });
  } catch (err) {
    console.warn("Telegram notification error:", err.message);
  }
}

/**
 * Sends the draft preview with "Send Now" and "Cancel" buttons.
 * Waits up to timeoutMinutes (default 10). If "Send Now" is clicked -> sends immediately.
 * If "Cancel" is clicked -> cancels send.
 * If no response after timeout -> auto-approves and sends.
 *
 * @param {object} leadInfo
 * @param {string} subject
 * @param {string} body
 * @param {number} timeoutMinutes
 * @returns {Promise<boolean>} returns true if approved/auto-sent, false if cancelled
 */
async function requestTelegramApproval({ leadId, recipientEmail, company, subject, body, timeoutMinutes = 10 }) {
  const { botToken, chatId } = getTelegramEnv();
  if (!botToken || !chatId) {
    console.log("Telegram not configured. Proceeding automatically.");
    return true;
  }

  const promptMsg = `📬 *Outreach Draft Preview (Lead #${leadId})*

*To:* \`${recipientEmail}\`
*Company:* ${company}
*Subject:* ${subject}

---
*Draft Body:*
\`\`\`
${body}
\`\`\`
---

⏳ *Decision Required:*
• Press *[🚀 Send Now]* to dispatch immediately.
• Press *[❌ Cancel]* to skip this lead.
• *Auto-send:* If no action in ${timeoutMinutes} minutes, this will automatically send.`;

  let messageId = null;
  try {
    const sendRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: promptMsg,
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [
              { text: "🚀 Send Now", callback_data: `send_${leadId}` },
              { text: "❌ Cancel", callback_data: `cancel_${leadId}` }
            ]
          ]
        }
      })
    });
    const sendData = await sendRes.json();
    if (sendData.ok) {
      messageId = sendData.result.message_id;
    }
  } catch (err) {
    console.warn("Failed to send interactive Telegram preview:", err.message);
    return true;
  }

  // Clear existing backlog of updates so we only listen for fresh clicks
  let lastUpdateId = 0;
  try {
    const clearRes = await fetch(`https://api.telegram.org/bot${botToken}/getUpdates?offset=-1`);
    const clearData = await clearRes.json();
    if (clearData.ok && clearData.result.length > 0) {
      lastUpdateId = clearData.result[clearData.result.length - 1].update_id + 1;
    }
  } catch (e) {}

  console.log(`\n⏳ Sent draft to Telegram. Waiting up to ${timeoutMinutes} minutes for your response...`);
  console.log(`(Press 'Send Now' or 'Cancel' in Telegram, or wait for auto-send)`);

  const startTime = Date.now();
  const timeoutMs = timeoutMinutes * 60 * 1000;
  const pollIntervalMs = 2500; // Poll every 2.5 seconds

  while (Date.now() - startTime < timeoutMs) {
    await new Promise(r => setTimeout(r, pollIntervalMs));

    try {
      const pollRes = await fetch(`https://api.telegram.org/bot${botToken}/getUpdates?offset=${lastUpdateId}`);
      const pollData = await pollRes.json();

      if (pollData.ok && pollData.result && pollData.result.length > 0) {
        for (const update of pollData.result) {
          lastUpdateId = update.update_id + 1;

          // Check for button callback queries
          if (update.callback_query) {
            const data = update.callback_query.data;
            const clickChatId = String(update.callback_query.from.id);

            // Security: Only accept click from your specific Chat ID
            if (clickChatId !== String(chatId)) continue;

            // Acknowledge click in Telegram UI
            await fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                callback_query_id: update.callback_query.id,
                text: data.startsWith("send_") ? "Approved! Sending now..." : "Cancelled."
              })
            });

            if (data === `send_${leadId}`) {
              console.log("👍 Received 'Send Now' confirmation from Telegram!");
              await sendTelegramAlert(`✅ *Confirmed by user!* Dispatching email to \`${recipientEmail}\` now...`);
              return true;
            }

            if (data === `cancel_${leadId}`) {
              console.log("🛑 Received 'Cancel' from Telegram!");
              await sendTelegramAlert(`❌ *Cancelled by user.* Skipping lead #${leadId}.`);
              return false;
            }
          }
        }
      }
    } catch (err) {
      // Ignore network hiccups during poll
    }
  }

  // If timer expired without a click:
  console.log(`⏰ ${timeoutMinutes} minutes elapsed without manual action. Auto-sending now!`);
  await sendTelegramAlert(`⏰ *10 minutes elapsed.* Auto-sending email to \`${recipientEmail}\` now...`);
  return true;
}

module.exports = {
  sendTelegramAlert,
  requestTelegramApproval
};
