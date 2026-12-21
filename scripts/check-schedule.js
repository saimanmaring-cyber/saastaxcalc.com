const fs = require("fs");
const path = require("path");
const { sendTelegramAlert } = require("./telegram-notify");

const CSV_PATH = path.resolve(__dirname, "../leads.csv");

const { parseCSV } = require("./csv-helper");

/**
 * Sends a structured, clean executive card to Telegram.
 */
async function sendScheduleToTelegram() {
  if (!fs.existsSync(CSV_PATH)) {
    console.error("leads.csv not found");
    return;
  }

  const { rows } = parseCSV(fs.readFileSync(CSV_PATH, "utf8"));
  const pending = rows.filter(r => !r.status || r.status.toUpperCase() === "PENDING");
  const sent = rows.filter(r => r.status && r.status.toUpperCase() === "SENT");

  // Group by Day
  const byDay = {};
  rows.forEach(r => {
    const day = r.day || "Upcoming";
    if (!byDay[day]) byDay[day] = [];
    byDay[day].push(r);
  });

  let msg = `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `📊 *SAASTAXCALC • OUTREACH ENGINE*\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

  msg += `📈 *Campaign Overview*\n`;
  msg += `• Total Pipeline: *${rows.length} Leads*\n`;
  msg += `• Pending: *${pending.length} Leads*\n`;
  msg += `• Dispatched: *${sent.length} Sent*\n`;
  msg += `• Pacing: *3 Emails / Day* (Zero-Spam Protected)\n\n`;

  msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `🗓️ *WEEKLY DISPATCH SCHEDULE*\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

  for (const [day, list] of Object.entries(byDay)) {
    msg += `📍 *${day.toUpperCase()}*\n`;

    list.forEach((r, idx) => {
      const statusTag = r.status === "SENT" ? "🟢 SENT" : r.status === "BOUNCE_RISK" ? "🔴 BOUNCE RISK" : r.status === "CANCELLED" ? "⚪ CANCELLED" : "🟡 PENDING";
      msg += `┌ ⏰ *${r.scheduled_time_ist || "TBD"}* _(${r.scheduled_time_est || "EST"})_\n`;
      msg += `│ 🏢 *${r.company_or_lead || "Company"}*\n`;
      msg += `│ 👤 Contact: ${r.founder_or_contact || "Team"}\n`;
      msg += `│ ✉️ \`${r.recipient_email}\`\n`;
      msg += `└ Status: ${statusTag}\n\n`;
    });
  }

  msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `🛡️ *Automated Safeguards*\n`;
  msg += `1. *Pre-Send DNS Check:* Auto-verifies MX mail servers.\n`;
  msg += `2. *10-Min Decision Window:* You get an interactive *[🚀 Send Now]* / *[❌ Cancel]* button prompt before every single dispatch.\n`;
  msg += `3. *Autopilot Send:* Auto-sends if no action taken within 10 minutes.\n`;
  msg += `4. *Cycle Reset Alert:* When all leads finish, you'll be pinged to upload next week's CSV.\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━`;

  console.log("Broadcasting newly structured schedule card to Telegram...");
  await sendTelegramAlert(msg);
  console.log("Done!");
}

/**
 * Checks remaining pending leads. If 0 remain, sends Telegram alert asking for next week's CSV.
 */
async function checkQueueHealthAndNotify() {
  if (!fs.existsSync(CSV_PATH)) return;

  const { rows } = parseCSV(fs.readFileSync(CSV_PATH, "utf8"));
  const pending = rows.filter(r => !r.status || r.status.toUpperCase() === "PENDING");

  if (pending.length === 0) {
    const alertMsg = `━━━━━━━━━━━━━━━━━━━━━\n` +
      `🎉 *WEEKLY BATCH COMPLETED!*\n` +
      `━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `All leads in your current queue have been successfully processed.\n\n` +
      `📥 *Next Action:* Drop your next week's batch into \`leads.csv\` to continue the automated 3-send/day cadence!\n` +
      `━━━━━━━━━━━━━━━━━━━━━`;
    await sendTelegramAlert(alertMsg);
  }
}

module.exports = {
  sendScheduleToTelegram,
  checkQueueHealthAndNotify
};

if (require.main === module) {
  sendScheduleToTelegram();
}
