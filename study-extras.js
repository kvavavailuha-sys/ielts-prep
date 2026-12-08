(() => {
  const quotes = [
    ["No great thing is created suddenly, any more than a bunch of grapes or a fig.",
      "Ничто великое не создаётся мгновенно, как не созревают мгновенно виноград или инжир.",
      "Эпиктет", "https://en.wikisource.org/wiki/The_Works_of_Epictetus,_His_Discourses,_in_Four_Books,_the_Enchiridion,_and_Fragments/Book_1/Chapter_15"],
    ["Reading maketh a full man; conference a ready man; and writing an exact man.",
      "Чтение обогащает ум, беседа развивает находчивость, а письмо приучает к точности.",
      "Фрэнсис Бэкон", "https://www.gutenberg.org/files/575/575-h/575-h.htm"],
    ["Learning is not attained by chance, it must be sought for with ardour and attended to with diligence.",
      "Знания не приходят случайно. К ним нужно стремиться с увлечением и учиться прилежно.",
      "Эбигейл Адамс", "https://www.nps.gov/adam/learn/education/index.htm"],
    ["My experience is what I agree to attend to.",
      "Мой опыт складывается из того, чему я уделяю внимание.",
      "Уильям Джеймс", "https://www.gutenberg.org/files/57628/old/57628-h/57628-h.htm"],
    ["For the things we have to learn before we can do them, we learn by doing them.",
      "То, что нам нужно научиться делать, мы осваиваем на практике.",
      "Аристотель", "https://classics.mit.edu/Aristotle/nicomachaen.2.ii.html"],
    ["Great works are performed, not by strength, but perseverance.",
      "Великие дела требуют упорства больше, чем силы.",
      "Сэмюэл Джонсон", "https://www.gutenberg.org/cache/epub/10835/pg10835.html"],
    ["If there is no struggle, there is no progress.",
      "Без борьбы нет прогресса.",
      "Фредерик Дуглас", "https://www.loc.gov/item/2023632628/"],
    ["Nothing contributes so much to tranquillise the mind as a steady purpose.",
      "Ничто так не успокаивает ум, как ясная и неизменная цель.",
      "Мэри Шелли", "https://www.gutenberg.org/files/84/84-h/84-h.htm"],
    ["Research is formalized curiosity. It is poking and prying with a purpose.",
      "Исследование — это любопытство, приведённое в систему. Это поиск ответов с определённой целью.",
      "Зора Нил Хёрстон", "https://blogs.loc.gov/folklife/2015/07/tracking-tricksters-in-washington-dc/"],
    ["I believe that education, therefore, is a process of living and not a preparation for future living.",
      "Я считаю, что образование — часть самой жизни, а не подготовка к ней.",
      "Джон Дьюи", "https://en.wikisource.org/wiki/My_Pedagogic_Creed"]
  ];
  const quoteKey = "ielts-prep.study-quotes.v1";
  const interval = 300000;
  const quote = document.getElementById("studyQuote");
  const next = document.getElementById("quoteNext");
  const timing = document.getElementById("quoteTiming");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function shuffleQuotes() {
    const order = quotes.map((_, index) => index);
    for (let index = order.length - 1; index > 0; index--) {
      const random = Math.floor(Math.random() * (index + 1));
      [order[index], order[random]] = [order[random], order[index]];
    }
    return order;
  }

  function readQuotes() {
    try {
      const saved = JSON.parse(localStorage.getItem(quoteKey));
      const { order, position, updatedAt } = saved ?? {};
      if (Array.isArray(order) && order.length === quotes.length && new Set(order).size === quotes.length &&
        order.every(index => Number.isInteger(index) && index >= 0 && index < quotes.length) &&
        Number.isInteger(position) && position >= 0 && position < order.length && Number.isFinite(updatedAt)) {
        return saved;
      }
    } catch {
      // The current session still has its own quote order.
    }
    return null;
  }

  let sequence = readQuotes() || { order: shuffleQuotes(), position: 0, updatedAt: Date.now() };

  function saveQuotes() {
    try {
      localStorage.setItem(quoteKey, JSON.stringify(sequence));
    } catch {
      // Reading quotes also works without browser storage.
    }
  }

  function renderQuote(announce = false, animate = false) {
    const [original, translation, author, url] = quotes[sequence.order[sequence.position]];
    document.getElementById("quoteOriginal").textContent = original;
    document.getElementById("quoteTranslation").textContent = translation;
    document.getElementById("quoteAuthor").textContent = author;
    document.getElementById("quoteSource").href = url;
    timing.value = Math.min(interval, Math.max(0, Date.now() - sequence.updatedAt));
    if (animate && !motion.matches) {
      quote.querySelectorAll(".quote-content, .quote-credit").forEach(element => {
        element.getAnimations().forEach(animation => animation.cancel());
        element.animate([{ opacity: 0.16, transform: "translateX(10px)" }, { opacity: 1, transform: "translateX(0)" }],
          { duration: 420, easing: "cubic-bezier(.18,.75,.25,1)" });
      });
    }
    if (announce) document.getElementById("quoteAnnouncement").textContent = `${translation} — ${author}`;
  }

  function advanceQuote(manual) {
    sequence = readQuotes() || sequence;
    if (!manual && Date.now() - sequence.updatedAt < interval) return;
    if (sequence.position === quotes.length - 1) {
      const last = sequence.order.at(-1);
      const order = shuffleQuotes();
      if (order[0] === last) [order[0], order[1]] = [order[1], order[0]];
      sequence = { order, position: 0, updatedAt: Date.now() };
    } else {
      sequence.position++;
      sequence.updatedAt = Date.now();
    }
    saveQuotes();
    renderQuote(manual, true);
  }

  function refreshQuote() {
    if (document.hidden || !document.getElementById("quizlet").classList.contains("active") ||
      document.querySelector("dialog[open]")) return;
    advanceQuote(false);
    timing.value = Math.min(interval, Math.max(0, Date.now() - sequence.updatedAt));
  }

  next.addEventListener("click", () => advanceQuote(true));
  window.addEventListener("storage", event => {
    if (event.key !== quoteKey) return;
    sequence = readQuotes() || sequence;
    renderQuote(false, true);
  });
  document.addEventListener("visibilitychange", refreshQuote);
  document.addEventListener("ielts-section-change", refreshQuote);
  setInterval(refreshQuote, 1000);
  saveQuotes();
  renderQuote();
})();

