const express = require("express");
const cors = require("cors");
const axios = require("axios");
const multer = require("multer");
const FormData = require("form-data");
const fs = require("fs");
const path = require("path");

const app = express();

const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : __dirname;
const AI_ENGINE_URL = (process.env.AI_ENGINE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const ADMIN_PIN = process.env.ADMIN_PIN;
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_STATE_FILE = path.join(DATA_DIR, "db_state.json");
const MAX_DB_SIZE = 200 * 1024 * 1024;

app.use(cors());
app.use(express.json());

function requireAdmin(req, res, next) {
  if (!ADMIN_PIN || req.get("x-admin-pin") !== ADMIN_PIN) {
    return res.status(403).json({ error: "Admin authorization is required." });
  }
  next();
}

const cleanLegacyName = (name = "") => name.replace(/^\[[^\]]+\]\s*/, "");
function getDbState() {
  const empty = { totalSize: 0, files: [] };
  if (!fs.existsSync(DB_STATE_FILE)) return empty;
  try {
    const raw = JSON.parse(fs.readFileSync(DB_STATE_FILE, "utf8"));
    // Metadata lama dinormalisasi agar nama dokumen tidak lagi memiliki awalan label.
    return {
      totalSize: Number(raw.totalSize) || 0,
      files: Array.isArray(raw.files) ? raw.files.map((file) => ({ ...file, name: cleanLegacyName(file.name) })) : [],
    };
  } catch {
    return empty;
  }
}
const saveDbState = (state) => fs.writeFileSync(DB_STATE_FILE, JSON.stringify({ totalSize: state.totalSize, files: state.files }, null, 2));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_DB_SIZE } });

app.post("/api/admin/verify", (req, res) => {
  if (!ADMIN_PIN || req.body?.pin !== ADMIN_PIN) {
    return res.status(403).json({ error: "Invalid admin PIN." });
  }
  res.json({ ok: true });
});

app.get("/api/documents", requireAdmin, (req, res) => res.json(getDbState()));

app.post("/api/upload", requireAdmin, upload.single("pdf_file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Pilih satu file PDF terlebih dahulu." });
  if (path.extname(req.file.originalname).toLowerCase() !== ".pdf") return res.status(400).json({ error: "File harus berformat PDF." });

  const state = getDbState();
  if (state.totalSize + req.file.size > MAX_DB_SIZE) return res.status(400).json({ error: "Kapasitas penyimpanan penuh." });

  try {
    if (state.files.some(file => file.name === req.file.originalname)) {
      return res.status(409).json({ error: "A document with this name already exists." });
    }
    const formData = new FormData();
    formData.append("files", req.file.buffer, req.file.originalname);
    const response = await axios.post(`${AI_ENGINE_URL}/api/process-pdf`, formData, { headers: formData.getHeaders() });

    state.totalSize += req.file.size;
    state.files.push({ id: `${Date.now()}${Math.random().toString(36).slice(2, 7)}`, name: req.file.originalname, size: `${(req.file.size / 1024).toFixed(2)} KB` });
    saveDbState(state);
    res.json({ message: response.data.message });
  } catch (error) {
    console.error("[UPLOAD]", error.response?.data || error.message);
    res.status(500).json({ error: "Gagal upload ke AI Engine." });
  }
});

app.post("/api/chat", async (req, res) => {
  const { question, conversationId } = req.body || {};
  if (typeof question !== "string" || !question.trim()) return res.status(400).json({ error: "Tulis pertanyaan terlebih dahulu." });
  try {
    const response = await axios.post(`${AI_ENGINE_URL}/api/chat`, {
      question,
      conversation_id: String(conversationId || "web-default"),
    });
    res.json(response.data);
  } catch (error) {
    console.error("[CHAT]", error.response?.data || error.message);
    res.status(500).json({ error: "Gagal terhubung ke AI Engine." });
  }
});

app.delete("/api/document/:id", requireAdmin, async (req, res) => {
  const state = getDbState();
  const index = state.files.findIndex((file) => file.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "File tidak ditemukan." });

  const file = state.files[index];
  try {
    await axios.delete(`${AI_ENGINE_URL}/api/document/${encodeURIComponent(file.name)}`);
    const sizeInBytes = parseFloat(file.size) * 1024;
    state.totalSize = Math.max(0, state.totalSize - sizeInBytes);
    state.files.splice(index, 1);
    saveDbState(state);
    res.json({ message: "Terhapus" });
  } catch (error) {
    console.error("[DELETE]", error.response?.data || error.message);
    res.status(500).json({ error: "Gagal menghapus dokumen." });
  }
});

module.exports = app;
