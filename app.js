const publicDemo = location.hostname.endsWith(".github.io");

// ================= ПЕРЕКЛЮЧЕНИЕ ВКЛАДОК =================
const tabBtns = document.querySelectorAll(".tab-btn");
const tabContents = document.querySelectorAll(".tab-content");

function openSection(id) {
  tabBtns.forEach(btn => {
    const selected = btn.dataset.tab === id;
    btn.classList.toggle("active", selected);
    if (selected) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  tabContents.forEach(section => section.classList.toggle("active", section.id === id));
  document.dispatchEvent(new CustomEvent("ielts-section-change", { detail: id }));
}

tabBtns.forEach(btn => btn.addEventListener("click", () => {
  const section = btn.dataset.tab;
  if (!btn.classList.contains("active") && window.matchMedia("(max-width: 820px)").matches) window.scrollTo(0, 0);
  openSection(section);
}));

// ================= РАЗДЕЛ 1: КВИЗЛЕТ =================
const defaultCards = [
  {
    term: "Resilient",
    trans: "Жизнестойкий, устойчивый",
    context: "Children are often far more resilient than adults."
  },
  {
    term: "Acknowledge",
    trans: "Признавать, подтверждать",
    context: "He refused to acknowledge his mistake."
  },
  {
    term: "Inevitable",
    trans: "Неизбежный",
    context: "Change is an inevitable part of life."
  }
];

const deckStorageKey = "ielts-prep.cards";
let deck = defaultCards;
try {
  const savedCards = JSON.parse(localStorage.getItem(deckStorageKey));
  if (Array.isArray(savedCards) && savedCards.length && savedCards.every(card =>
    typeof card?.term === "string" && typeof card.trans === "string" && typeof card.context === "string"
  )) {
    deck = savedCards;
  }
} catch {
  // При недоступном хранилище используем стандартную колоду.
}

let currentIndex = 0;

const cardEl = document.getElementById("flashcard");
const cardTerm = document.getElementById("cardTerm");
const cardTrans = document.getElementById("cardTrans");
const cardContext = document.getElementById("cardContext");
const cardBackContext = document.getElementById("cardBackContext");
const frontLanguage = document.getElementById("frontLanguage");
const backLanguage = document.getElementById("backLanguage");
const counterEl = document.getElementById("counter");
const deckCount = document.getElementById("deckCount");
const deckProgress = document.getElementById("deckProgress");
const cardFront = cardEl.querySelector(".card-front");
const cardBack = cardEl.querySelector(".card-back");
const languageNames = { en: "Английский", ru: "Русский" };
const exampleWords = { en: "resilient", ru: "устойчивый" };
const cardNouns = { one: "карточка", few: "карточки", many: "карточек", other: "карточки" };
const cardPlural = new Intl.PluralRules("ru");

function otherLanguage(lang) {
  return lang === "en" ? "ru" : "en";
}

function detectLanguage(word, preferred) {
  const hasEnglish = /\p{Script=Latin}/u.test(word);
  const hasRussian = /[а-яё]/iu.test(word);
  if (hasEnglish && hasRussian) return preferred;
  if (hasEnglish) return "en";
  if (hasRussian) return "ru";
  return null;
}

function savedTranslation(term, source) {
  const normalized = term.trim().toLowerCase();
  for (const card of new Set([...deck, ...defaultCards])) {
    if ((card.sourceLang || "en") === source && card.term.toLowerCase() === normalized) {
      return { translation: card.trans, context: card.context };
    }
    if ((card.sourceLang || "en") !== source && card.trans.toLowerCase().split(/[,;]/).some(value => value.trim() === normalized)) {
      return { translation: card.term, context: card.context };
    }
  }
  return null;
}

function renderCard() {
  cardEl.classList.remove("flipped");
  cardFront.setAttribute("aria-hidden", "false");
  cardBack.setAttribute("aria-hidden", "true");
  const current = deck[currentIndex];
  const language = current.sourceLang === "ru" || current.sourceLang === "en"
    ? current.sourceLang
    : detectLanguage(current.term, "en") || "en";
  const target = otherLanguage(language);
  frontLanguage.textContent = languageNames[language];
  backLanguage.textContent = languageNames[target];
  cardTerm.lang = language;
  cardTerm.textContent = current.term;
  cardTrans.lang = target;
  cardTrans.textContent = current.trans;
  cardContext.textContent = current.context ? `"${current.context}"` : "";
  cardBackContext.textContent = cardContext.textContent;
  cardContext.hidden = !current.context || language !== "en";
  cardBackContext.hidden = !current.context || target !== "en";
  counterEl.textContent = `${currentIndex + 1} / ${deck.length}`;
  deckCount.textContent = `${deck.length} ${cardNouns[cardPlural.select(deck.length)]}`;
  deckProgress.max = deck.length;
  deckProgress.value = currentIndex + 1;
}

function addToDeck(entry, skipDuplicate = false) {
  const match = skipDuplicate ? deck.findIndex(card =>
    card.term.toLowerCase() === entry.term.toLowerCase() && card.trans.toLowerCase() === entry.trans.toLowerCase()) : -1;
  if (match !== -1) return "duplicate";

  deck.push(entry);
  currentIndex = deck.length - 1;
  renderCard();
  try {
    localStorage.setItem(deckStorageKey, JSON.stringify(deck));
    return "saved";
  } catch {
    return "temporary";
  }
}

cardEl.addEventListener("click", () => {
  const flipped = cardEl.classList.toggle("flipped");
  cardFront.setAttribute("aria-hidden", String(flipped));
  cardBack.setAttribute("aria-hidden", String(!flipped));
});

document.getElementById("nextBtn").addEventListener("click", () => {
  currentIndex = (currentIndex + 1) % deck.length;
  renderCard();
});

document.getElementById("prevBtn").addEventListener("click", () => {
  currentIndex = (currentIndex - 1 + deck.length) % deck.length;
  renderCard();
});

document.getElementById("shuffleBtn").addEventListener("click", () => {
  for (let index = deck.length - 1; index > 0; index--) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [deck[index], deck[randomIndex]] = [deck[randomIndex], deck[index]];
  }
  currentIndex = 0;
  renderCard();
});

const addCardForm = document.getElementById("addCardForm");
const cardStatus = document.getElementById("cardStatus");
const termInput = document.getElementById("termInput");
const transInput = document.getElementById("transInput");
const contextInput = document.getElementById("contextInput");
const addCardBtn = document.getElementById("addCardBtn");
const addCardLabel = document.getElementById("addCardLabel");
const sourceLanguageLabel = document.getElementById("sourceLanguage");
const targetLanguageLabel = document.getElementById("targetLanguage");
const swapLanguages = document.getElementById("swapLanguages");

let sourceLanguage = "en";
let lookupTimer;
let pendingLookup;
let savingCard = false;

async function postJson(path, body, signal) {
  let response;
  try {
    response = await fetch(path.replace(/^\//, ""), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal
    });
  } catch {
    throw new Error("Не удалось связаться с сервером тренажёра. Проверь, что он запущен.");
  }

  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new Error(result?.error || "Сервер вернул неожиданный ответ. Проверь, что запущена последняя версия сайта.");
  }
  return result;
}