(() => {
  const player = document.getElementById("focusPlayer");
  const play = document.getElementById("focusPlay");
  const status = document.getElementById("focusPlaybackStatus");
  const disc = document.getElementById("focusDisc");
  const volume = document.getElementById("focusVolume");
  const key = "ielts-prep.focus.v1";
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  const buffers = new Map();
  let selected = 0;
  let context;
  let output;
  let activeSource;
  let requested = false;
  let revision = 0;
  let errorMessage = "";

  try {
    const settings = JSON.parse(localStorage.getItem(key));
    const index = focusTracks.findIndex(track => track.id === settings?.track);
    if (index >= 0) selected = index;
    if (Number.isFinite(settings?.volume)) volume.value = Math.max(0, Math.min(100, settings.volume));
  } catch {
    // Default volume and track are still available.
  }

  function saveSettings() {
    try {
      localStorage.setItem(key, JSON.stringify({ track: focusTracks[selected].id, volume: Number(volume.value) }));
    } catch {
      // Settings still apply in the current tab.
    }
  }

  function makeTrack(track, index) {
    const option = document.createElement("button");
    const icon = document.createElement("span");
    const content = document.createElement("span");
    const title = document.createElement("strong");
    const detail = document.createElement("small");
    option.type = "button";
    option.className = "focus-track";
    icon.className = "track-icon";
    icon.dataset.kind = track.noise || track.style;
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = track.icon;
    title.textContent = track.title;
    detail.textContent = track.detail;
    content.append(title, detail);
    option.append(icon, content);
    option.addEventListener("click", () => selectTrack(index, true));
    return option;
  }

  const tracks = focusTracks.map(makeTrack);
  const list = document.getElementById("focusTracks");
  for (const [name, isNoise] of [["Инструментальные", false], ["Шумы", true]]) {
    const heading = document.createElement("h3");
    heading.textContent = name;
    list.append(heading, ...tracks.filter((_, index) => Boolean(focusTracks[index].noise) === isNoise));
  }

  function renderPlayer() {
    const track = focusTracks[selected];
    const isPlaying = requested && context?.state === "running" && activeSource?.id === track.id;
    player.dataset.playing = String(isPlaying);
    document.getElementById("focusTitle").textContent = track.title;
    disc.textContent = track.icon;
    disc.dataset.kind = track.noise || track.style;
    play.textContent = requested ? "Пауза" : "Воспроизвести";
    status.textContent = errorMessage || (isPlaying ? "Воспроизводится" : requested ? "Подготовка звука…" : "На паузе");
    tracks.forEach((option, index) => option.setAttribute("aria-pressed", String(index === selected)));
  }

  function applyVolume() {
    if (!output) return;
    const gain = Number(volume.value) / 100;
    output.gain.setTargetAtTime(gain * 0.75, context.currentTime, 0.025);
  }

  function prepareAudio() {
    if (context) return;
    if (!AudioEngine) throw new Error("Этот браузер не поддерживает аудиоплеер.");
    context = new AudioEngine();
    output = context.createGain();
    output.gain.value = Number(volume.value) / 100 * 0.75;
    output.connect(context.destination);
    context.addEventListener("statechange", renderPlayer);
  }

  function stopCurrent(crossfade) {
    if (!activeSource) return;
    const { source, level } = activeSource;
    const now = context.currentTime;
    activeSource = undefined;
    if (crossfade) {
      level.gain.cancelScheduledValues(now);
      level.gain.setTargetAtTime(0, now, 0.045);
      source.stop(now + 0.2);
    } else {
      source.stop();
    }
  }

  function startTrack() {
    const track = focusTracks[selected];
    if (activeSource?.id === track.id) return;
    if (!buffers.has(track.id)) buffers.set(track.id, createFocusBuffer(context, track));
    stopCurrent(true);

    const source = context.createBufferSource();
    const level = context.createGain();
    source.buffer = buffers.get(track.id);
    source.loop = true;
    level.gain.value = 0;
    source.connect(level);
    level.connect(output);
    source.onended = () => {
      source.disconnect();
      level.disconnect();
    };
    source.start();
    level.gain.setTargetAtTime(1, context.currentTime, 0.035);
    activeSource = { id: track.id, source, level };
  }

  async function resume() {
    requested = true;
    const request = ++revision;
    errorMessage = "";
    renderPlayer();
    try {
      prepareAudio();
      await context.resume();
      if (request !== revision) return;
      startTrack();
    } catch (error) {
      if (request !== revision) return;
      requested = false;
      context?.suspend().catch(() => {});
      errorMessage = AudioEngine ? "Не удалось включить звук. Нажми «Воспроизвести» ещё раз." : error.message;
    }
    renderPlayer();
  }

  function pause() {
    if (!requested) return;
    requested = false;
    revision++;
    context?.suspend().catch(() => {});
    renderPlayer();
  }

  function selectTrack(index, wantsPlayback = requested) {
    selected = (index + focusTracks.length) % focusTracks.length;
    saveSettings();
    if (wantsPlayback) resume();
    else {
      errorMessage = "";
      stopCurrent(false);
      renderPlayer();
    }
  }

  play.addEventListener("click", () => requested ? pause() : resume());
  document.getElementById("focusPrevious").addEventListener("click", () => selectTrack(selected - 1));
  document.getElementById("focusNext").addEventListener("click", () => selectTrack(selected + 1));
  volume.addEventListener("input", applyVolume);
  volume.addEventListener("change", saveSettings);
  document.addEventListener("ielts-focus-pause", pause);

  const streak = document.getElementById("studyStreak");
  player.addEventListener("toggle", () => { if (player.open) streak.open = false; });
  streak.addEventListener("toggle", () => { if (streak.open) player.open = false; });
  document.addEventListener("click", event => {
    if (player.open && !player.contains(event.target)) player.open = false;
  });
  player.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !player.open) return;
    event.preventDefault();
    player.open = false;
    player.querySelector("summary").focus();
  });
  renderPlayer();
})();
