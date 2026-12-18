const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const format = require("../format");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "documind-"));
const pin = randomUUID();
let gateway, engine, base;

async function start(server) {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return "http://127.0.0.1:" + server.address().port;
}

before(async () => {
  engine = http.createServer(async (req, res) => {
    let data = "";
    for await (const chunk of req) data += chunk;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ route: req.url, ...JSON.parse(data) }));
  });
  process.env.NO_PROXY = "127.0.0.1";
  process.env.AI_ENGINE_URL = await start(engine);
  process.env.ADMIN_PIN = pin;
  process.env.DATA_DIR = directory;
  gateway = http.createServer(require("../index"));
  base = await start(gateway);
});

after(() => {
  gateway?.close();
  engine?.close();
  fs.rmSync(directory, { recursive: true, force: true });
});

test("document metadata requires admin access", async () => {
  assert.equal((await fetch(base + "/api/documents")).status, 403);
});

test("new admin workspace is empty", async () => {
  const res = await fetch(base + "/api/documents", { headers: { "x-admin-pin": pin } });
  assert.deepEqual(await res.json(), { files: [], totalSize: 0 });
});

function chat(question) {
  return fetch(base + "/api/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, conversationId: "demo" }),
  });
}

test("rejects invalid questions", async () => {
  for (const value of ["  ", null, 15]) assert.equal((await chat(value)).status, 400);
});

test("forwards the conversation ID to the engine", async () => {
  assert.deepEqual(await (await chat("Which model?")).json(), {
    route: "/api/chat", question: "Which model?", conversation_id: "demo",
  });
});

test("preserves exponents and units in Telegram messages", () => {
  assert.equal(format("**Area** $\\frac{1}{2}$ m^2"), "Area 1/2 m^2");
  assert.equal(format("Q_max = 2 m\u00b3/h"), "Q_max = 2 m\u00b3/h");
});
