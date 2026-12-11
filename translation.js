// Fast, keyless translation for the public demo and the local app.
const translationCache = new Map();
const browserTranslators = new Map();
const englishLetter = /\p{Script=Latin}/u;
const russianLetter = /[а-яё]/iu;
let bookExamples;

const studyExamples = {
  apple: "She cut an apple into four pieces.",
  book: "I borrowed a book from the library.",
  dog: "Their dog likes to play in the garden.",
  cat: "The cat is sleeping on the sofa.",
  sister: "My sister is studying at university.",
  table: "We left the keys on the table.",
  house: "They bought a house near the park.",
  language: "Learning a new language takes time and practice.",
  progress: "She made steady progress throughout the course.",
  achieve: "Hard work can help you achieve your goals.",
  education: "Access to education can change people's lives.",
  opportunity: "This course is a great opportunity to improve your skills.",
  improve: "Reading regularly can improve your vocabulary.",
  translate: "Could you translate this sentence into English?",
  hello: "She smiled and said hello to her new classmates.",
  responsibility: "We all have a responsibility to protect our environment.",
  orchard: "We picked fresh apples in the orchard.",
  journey: "The journey by train took three hours.",
  calendar: "I marked the exam date on my calendar.",
  forest: "We went for a long walk in the forest.",
  beautiful: "The village is surrounded by beautiful countryside.",
  ambitious: "She has ambitious plans for her future.",
  benefit: "Regular exercise can benefit your health.",
  reliable: "A reliable public transport system makes commuting easier.",
  evidence: "The researchers presented evidence to support their conclusion.",
  challenge: "Learning to speak fluently is a rewarding challenge.",
  resilience: "Her resilience helped her recover from a difficult experience.",
  sustainable: "The city is investing in more sustainable transport.",
  "sustainable development": "Education plays an important role in sustainable development.",
  sustainability: "The company is working to improve its environmental sustainability.",
  meticulous: "She kept meticulous records of her research.",
  serendipity: "Finding the old photograph was a moment of serendipity.",
  achievement: "Passing the exam was a major achievement for him.",
  environment: "Recycling helps protect the environment.",
  contribute: "Everyone can contribute to the success of the project.",
  ambiguous: "The instructions were ambiguous, so we asked for clarification.",
  improvement: "Regular practice led to a noticeable improvement in her writing.",
  perseverance: "Learning a new language requires patience and perseverance.",
  "take into account": "We need to take into account the cost of the project.",
  "make a decision": "Take your time before you make a decision."
};

const studyMeanings = {
  apple: "яблоко", book: "книга", dog: "собака", cat: "кошка", sister: "сестра",
  table: "стол", house: "дом", language: "язык", progress: "прогресс", achieve: "достигать",
  education: "образование", opportunity: "возможность", improve: "улучшать", translate: "переводить",
  hello: "привет", responsibility: "ответственность", resilience: "устойчивость, способность восстанавливаться",
  orchard: "фруктовый сад", journey: "путешествие, поездка", calendar: "календарь", forest: "лес", beautiful: "красивый",
  ambitious: "амбициозный, целеустремлённый", benefit: "польза, приносить пользу", reliable: "надёжный",
  evidence: "доказательства, свидетельство", challenge: "вызов, трудная задача",
  sustainable: "устойчивый", "sustainable development": "устойчивое развитие", sustainability: "устойчивость",
  meticulous: "тщательный, скрупулёзный", serendipity: "счастливая случайность", achievement: "достижение",
  environment: "окружающая среда", contribute: "вносить вклад", ambiguous: "двусмысленный",
  improvement: "улучшение", perseverance: "настойчивость", "take into account": "учитывать", "make a decision": "принять решение"
};

function knownTranslation(term, source) {
  const key = term.trim().toLowerCase();
  if (source === "en" && Object.hasOwn(studyMeanings, key)) return { translation: studyMeanings[key], context: studyExamples[key] };
  if (source === "ru") {
    const match = Object.entries(studyMeanings).find(([, value]) => value.split(", ").includes(key));
    if (match) return { translation: match[0], context: studyExamples[match[0]] };
  }
  return null;
}