function setCardStatus(message, state = "") {
  cardStatus.textContent = message;
  cardStatus.dataset.state = state;
}

function updateAddButton() {
  addCardBtn.disabled = savingCard || !termInput.value.trim();
  addCardLabel.textContent = savingCard ? "Добавляю…" : "Добавить карточку";
}

function setLanguage(lang) {
  sourceLanguage = lang;
  const target = otherLanguage(lang);
  sourceLanguageLabel.textContent = languageNames[lang];
  targetLanguageLabel.textContent = languageNames[target];
  termInput.placeholder = `Например, ${exampleWords[lang]}`;
  termInput.lang = lang;
  transInput.lang = target;
}

function cancelLookup() {
  clearTimeout(lookupTimer);
  pendingLookup?.controller.abort();
  pendingLookup = undefined;
}

async function fillCardFields(request, term, source) {
  setCardStatus("Подбираю перевод и пример…", "loading");
  try {
    const result = await postJson("/api/card", { term, source }, request.controller.signal);
    if (pendingLookup !== request) return false;
    if (typeof result.translation !== "string" || typeof result.context !== "string") {
      throw new Error("Не получилось подобрать перевод и пример. Попробуй ещё раз.");
    }
    if (!transInput.value.trim()) transInput.value = result.translation;
    if (!contextInput.value.trim()) contextInput.value = result.context;
    setCardStatus("");
    return true;
  } catch (error) {
    if (pendingLookup === request) setCardStatus(error.message, "error");
    return false;
  } finally {
    if (pendingLookup === request) pendingLookup = undefined;
  }
}

