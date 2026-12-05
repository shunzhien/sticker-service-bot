import "dotenv/config";
import crypto from "node:crypto";
import express from "express";

const app = express();
const port = Number(process.env.PORT || 3000);

const requiredForWhatsApp = [
  "WHATSAPP_ACCESS_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID",
  "GRAPH_API_VERSION"
];

function hasWhatsAppConfig() {
  return requiredForWhatsApp.every((key) => Boolean(process.env[key]));
}

function verifyMetaSignature(req, res, next) {
  const appSecret = process.env.META_APP_SECRET;

  // During initial local setup the secret may not yet be configured.
  // Production must always set META_APP_SECRET before accepting webhooks.
  if (!appSecret) {
    if (process.env.NODE_ENV === "production") {
      return res.status(500).send("Webhook signature verification is not configured");
    }
    return next();
  }

  const signature = req.get("x-hub-signature-256") || "";
  if (!signature.startsWith("sha256=") || !Buffer.isBuffer(req.body)) {
    return res.status(401).send("Invalid signature");
  }

  const expected = crypto
    .createHmac("sha256", appSecret)
    .update(req.body)
    .digest("hex");

  const receivedBuffer = Buffer.from(signature.slice(7), "hex");
  const expectedBuffer = Buffer.from(expected, "hex");

  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    return res.status(401).send("Invalid signature");
  }

  next();
}

async function sendWhatsAppText(to, body) {
  if (!hasWhatsAppConfig()) {
    console.warn("WhatsApp API not configured; skipping outbound message.");
    return;
  }

  const version = process.env.GRAPH_API_VERSION;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const url = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body }
    })
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`WhatsApp API error (${response.status}): ${details}`);
  }
  return response.json();
}

function extractIncomingMessages(payload) {
  const messages = [];
  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      if (change.field !== "messages") continue;
      for (const message of change.value?.messages || []) {
        messages.push({
          id: message.id,
          from: message.from,
          type: message.type,
          text: message.text?.body?.trim() || ""
        });
      }
    }
  }
  return messages;
}

function buildMenu() {
  return [
    "Halo! Selamat datang di layanan stiker WhatsApp.",
    "",
    "Balas dengan angka:",
    "1. Lihat katalog dan harga",
    "2. Cara memesan stiker",
    "3. Hubungi admin",
    "",
    "Ketik MENU kapan saja untuk melihat pilihan ini."
  ].join("\n");
}

async function handleIncomingMessage(message) {
  if (!message.from || !message.text) return;

  const command = message.text.trim().toLowerCase();
  let reply;

  if (["hi", "hai", "halo", "menu", "mulai", "start"].includes(command)) {
    reply = buildMenu();
  } else if (command === "1") {
    reply = "Katalog dan harga sedang disiapkan. Silakan hubungi admin untuk informasi sementara.";
  } else if (command === "2") {
    reply = "Cara memesan: pilih layanan, kirim bahan stiker, tunggu rincian pesanan dan instruksi pembayaran.";
  } else if (command === "3") {
    reply = "Permintaan bantuan kamu akan diteruskan ke admin. Fitur penerusan admin akan diaktifkan pada tahap berikutnya.";
  } else {
    // No unsolicited or broadcast replies: respond only to messages sent to this number.
    reply = "Maaf, saya belum memahami pesan tersebut. Ketik MENU untuk melihat pilihan.";
  }

  await sendWhatsAppText(message.from, reply);
}

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "sticker-service-bot",
    whatsappConfigured: hasWhatsAppConfig()
  });
});

app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (
    mode === "subscribe" &&
    process.env.META_VERIFY_TOKEN &&
    token === process.env.META_VERIFY_TOKEN
  ) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

app.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  verifyMetaSignature,
  async (req, res) => {
    let payload;
    try {
      payload = JSON.parse(req.body.toString("utf8"));
    } catch {
      return res.status(400).send("Invalid JSON");
    }

    // Acknowledge quickly; process messages after returning 200 to Meta.
    res.sendStatus(200);

    if (payload.object !== "whatsapp_business_account") return;

    for (const message of extractIncomingMessages(payload)) {
      try {
        await handleIncomingMessage(message);
      } catch (error) {
        console.error("Failed to process incoming WhatsApp message:", error.message);
      }
    }
  }
);

app.listen(port, () => {
  console.log(`Sticker Service Bot listening on port ${port}`);
});
