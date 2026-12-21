const fs = require("fs");
const path = require("path");
const { sendTelegramAlert } = require("./telegram-notify");
const { parseCSV } = require("./csv-helper");

const CSV_PATH = path.resolve(__dirname, "../leads.csv");

/**
 * Sends a clean morning executive brief to Telegram with exact IST and EST times.
 */
async function sendMorningBriefing() {
  if (!fs.existsSync(CSV_PATH)) return;

  const { rows } = parseCSV(fs.readFileSync(CSV_PATH, "utf8"));
  const pending = rows.filter(r => !r.status || r.status.toUpperCase() === "PENDING");
  const sent = rows.filter(r => r.status && r.status.toUpperCase() === "SENT");

  // Take the next 3 pending leads for today
  const todayBatch = pending.slice(0, 3);

  let msg = `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `🌅 *GOOD MORNING • TODAY'S OUTREACH*\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━\n\n`;
  msg += `⏰ *Daily Briefing Time:* 04:00 AM IST\n`;
  msg += `📅 *Date:* ${new Date().toLocaleDateString("en-US", { weekday: 'long', month: 'short', day: 'numeric' })}\n`;
  msg += `📊 *Pipeline Status:* ${pending.length} Pending | ${sent.length} Dispatched\n\n`;

  if (todayBatch.length === 0) {
    msg += `🎉 *All leads completed!* No emails scheduled for today.\n`;
    msg += `Please upload next week's CSV batch.\n`;
  } else {
    msg += `🎯 *Today's 3 Scheduled Dispatches:*\n\n`;
    todayBatch.forEach((r, idx) => {
      const slotNum = idx + 1;
      const istTime = r.scheduled_time_ist || "07:30 PM IST";
      const estTime = r.scheduled_time_est || "09:00 AM EST";

      msg += `┌ ⏰ *DISPATCH #${slotNum} • ${istTime}*\n`;
      msg += `│ 🇺🇸 US Window: _${estTime}_\n`;
      msg += `│ 🏢 Company: *${r.company_or_lead || "Company"}*\n`;
      msg += `│ 👤 Contact: ${r.founder_or_contact || "Team"}\n`;
      msg += `│ ✉️ To: \`${r.recipient_email}\`\n`;
      msg += `└ Subject: _${r.subject || "Quick resource"}\n\n`;
    });

    msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `⚙️ *How It Dispatches:*\n`;
    msg += `• Cloud verifies mail server (MX) before each send.\n`;
    msg += `• You will receive an interactive draft preview on Telegram with *[🚀 Send Now]* / *[❌ Cancel]* at each exact time shown above.\n`;
    msg += `• 10-minute auto-send triggers automatically if you don't take action.\n`;
  }
  msg += `━━━━━━━━━━━━━━━━━━━━━`;

  console.log("Sending morning briefing with accurate times to Telegram...");
  await sendTelegramAlert(msg);
  console.log("Morning briefing sent!");
}

module.exports = { sendMorningBriefing };

if (require.main === module) {
  sendMorningBriefing();
}
