const fs = require("fs");
const path = require("path");
const { sendTelegramAlert } = require("./telegram-notify");

const LOG_PATH = path.resolve(__dirname, "../outreach-sent.log");

async function broadcastSentList() {
  if (!fs.existsSync(LOG_PATH)) {
    console.log("No outreach-sent.log found.");
    return;
  }

  const content = fs.readFileSync(LOG_PATH, "utf8").trim();
  const lines = content.split("\n").filter(Boolean);

  let msg = `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `📬 *SAASTAXCALC • SENT MESSAGES LIST*\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━\n\n`;
  msg += `Total Delivered: *${lines.length} Emails*\n\n`;

  lines.forEach((line, idx) => {
    const parts = line.split(" | ").map(s => s.trim());
    const timestamp = parts[0] ? new Date(parts[0]).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "N/A";
    const email = parts[1] || "N/A";
    const company = parts[2] || "N/A";
    const resendId = parts[3] || "N/A";

    msg += `*${idx + 1}.* 🏢 *${company}*\n`;
    msg += `   ✉️ \`${email}\`\n`;
    msg += `   🕒 Sent: ${timestamp}\n`;
    msg += `   🆔 Resend ID: \`${resendId}\`\n\n`;
  });

  msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `🔗 View live web tracking on [Resend Dashboard](https://resend.com/emails)`;

  console.log("Sending sent list to Telegram...");
  await sendTelegramAlert(msg);
  console.log("Sent list delivered to Telegram!");
}

module.exports = { broadcastSentList };

if (require.main === module) {
  broadcastSentList();
}
