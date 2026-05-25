// Servidor LAN offline da Clínica.
// HTTP REST + WebSocket numa única porta. Dados em SQLite local (clinica.db).
// Roda numa máquina Windows/Linux da clínica e os terminais apontam para
// http://<ip-do-servidor>:3001 via VITE_LAN_SERVER_URL.

import http from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import express from "express";
import cors from "cors";
import { WebSocketServer } from "ws";
import Database from "better-sqlite3";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);
const DB_PATH = process.env.DB_PATH || path.join(__dirname, "clinica.db");

// ---------- Banco de dados ----------
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS tickets (
    id           TEXT PRIMARY KEY,
    code         TEXT NOT NULL,
    service      TEXT NOT NULL,
    priority     INTEGER NOT NULL DEFAULT 0,
    status       TEXT NOT NULL DEFAULT 'waiting',
    counter      TEXT,
    called_at    TEXT,
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
  CREATE INDEX IF NOT EXISTS idx_tickets_created ON tickets(created_at);

  CREATE TABLE IF NOT EXISTS panel_settings (
    id         INTEGER PRIMARY KEY CHECK (id = 1),
    media_mode TEXT NOT NULL DEFAULT 'ads',
    tv_url     TEXT,
    ads        TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  INSERT OR IGNORE INTO panel_settings (id, media_mode, ads)
  VALUES (1, 'ads', '[{"title":"Bem-vindo à Clínica","subtitle":"Aguarde sua senha ser chamada"}]');
`);

const SERVICE_PREFIX = { consulta: "En", retorno: "R", exames: "E", vacina: "A" };
const startOfTodayIso = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().replace("T", " ").slice(0, 19);
};
const uuid = () => crypto.randomUUID();
const mapTicket = (r) => r && { ...r, priority: !!r.priority };
const mapPanel = (r) => ({ ...r, ads: JSON.parse(r.ads || "[]") });

// ---------- Express ----------
const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_, res) => res.json({ ok: true, ts: Date.now() }));

// ----- Tickets -----
app.get("/api/tickets/waiting", (_, res) => {
  const rows = db
    .prepare(
      `SELECT * FROM tickets
       WHERE status = 'waiting' AND created_at >= ?
       ORDER BY priority DESC, created_at ASC`,
    )
    .all(startOfTodayIso());
  res.json(rows.map(mapTicket));
});

app.get("/api/tickets/recent", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 6, 50);
  const rows = db
    .prepare(
      `SELECT * FROM tickets
       WHERE status IN ('called','done') AND created_at >= ?
       ORDER BY called_at DESC LIMIT ?`,
    )
    .all(startOfTodayIso(), limit);
  res.json(rows.map(mapTicket));
});

app.post("/api/tickets", (req, res) => {
  const { service, priority = false } = req.body || {};
  if (!SERVICE_PREFIX[service]) return res.status(400).json({ error: "service inválido" });

  const { c } = db
    .prepare(
      `SELECT COUNT(*) AS c FROM tickets WHERE service = ? AND created_at >= ?`,
    )
    .get(service, startOfTodayIso());
  const next = (c || 0) + 1;
  const code = `${priority ? "P" : ""}${SERVICE_PREFIX[service]}${String(next).padStart(3, "0")}`;
  const id = uuid();

  db.prepare(
    `INSERT INTO tickets (id, code, service, priority) VALUES (?, ?, ?, ?)`,
  ).run(id, code, service, priority ? 1 : 0);

  const ticket = mapTicket(db.prepare("SELECT * FROM tickets WHERE id = ?").get(id));
  broadcast({ type: "tickets" });
  res.json(ticket);
});

app.post("/api/tickets/call-next", (req, res) => {
  const { counter, service } = req.body || {};
  if (!counter) return res.status(400).json({ error: "counter obrigatório" });

  const where = service ? "AND service = ?" : "";
  const args = service ? [startOfTodayIso(), service] : [startOfTodayIso()];
  const next = db
    .prepare(
      `SELECT * FROM tickets
       WHERE status = 'waiting' AND created_at >= ? ${where}
       ORDER BY priority DESC, created_at ASC LIMIT 1`,
    )
    .get(...args);

  if (!next) return res.json(null);

  const calledAt = new Date().toISOString();
  const result = db
    .prepare(
      `UPDATE tickets SET status='called', counter=?, called_at=?
       WHERE id = ? AND status = 'waiting'`,
    )
    .run(counter, calledAt, next.id);

  if (result.changes === 0) return res.json(null);
  const ticket = mapTicket(db.prepare("SELECT * FROM tickets WHERE id = ?").get(next.id));
  broadcast({ type: "tickets" });
  res.json(ticket);
});

app.post("/api/tickets/:id/recall", (req, res) => {
  db.prepare(`UPDATE tickets SET called_at = ? WHERE id = ?`).run(
    new Date().toISOString(),
    req.params.id,
  );
  broadcast({ type: "tickets" });
  res.json({ ok: true });
});

app.post("/api/tickets/:id/done", (req, res) => {
  db.prepare(`UPDATE tickets SET status='done' WHERE id = ?`).run(req.params.id);
  broadcast({ type: "tickets" });
  res.json({ ok: true });
});

// ----- Painel -----
app.get("/api/panel", (_, res) => {
  const row = db.prepare("SELECT * FROM panel_settings WHERE id = 1").get();
  res.json(mapPanel(row));
});

app.patch("/api/panel", (req, res) => {
  const { media_mode, tv_url, ads } = req.body || {};
  const fields = [];
  const args = [];
  if (media_mode !== undefined) { fields.push("media_mode = ?"); args.push(media_mode); }
  if (tv_url !== undefined)     { fields.push("tv_url = ?");     args.push(tv_url); }
  if (ads !== undefined)        { fields.push("ads = ?");        args.push(JSON.stringify(ads)); }
  fields.push("updated_at = ?"); args.push(new Date().toISOString());
  db.prepare(`UPDATE panel_settings SET ${fields.join(", ")} WHERE id = 1`).run(...args);
  const row = db.prepare("SELECT * FROM panel_settings WHERE id = 1").get();
  broadcast({ type: "panel" });
  res.json(mapPanel(row));
});

// ---------- WebSocket (sincronia realtime LAN) ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

function broadcast(message) {
  const data = JSON.stringify(message);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(data);
  }
}

wss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "hello", ts: Date.now() }));
});

// Heartbeat — limpa conexões mortas
setInterval(() => {
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(JSON.stringify({ type: "ping", ts: Date.now() }));
  }
}, 30_000);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`\n  Clínica LAN Server`);
  console.log(`  ──────────────────`);
  console.log(`  HTTP + WS:  http://0.0.0.0:${PORT}`);
  console.log(`  Banco:      ${DB_PATH}`);
  console.log(`  Terminais:  configure VITE_LAN_SERVER_URL=http://<ip-deste-pc>:${PORT}\n`);
});