function requestSuggestion() {
  clearTimeout(lookupTimer);
  if (pendingLookup) return pendingLookup.completion;

  const term = termInput.value.trim();
  const language = detectLanguage(term, sourceLanguage);
  if (!language || language !== sourceLanguage) {
    setCardStatus("Введи слово или короткую фразу на выбранном языке.", "error");
    return false;
  }
  if (publicDemo) {
    const cached = savedTranslation(term, language);
    if (!cached) {
      setCardStatus("Введи перевод вручную. В демо автозаполнение использует твою колоду.", "");
      return false;
    }
    if (!transInput.value.trim()) transInput.value = cached.translation;
    if (!contextInput.value.trim()) contextInput.value = cached.context;
    setCardStatus("");
    return true;
  }
  if (window.location.protocol === "file:") {
    setCardStatus("Для автоперевода открой тренажёр по адресу http://127.0.0.1:3000.", "error");
    return false;
  }

  const request = { controller: new AbortController() };
  pendingLookup = request;
  request.completion = fillCardFields(request, term, sourceLanguage);
  return request.completion;
}

termInput.addEventListener("input", () => {
  cancelLookup();
  transInput.value = "";
  contextInput.value = "";
  setCardStatus("");
  updateAddButton();
  const language = detectLanguage(termInput.value, sourceLanguage);
  if (language) {
    setLanguage(language);
    lookupTimer = setTimeout(requestSuggestion, 750);
  }
});

swapLanguages.addEventListener("click", () => {
  cancelLookup();
  setCardStatus("");
  setLanguage(otherLanguage(sourceLanguage));
  const translation = transInput.value.trim();
  if (translation) {
    transInput.value = termInput.value.trim();
    termInput.value = translation;
    if (!contextInput.value.trim()) lookupTimer = setTimeout(requestSuggestion, 750);
  } else if (termInput.value.trim()) {
    termInput.select();
  }
  termInput.focus();
  updateAddButton();
});

addCardForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const term = termInput.value.trim();
  if (!term || savingCard) return;
  const language = sourceLanguage;

  savingCard = true;
  updateAddButton();
  try {
    if (!transInput.value.trim() && !await requestSuggestion()) return;
    if (term !== termInput.value.trim() || language !== sourceLanguage) return;
    cancelLookup();

    const outcome = addToDeck({
      term,
      trans: transInput.value.trim(),
      context: contextInput.value.trim(),
      sourceLang: language
    });
    addCardForm.reset();
    termInput.focus();
    if (outcome === "saved") {
      setCardStatus("Карточка добавлена в колоду.", "success");
    } else {
      setCardStatus("Карточка добавлена до закрытия страницы. Хранилище браузера недоступно.", "error");
    }
  } finally {
    savingCard = false;
    updateAddButton();
  }
});

renderCard();

