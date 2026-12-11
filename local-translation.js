const { join } = require("node:path");

const models = {
  en: ["Xenova/opus-mt-en-ru", "e050376e960175e8ddc5cff85025dc8436cddd68"],
  ru: ["Xenova/opus-mt-ru-en", "afe8c6c738ec81b6d033fd8f44f9678a639a7c67"]
};
const pipelines = new Map();

async function getTranslator(source) {
  if (!pipelines.has(source)) {
    const [model, revision] = models[source];
    const loading = import("@huggingface/transformers").then(({ pipeline, env }) => {
      env.cacheDir = join(__dirname, ".data", "translation-models");
      return pipeline("translation", model, { revision, dtype: "q8", device: "cpu" });
    }).catch(error => {
      pipelines.delete(source);
      throw error;
    });
    pipelines.set(source, loading);
  }
  return pipelines.get(source);
}

async function translateLocal(text, source, maxTokens = 80) {
  const translate = await getTranslator(source);
  const result = await translate(text, { max_new_tokens: maxTokens });
  return result?.[0]?.translation_text?.trim() || "";
}

module.exports = { getTranslator, translateLocal };