function teachingSentence(word) {
  const normalized = word.toLowerCase();
  if (Object.hasOwn(studyExamples, normalized)) return studyExamples[normalized];
  const matches = value => typeof value === "string" && value.toLowerCase().split(/[^\p{L}\p{N}'’-]+/u).includes(normalized);
  if (!/^[\p{Script=Latin}'’-]+$/u.test(word)) return "";
  if (typeof academyGrammar !== "undefined") {
    for (const [, lessons] of academyGrammar) {
      for (const [, , , , , first, second] of lessons) {
        if (matches(first)) return first;
        if (matches(second)) return second;
      }
    }
  }
  if (typeof academyListening !== "undefined") {
    for (const [, , , , dialogue] of academyListening) {
      for (const [, line] of dialogue) {
        const sentence = line.match(/[^.!?]+[.!?]?/g)?.map(part => part.trim()).find(part => part.length < 250 && matches(part));
        if (sentence) return sentence;
      }
    }
  }
  return "";
}

function cleanTranslation(value) {
  return typeof value === "string" ? value.trim().replace(/&#(\d{1,6});/g, (original, digits) => {
    const code = Number(digits);
    return code > 31 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : original;
  }).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&") : "";
}

function validTranslation(value, source) {
  const script = source === "en" ? russianLetter : englishLetter;
  return value.length > 0 && value.length <= 160 && script.test(value) &&
    !/<\/?[a-z]|MYMEMORY WARNING|QUERY LENGTH/i.test(value);
}

async function browserTranslate(term, source, signal) {
  if (!globalThis.Translator?.availability) return "";
  const options = { sourceLanguage: source, targetLanguage: source === "en" ? "ru" : "en" };
  try {
    // Background typing must not trigger a large download without a user gesture.
    if (await Translator.availability(options) !== "available") return "";
    if (!browserTranslators.has(source)) {
      const promise = Translator.create(options).catch(error => { browserTranslators.delete(source); throw error; });
      browserTranslators.set(source, promise);
    }
    const translator = await browserTranslators.get(source);
    return cleanTranslation(await translator.translate(term, { signal }));
  } catch {
    return "";
  }
}

async function memoryTranslation(term, source, signal) {
  const params = new URLSearchParams({ q: term, langpair: `${source}|${source === "en" ? "ru" : "en"}` });
  let response, data;
  try {
    response = await fetch(`https://api.mymemory.translated.net/get?${params}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]), credentials: "omit"
    });
    data = await response.json();
  } catch {
    signal.throwIfAborted();
    throw new Error("Не удалось связаться с сервисом перевода. Попробуй ещё раз.");
  }
  if (!response.ok || Number(data.responseStatus) !== 200 || data.quotaFinished) {
    throw new Error(Number(data.responseStatus) === 429 || data.quotaFinished ? "Лимит бесплатного перевода исчерпан. Попробуй позже." : "Сервис перевода временно недоступен.");
  }
  const translation = cleanTranslation(data.responseData?.translatedText);
  if (!translation || !((source === "en" ? russianLetter : englishLetter).test(translation)) || /MYMEMORY WARNING|QUERY LENGTH/i.test(translation)) throw new Error("Не удалось подобрать перевод. Проверь написание и попробуй ещё раз.");
  return translation;
}

async function exampleFor(word, signal) {
  const lesson = teachingSentence(word);
  if (lesson) return lesson;
  if (!/^[a-z][a-z'’-]{1,55}$/i.test(word)) return "";
  if (!bookExamples) {
    bookExamples = fetch("translation-examples.json", { signal: AbortSignal.timeout(4500) })
      .then(response => response.ok ? response.json() : null)
      .catch(() => null)
      .then(examples => { if (!examples) bookExamples = undefined; return examples; });
  }
  const examples = await bookExamples;
  signal.throwIfAborted();
  if (examples && Object.hasOwn(examples, word.toLowerCase())) return examples[word.toLowerCase()];
  try {
    const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`, {
      credentials: "omit", signal: AbortSignal.any([signal, AbortSignal.timeout(3500)])
    });
    if (!response.ok) return "";
    const entries = await response.json();
    if (!Array.isArray(entries)) return "";
    return entries.flatMap(entry => entry.meanings || []).flatMap(meaning => meaning.definitions || [])
      .map(definition => definition.example).find(example => typeof example === "string" && example.length <= 360 && englishLetter.test(example)) || "";
  } catch {
    return "";
  }
}

async function quickTranslation(term, source, sentence, signal) {
  const known = knownTranslation(term, source);
  if (known && !sentence) return known;
  const key = `${source}:${term.trim().toLowerCase()}`;
  let record = translationCache.get(key);
  if (!record) {
    let translation = await browserTranslate(term, source, signal);
    if (!validTranslation(translation, source)) translation = await memoryTranslation(term, source, signal);
    if (!validTranslation(translation, source)) throw new Error("Не удалось подобрать короткий перевод. Попробуй ещё раз.");
    signal.throwIfAborted();
    const english = source === "en" ? term : translation;
    record = { translation, context: sentence || await exampleFor(english, signal) };
    signal.throwIfAborted();
    if (!sentence) {
      if (translationCache.size >= 500) translationCache.delete(translationCache.keys().next().value);
      translationCache.set(key, record);
    }
  }
  return { translation: record.translation, context: sentence || record.context };
}

async function quickSentenceTranslation(sentence, signal) {
  const value = await browserTranslate(sentence, "en", signal);
  if (russianLetter.test(value)) return value;
  return memoryTranslation(sentence, "en", signal);
}

if (typeof module !== "undefined") module.exports = { knownTranslation, studyExamples, quickTranslation };