// ================= РАЗДЕЛ 2: ИИ-ТРЕНАЖЕР =================
const userInput = document.getElementById("userInput");
const checkBtn = document.getElementById("checkBtn");
const micBtn = document.getElementById("micBtn");
const speakOutBtn = document.getElementById("speakOutBtn");
const aiResultBox = document.getElementById("aiResultBox");
if (publicDemo) {
  document.getElementById("cardHint").textContent = "Введи слово и перевод. Если слово уже есть в колоде, перевод заполнится автоматически.";
  transInput.placeholder = "Введи перевод";
  document.getElementById("tutorIntro").textContent = "Набери ответ или потренируйся диктовать по-английски.";
  checkBtn.hidden = true;
  speakOutBtn.hidden = true;
  showStatus("Разбор через ИИ доступен при запуске полной версии.");
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const recognition = SpeechRecognition ? new SpeechRecognition() : null;
const canSpeak = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
let lastCorrectedText = "";
let isChecking = false;
let isListening = false;

function updateControls() {
  const busy = isChecking || isListening;
  checkBtn.disabled = busy;
  micBtn.disabled = !recognition || busy;
  speakOutBtn.disabled = !canSpeak || busy || !lastCorrectedText;
  userInput.readOnly = busy;
  checkBtn.textContent = isChecking ? "Проверяю…" : "Проверить через ИИ";
  if (recognition) {
    micBtn.textContent = isListening ? "Слушаю…" : "Диктовать";
  } else {
    micBtn.textContent = "Распознавание речи недоступно";
  }
  if (!canSpeak) speakOutBtn.textContent = "Озвучка недоступна";
}

function showStatus(message, isError = false) {
  const status = document.createElement("p");
  if (isError) status.className = "error-text";
  status.textContent = message;
  aiResultBox.replaceChildren(status);
}

function displayAIResult({ feedback, corrected }) {
  const feedbackLine = document.createElement("p");
  const feedbackLabel = document.createElement("strong");
  feedbackLabel.textContent = "Разбор ошибок";
  feedbackLine.append(feedbackLabel, "\n" + feedback);

  const correctionLine = document.createElement("p");
  correctionLine.className = "good-text";
  correctionLine.lang = "en";
  const correctionLabel = document.createElement("strong");
  correctionLabel.lang = "ru";
  correctionLabel.textContent = "Вариант уровня C1";
  correctionLine.append(correctionLabel, "\n" + corrected);

  aiResultBox.replaceChildren(feedbackLine, correctionLine);
  lastCorrectedText = corrected;
}

async function checkTextWithAI() {
  if (isChecking || isListening) return;
  lastCorrectedText = "";
  if (canSpeak) window.speechSynthesis.cancel();
  updateControls();

  const text = userInput.value.trim();
  if (!text || text.length > userInput.maxLength) {
    showStatus(text ? "Сократи текст до 10 000 символов." : "Введи текст на английском для проверки.", true);
    userInput.focus();
    return;
  }
  if (window.location.protocol === "file:") {
    showStatus("Запусти сайт командой npm.cmd start и открой http://127.0.0.1:3000.", true);
    return;
  }

  isChecking = true;
  updateControls();
  showStatus("Локальная модель проверяет текст…");
  try {
    const result = await postJson("/api/check", { text });
    if (typeof result.feedback !== "string" || typeof result.corrected !== "string") {
      showStatus("Модель вернула неожиданный ответ. Попробуй ещё раз.", true);
      return;
    }
    displayAIResult(result);
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    isChecking = false;
    updateControls();
  }
}

if (recognition) {
  recognition.lang = "en-US";
  let transcript = "";
  let recognitionFailed = false;

  micBtn.addEventListener("click", () => {
    transcript = "";
    recognitionFailed = false;
    if (canSpeak) window.speechSynthesis.cancel();
    try {
      document.dispatchEvent(new Event("ielts-focus-pause"));
      recognition.start();
      isListening = true;
      updateControls();
    } catch {
      lastCorrectedText = "";
      updateControls();
      showStatus("Не удалось запустить распознавание речи. Попробуй ещё раз.", true);
    }
  });

  recognition.onresult = (event) => {
    transcript = event.results[0][0].transcript.trim();
  };

  recognition.onerror = ({ error }) => {
    recognitionFailed = true;
    lastCorrectedText = "";
    const noPermission = error === "not-allowed" || error === "service-not-allowed";
    showStatus(
      noPermission ? "Разреши доступ к микрофону в браузере." : "Не удалось распознать речь. Попробуй ещё раз или введи текст.",
      true
    );
  };

  recognition.onend = () => {
    isListening = false;
    updateControls();
    if (recognitionFailed) return;

    if (transcript) {
      userInput.value = transcript;
      if (publicDemo) showStatus("Расшифровка готова. Её можно отредактировать в поле ответа.");
      else checkTextWithAI();
    } else {
      lastCorrectedText = "";
      updateControls();
      showStatus("Речь не распознана. Попробуй ещё раз или введи текст.", true);
    }
  };
}

speakOutBtn.addEventListener("click", () => {
  if (!canSpeak || !lastCorrectedText) return;
  const utterance = new window.SpeechSynthesisUtterance(lastCorrectedText);
  utterance.lang = "en-US";
  utterance.rate = 0.95;
  window.speechSynthesis.cancel();
  document.dispatchEvent(new Event("ielts-focus-pause"));
  window.speechSynthesis.speak(utterance);
});

checkBtn.addEventListener("click", checkTextWithAI);
updateControls();
