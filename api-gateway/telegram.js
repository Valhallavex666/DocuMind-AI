const TelegramBot = require("node-telegram-bot-api");
const axios = require("axios");

const token = process.env.TELEGRAM_BOT_TOKEN;
const API_GATEWAY_URL = (process.env.API_GATEWAY_URL || "http://127.0.0.1:3001").replace(/\/$/, "");
if (!token) {
  throw new Error("TELEGRAM_BOT_TOKEN is required. Add it to the deployment .env file before starting the bot.");
}
const bot = new TelegramBot(token, { polling: true });

const formatTelegramPlainText = require("./format");

console.log("[OK] Bot Telegram DocuMind sedang berjalan...");

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(msg.chat.id, "Hello! I am your valve engineering assistant for BERMAD, AUMA, and KROHNE equipment. I can help with valves, pressure control, actuators, flow measurement, installation, commissioning, and troubleshooting.");
});

bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const question = msg.text;
  if (!question || question.startsWith("/")) return;

  await bot.sendChatAction(chatId, "typing");
  const waitingMessage = await bot.sendMessage(chatId, "Waiting...");

  try {
    const response = await axios.post(`${API_GATEWAY_URL}/api/chat`, {
      question,
      conversationId: String(chatId),
    });
    await bot.deleteMessage(chatId, waitingMessage.message_id);
    await bot.sendMessage(chatId, formatTelegramPlainText(response.data.answer));
  } catch (error) {
    await bot.deleteMessage(chatId, waitingMessage.message_id).catch(() => {});
    console.error("Telegram request failed", error.response?.status || "unknown status");
    await bot.sendMessage(chatId, "The AI service is temporarily unavailable. Please try again shortly.");
  }
});
