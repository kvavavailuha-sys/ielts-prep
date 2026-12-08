const { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } = require("node:crypto");
const { mkdirSync } = require("node:fs");
const { dirname } = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { prepareReview, assessWriting } = require("./writing-review");

const PRICE = 900;
const LIMIT = 12;
const DAYS = 30;
const DAY = 86_400_000;
const COOKIE = "ielts_writing";
const PRODUCT = "ielts_writing_30d";
const sessionPattern = /^cs_(?:live|test)_[a-zA-Z0-9]{8,240}$/;
const hash = value => createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(32).toString("base64url");

function createWritingPass({ database, publicOrigin, RequestError, generateStructured }) {
  if (database !== ":memory:") mkdirSync(dirname(database), { recursive: true });
  const db = new DatabaseSync(database);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS learners (
      id TEXT PRIMARY KEY, recovery TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, learner TEXT NOT NULL REFERENCES learners(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS passes (
      id TEXT PRIMARY KEY, learner TEXT NOT NULL REFERENCES learners(id), payment TEXT UNIQUE,
      starts INTEGER NOT NULL, expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS pass_by_learner ON passes(learner, expires);
    CREATE TABLE IF NOT EXISTS refunds (payment TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY, learner TEXT NOT NULL REFERENCES learners(id), pass TEXT REFERENCES passes(id),
      task TEXT NOT NULL, digest TEXT NOT NULL, parent INTEGER REFERENCES reviews(id), words INTEGER NOT NULL,
      created INTEGER NOT NULL, report TEXT NOT NULL, UNIQUE(learner, task, digest)
    );
    CREATE INDEX IF NOT EXISTS review_by_learner ON reviews(learner, created);
  `);

  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const live = /^(sk|rk)_live_/.test(stripeKey || "");
  const checkoutEnabled = Boolean(publicOrigin && webhookSecret?.startsWith("whsec_") && /^(sk|rk)_(live|test)_/.test(stripeKey || ""));
  const preview = !publicOrigin && process.env.IELTS_WRITING_PREVIEW === "1";
  const payments = checkoutEnabled ? (live ? "live" : "test") : (preview ? "preview" : "off");
  const passPrefix = preview ? "preview-" : live ? "cs_live_" : checkoutEnabled ? "cs_test_" : "cs_live_";
  const checkouts = new Map();
  const working = new Set();

  const findSession = db.prepare("SELECT learner FROM sessions WHERE token = ? AND expires > ?");
  const findLearner = db.prepare("SELECT id, recovery FROM learners WHERE id = ?");
  const findRecovery = db.prepare("SELECT id FROM learners WHERE recovery = ?");
  const findReviews = db.prepare("SELECT id, task, parent, words, created, report FROM reviews WHERE learner = ? ORDER BY id DESC LIMIT 60");
  const findReview = db.prepare("SELECT id FROM reviews WHERE learner = ? AND task = ? AND id = ?");
  const findDuplicate = db.prepare("SELECT id FROM reviews WHERE learner = ? AND task = ? AND digest = ?");
  const hasFreeReview = db.prepare("SELECT 1 FROM reviews WHERE learner = ? AND pass IS NULL LIMIT 1");
  const eligiblePass = db.prepare(`
    SELECT p.id, p.expires, (SELECT COUNT(*) FROM reviews WHERE pass = p.id) AS used
    FROM passes p WHERE p.learner = ? AND p.expires > ? AND substr(p.id, 1, ?) = ?
    AND NOT EXISTS (SELECT 1 FROM refunds WHERE payment = p.payment)
    ORDER BY p.expires DESC LIMIT 1
  `);
  const addReview = db.prepare("INSERT INTO reviews(learner, pass, task, digest, parent, words, created, report) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  const addPass = db.prepare("INSERT OR IGNORE INTO passes(id, learner, payment, starts, expires) VALUES (?, ?, ?, ?, ?)");

  function setSession(response, learner) {
    const key = secret();
    db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(hash(key), learner, Date.now() + 365 * DAY);
    response.setHeader("Set-Cookie", `${COOKIE}=${key}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${publicOrigin ? "; Secure" : ""}`);
  }

  function getLearner(request, response) {
    const key = request.headers.cookie?.match(/(?:^|;\s*)ielts_writing=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
    const session = key && findSession.get(hash(key), Date.now());
    if (session) return session.learner;
    const learner = randomUUID();
    db.prepare("INSERT INTO learners VALUES (?, ?)").run(learner, secret());
    setSession(response, learner);
    return learner;
  }

  function status(learner) {
    const pass = activePass(learner);
    const hasPass = pass || db.prepare("SELECT 1 FROM passes WHERE learner = ? LIMIT 1").get(learner);
    return {
      offer: { price: PRICE, currency: "USD", limit: LIMIT, days: DAYS, payments },
      firstFree: !hasFreeReview.get(learner),
      access: pass ? { remaining: Math.max(0, LIMIT - pass.used), expires: pass.expires } : null,
      recovery: hasPass ? findLearner.get(learner).recovery : null,
      history: findReviews.all(learner).map(({ report, ...row }) => ({ ...row, report: JSON.parse(report) }))
    };
  }

  function activePass(learner) {
    return eligiblePass.get(learner, Date.now(), passPrefix.length, passPrefix);
  }

  async function review(learner, body, signal) {
    const draft = prepareReview(body, RequestError);
    const parent = body.parent ?? null;
    if (parent !== null && (!Number.isSafeInteger(parent) || !findReview.get(learner, draft.task[0], parent))) {
      throw new RequestError(400, "Выбери предыдущую попытку по этому заданию.");
    }
    const digest = hash(draft.text.replace(/\s+/g, " "));
    const duplicate = findDuplicate.get(learner, draft.task[0], digest);
    if (duplicate) return { ...status(learner), selected: duplicate.id, unchanged: true };
    const pass = activePass(learner);
    const free = !hasFreeReview.get(learner) && parent === null;
    if (!free && (!pass || pass.used >= LIMIT)) throw new RequestError(402, "Чтобы продолжить подробные проверки, открой доступ Writing Plus.");
    if (working.has(learner) || working.size >= 2) throw new RequestError(429, "Проверки заняты. Подожди немного и попробуй ещё раз.");
    working.add(learner);
    try {
      const report = await assessWriting(draft, generateStructured, signal, RequestError);
      signal.throwIfAborted();
      const saved = addReview.run(learner, free ? null : pass.id, draft.task[0], digest, parent, draft.words, Date.now(), JSON.stringify(report));
      return { ...status(learner), selected: Number(saved.lastInsertRowid) };
    } finally {
      working.delete(learner);
    }
  }

  async function stripe(path, values) {
    let response;
    try {
      response = await fetch(`https://api.stripe.com/v1/checkout/sessions${path}`, {
        method: values ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(12_000),
        headers: { Authorization: `Bearer ${stripeKey}` }, body: values && new URLSearchParams(values)
      });
    } catch {
      throw new RequestError(503, "Платёжный сервис временно недоступен. Попробуй позже.");
    }
    if (!response.ok) throw new RequestError(502, "Платёжный сервис не подтвердил запрос. Попробуй позже.");
    return response.json();
  }

  async function checkout(learner) {
    if (!checkoutEnabled) throw new RequestError(503, "Онлайн-оплата пока недоступна.");
    const pass = activePass(learner);
    if (pass && pass.used < LIMIT) throw new RequestError(409, "У тебя уже есть действующий доступ.");
    const current = checkouts.get(learner);
    if (current && current.expires > Date.now()) return current.result;
    for (const [id, order] of checkouts) {
      if (order.expires <= Date.now()) checkouts.delete(id);
    }
    const order = { expires: Date.now() + 20_000 };
    order.result = stripe("", {
      mode: "payment", client_reference_id: learner, "metadata[product]": PRODUCT,
      "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(PRICE),
      "line_items[0][price_data][product_data][name]": "IELTS Prep Writing Plus — 30 days",
      "line_items[0][quantity]": "1", "payment_method_types[0]": "card",
      success_url: `${publicOrigin}/?writing_checkout={CHECKOUT_SESSION_ID}#writing`,
      cancel_url: `${publicOrigin}/?writing_checkout=cancelled#writing`
    }).then(session => {
      let url;
      try { url = new URL(session.url); } catch {}
      if (url?.origin !== "https://checkout.stripe.com") throw new RequestError(502, "Не удалось открыть страницу оплаты.");
      order.expires = Math.min(session.expires_at * 1000, Date.now() + 10 * 60_000);
      return { url: url.href };
    }).catch(error => {
      if (checkouts.get(learner) === order) checkouts.delete(learner);
      throw error;
    });
    checkouts.set(learner, order);
    return order.result;
  }

  function activate(session, when) {
    if (!sessionPattern.test(session?.id) || session.livemode !== live || session.mode !== "payment" || session.status !== "complete" ||
        session.payment_status !== "paid" || session.metadata?.product !== PRODUCT || session.amount_total !== PRICE ||
        session.currency !== "usd" || typeof session.payment_intent !== "string" || typeof session.client_reference_id !== "string" ||
        !findLearner.get(session.client_reference_id)) return false;
    addPass.run(session.id, session.client_reference_id, session.payment_intent, when, when + DAYS * DAY);
    return true;
  }

  async function paymentStatus(learner, id) {
    if (!checkoutEnabled || typeof id !== "string" || !sessionPattern.test(id)) throw new RequestError(400, "Не удалось проверить оплату.");
    const session = await stripe(`/${id}`);
    if (session.client_reference_id !== learner) throw new RequestError(403, "Открой оплату в том браузере, где началась покупка.");
    const confirmed = activate(session, Date.now());
    if (confirmed) checkouts.delete(learner);
    return { ...status(learner), confirmed };
  }

  function webhook(raw, header) {
    if (!checkoutEnabled) throw new RequestError(404, "Приём уведомлений выключен.");
    const pieces = (header || "").split(",").map(part => part.trim());
    const stamp = pieces.find(part => /^t=\d+$/.test(part))?.slice(2);
    if (!stamp || Math.abs(Date.now() - Number(stamp) * 1000) > 300_000) throw new RequestError(400, "Некорректное уведомление.");
    const signature = createHmac("sha256", webhookSecret).update(`${stamp}.`).update(raw).digest();
    const valid = pieces.some(part => /^v1=[a-f0-9]{64}$/i.test(part) && timingSafeEqual(signature, Buffer.from(part.slice(3), "hex")));
    if (!valid) throw new RequestError(400, "Некорректная подпись уведомления.");
    let event;
    try { event = JSON.parse(raw.toString("utf8")); }
    catch { throw new RequestError(400, "Некорректный формат уведомления."); }
    const object = event?.data?.object;
    if (event?.livemode !== live) return { received: true };
    if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
      if (activate(object, Number.isFinite(event.created) ? event.created * 1000 : Date.now())) checkouts.delete(object.client_reference_id);
    }
    if (event.type === "charge.refunded" && object?.refunded === true && typeof object.payment_intent === "string") {
      db.prepare("INSERT OR IGNORE INTO refunds VALUES (?)").run(object.payment_intent);
    }
    return { received: true };
  }

  async function handle(path, body, request, response, signal) {
    if (path === "restore") {
      const value = typeof body?.code === "string" ? body.code.trim() : "";
      const found = /^[A-Za-z0-9_-]{43}$/.test(value) && findRecovery.get(value);
      if (!found || !status(found.id).recovery) throw new RequestError(404, "Доступ по этому коду не найден.");
      setSession(response, found.id);
      return status(found.id);
    }
    const learner = getLearner(request, response);
    switch (path) {
      case "status": return status(learner);
      case "review": return review(learner, body, signal);
      case "checkout": return checkout(learner);
      case "payment": return paymentStatus(learner, body?.id);
      case "preview": {
        if (!preview) throw new RequestError(404, "Предпросмотр недоступен.");
        const now = Date.now();
        addPass.run(`preview-${learner}`, learner, null, now, now + DAYS * DAY);
        return status(learner);
      }
      default: throw new RequestError(404, "Раздел не найден.");
    }
  }

  return { handle, webhook, close: () => db.close() };
}

module.exports = { createWritingPass };
