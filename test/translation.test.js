const { test } = require("node:test");
const assert = require("node:assert/strict");
const { knownTranslation, quickTranslation } = require("../translation.js");

test("known translations work in both directions and include a real example", () => {
  assert.equal(knownTranslation("meticulous", "en").translation, "тщательный, скрупулёзный");
  assert.equal(knownTranslation("Достижение", "ru").translation, "achievement");
  assert.match(knownTranslation("resilience", "en").context, /resilience/);
});

test("unknown terms are translated, appropriate examples are found and cached", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async url => {
    calls.push(url);
    if (url.startsWith("https://api.mymemory")) {
      const params = new URL(url).searchParams;
      assert.equal(params.get("q"), "meadow");
      assert.equal(params.get("langpair"), "en|ru");
      return Response.json({ responseStatus: 200, responseData: { translatedText: "луг" } });
    }
    assert.equal(url, "translation-examples.json");
    return Response.json({ meadow: "We walked through the meadow." });
  });
  const signal = new AbortController().signal;
  const result = await quickTranslation("meadow", "en", "", signal);
  assert.deepEqual(result, { translation: "луг", context: "We walked through the meadow." });
  assert.deepEqual(await quickTranslation("meadow", "en", "", signal), result);
  assert.equal((await quickTranslation("meadow", "en", "The meadow was full of flowers.", signal)).context, "The meadow was full of flowers.");
  assert.equal(calls.length, 2);
});

test("free quota exceptions never become flashcard translations", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ responseStatus: 429, quotaFinished: true, responseData: { translatedText: "MYMEMORY WARNING" } }));
  await assert.rejects(quickTranslation("unfamiliar", "en", "", new AbortController().signal), /лимит бесплатного перевода/i);
});
