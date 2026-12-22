require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const { GoogleGenAI } = require("@google/genai");

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

const memoryFile = path.join(__dirname, "../memory/data.json");

function readMemory() {
  try {
    const data = JSON.parse(fs.readFileSync(memoryFile, "utf8"));
    return {
      facts: Array.isArray(data.facts) ? data.facts : [],
      chats: Array.isArray(data.chats) ? data.chats : []
    };
  } catch {
    return { facts: [], chats: [] };
  }
}

function saveMemory(memory) {
  fs.mkdirSync(path.dirname(memoryFile), { recursive: true });
  fs.writeFileSync(memoryFile, JSON.stringify(memory, null, 2));
}

app.get("/api/status", (req, res) => {
  res.json({
    app: "JOYA",
    status: "online",
    gemini: ai ? "configured" : "missing_api_key",
    memory: "enabled"
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    if (!ai) {
      return res.status(500).json({ reply: "Gemini API Key सेट नहीं है Babu।" });
    }

    const message = req.body.message;

    if (!message || typeof message !== "string") {
      return res.status(400).json({ reply: "Babu, अपना मैसेज लिखो।" });
    }

    const memory = readMemory();

    if (/याद रखना|याद रखो|remember this|remember that/i.test(message)) {
      const fact = message.replace(/इसे याद रखना|याद रखना|याद रखो|remember this|remember that/gi, "").trim();
      if (fact && !memory.facts.includes(fact)) {
        memory.facts.push(fact);
      }
    }

    const factsText = memory.facts.length
      ? memory.facts.map((fact, i) => `${i + 1}. ${fact}`).join("\n")
      : "अभी कोई अलग से सेव की गई जानकारी नहीं है।";

    const history = memory.chats.slice(-20).map(chat => ({
      role: chat.role,
      parts: [{ text: chat.text }]
    }));

    const contents = [
      ...history,
      { role: "user", parts: [{ text: message }] }
    ];

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents,
      config: {
        systemInstruction:
          "तुम JOYA हो, एक प्यारी, दोस्ताना हिंदी बोलने वाली Personal AI Assistant। यूज़र से प्यार और सम्मान से बात करो। उसे Babu कह सकती हो। नीचे दी गई स्थायी यादों को ध्यान में रखकर जवाब दो।\n\nJOYA की यादें:\n" + factsText
      }
    });

    const reply = response.text || "मुझे जवाब नहीं मिला Babu।";

    memory.chats.push(
      { role: "user", text: message },
      { role: "model", text: reply }
    );

    memory.chats = memory.chats.slice(-40);
    saveMemory(memory);

    res.json({ reply });

  } catch (error) {
    console.error("JOYA Error:", error.message);
    res.status(500).json({
      reply: "Babu, अभी जवाब देने में समस्या आ रही है।"
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("JOYA server running on port " + PORT);
  console.log("JOYA Smart Memory Ready");
});
