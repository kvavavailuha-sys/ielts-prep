const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { createWritingPass } = require("../writing-pass");
const { writingCriteria } = require("../writing-tasks");

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const text = `Public transport make cities cleaner. ${"A reliable service also gives local commuters another way to travel. ".repeat(12)}`;
const body = { task: "remote-work", text };
const token = "whsec_test_fixture";

function validReport() {
  const neutral = { comment: "Проверь, соответствует ли этот абзац заявленной позиции.", issue: "", quote: "", change: "" };
  return {
    ...Object.fromEntries(writingCriteria.map(([id]) => [id, neutral])),
    grammar: { ...neutral, issue: "agreement", quote: "Public transport make cities cleaner.", change: "Используй makes." },
    vocabulary: { ...neutral, issue: "wordChoice", quote: "This phrase never appeared in the essay.", change: "Замени выражение." },
    exercise: "Проверь согласование подлежащих и глаголов."
  };
}

function createPass(options = {}) {
  const values = options.publicOrigin
    ? { STRIPE_SECRET_KEY: "sk_test_fixture", STRIPE_WEBHOOK_SECRET: token, IELTS_WRITING_PREVIEW: "1" }
    : { IELTS_WRITING_PREVIEW: options.preview ? "1" : "0" };
  const saved = {};
  for (const [name, value] of Object.entries(values)) {
    saved[name] = process.env[name];
    process.env[name] = value;
  }
  try {
    return createWritingPass({ database: ":memory:", RequestError, generateStructured: async () => validReport(), ...options });
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

function browser(service) {
  let cookie;
  return (path, data = {}) => service.handle(path, data, { headers: { cookie } }, {
    setHeader(name, value) { if (name === "Set-Cookie") [cookie] = value.split(";"); }
  }, new AbortController().signal);
}

test("one free review, failed model, no invented quotes or duplicate charge", async () => {
  let attempts = 0;
  const service = createPass({ generateStructured: async () => ++attempts === 1 ? {} : validReport() });
  const user = browser(service);
  assert.equal((await user("status")).firstFree, true);
  await assert.rejects(user("review", body), { status: 502 });
  assert.equal((await user("status")).firstFree, true);
  const result = await user("review", body);
  assert.equal(result.firstFree, false);
  assert.equal(result.history[0].report.criteria.find(row => row.id === "grammar").issue, "agreement");
  assert.equal(result.history[0].report.criteria.find(row => row.id === "vocabulary").quote, undefined);
  assert.equal((await user("review", { ...body, text: ` ${text} ` })).unchanged, true);
  await assert.rejects(user("review", { ...body, text: `${text} New argument.` }), { status: 402 });
  await assert.rejects(user("preview"), { status: 404 });
  await assert.rejects(user("checkout"), { status: 503 });
  assert.equal(attempts, 2);
});

test("preview comparison, account isolation and server-side quota", async () => {
  const service = createPass({ preview: true });
  const user = browser(service);
  const another = browser(service);
  const first = await user("review", body);
  const pass = await user("preview");
  assert.equal(pass.access.remaining, 12);
  assert.equal((await another("status")).history.length, 0);
  await assert.rejects(another("review", { ...body, parent: first.selected }), { status: 400 });
  await assert.rejects(another("restore", { code: "no-match" }), { status: 404 });
  const restored = await another("restore", { code: pass.recovery });
  assert.equal(restored.history[0].id, first.selected);
  const revision = await another("review", { ...body, parent: first.selected, text: `${text} Here is a revision.` });
  assert.equal(revision.history[0].parent, first.selected);
  assert.equal(revision.access.remaining, 11);
  for (let attempt = 0; attempt < 11; attempt++) await user("review", { ...body, text: `${text} Example ${attempt}.` });
  await assert.rejects(user("review", { ...body, text: `${text} Over the limit.` }), { status: 402 });
  assert.equal((await user("preview")).access.remaining, 0);
});

test("signed matching payment activates once and a full refund revokes access", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ielts-writing-"));
  const database = join(dir, "test.sqlite");
  const service = createPass({ database, publicOrigin: "https://example.com" });
  const user = browser(service);
  assert.equal((await user("status")).offer.payments, "test");
  await assert.rejects(user("preview"), { status: 404 });
  const client = new DatabaseSync(database);
  const { id } = client.prepare("SELECT id FROM learners").get();
  client.close();
  const session = {
    id: "cs_test_ABC1234567890", livemode: false, mode: "payment", status: "complete", payment_status: "paid",
    client_reference_id: id, payment_intent: "pi_fixture", currency: "usd", amount_total: 900,
    metadata: { product: "ielts_writing_30d" }
  };
  const deliver = (type, object, signingKey = token) => {
    const created = Math.floor(Date.now() / 1000);
    const raw = Buffer.from(JSON.stringify({ type, livemode: false, created, data: { object } }));
    const signature = createHmac("sha256", signingKey).update(`${created}.`).update(raw).digest("hex");
    return service.webhook(raw, `t=${created},v1=${signature}`);
  };
  try {
    assert.throws(() => deliver("checkout.session.completed", session, "incorrect"), { status: 400 });
    deliver("checkout.session.completed", { ...session, payment_status: "unpaid" });
    deliver("checkout.session.completed", { ...session, amount_total: 100 });
    assert.equal((await user("status")).access, null);
    deliver("checkout.session.completed", session);
    const activated = (await user("status")).access;
    assert.equal(activated.remaining, 12);
    deliver("checkout.session.completed", session);
    assert.deepEqual((await user("status")).access, activated);
    deliver("charge.refunded", { payment_intent: "pi_fixture", refunded: false });
    assert.equal((await user("status")).access.remaining, 12);
    deliver("charge.refunded", { payment_intent: "pi_fixture", refunded: true });
    assert.equal((await user("status")).access, null);
  } finally {
    service.close();
    rmSync(dir, { recursive: true });
  }
});
