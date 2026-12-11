(() => {
  const $ = id => document.getElementById(id);
  const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const grammarKey = "ielts-prep.grammar.v1";
  const readingKey = "ielts-prep.reading.v1";
  const translations = new Map();
  const loadedBooks = new Map();
  let grammarProgress = readLocal(grammarKey, {});
  const readingProgress = readLocal(readingKey, {});
  let wordRequest;
  let bookRequest;
  let audioSession;
  let closeLessonVideo;

  function readLocal(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  }

  function saveLocal(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
  }

  function node(tag, text = "", classes = "") {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (classes) element.className = classes;
    return element;
  }

  function action(label, callback, variant = "subtle") {
    const button = node("button", label, `btn ${variant}`);
    button.type = "button";
    button.addEventListener("click", callback);
    return button;
  }

  function optionList(select, entries, preferred) {
    select.replaceChildren(...entries.map(([value, title]) => {
      const option = node("option", title);
      option.value = value;
      return option;
    }));
    if (entries.some(([value]) => value === preferred)) select.value = preferred;
  }

  function toolbar(...children) {
    const result = node("div", "", "academy-toolbar");
    result.append(...children);
    return result;
  }

  function notice() {
    const result = node("p", "", "test-message");
    result.setAttribute("role", "status");
    return result;
  }

  function english(text, classes) {
    const result = node("p", text, classes);
    result.lang = "en";
    return result;
  }

  function stopAudio() {
    if (!audioSession) return;
    const previous = audioSession;
    audioSession = undefined;
    window.speechSynthesis.cancel();
    previous.onDone("Остановлено.");
  }

  function speak(owner, lines, rate, onDone) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      onDone("Озвучивание недоступно в этом браузере. Текст есть ниже.");
      return;
    }
    if (audioSession?.owner === owner) {
      stopAudio();
      return;
    }
    stopAudio();
    window.speechSynthesis.cancel();
    document.dispatchEvent(new Event("ielts-focus-pause"));
    const voices = window.speechSynthesis.getVoices()
      .filter(voice => /^en(?:-|$)/i.test(voice.lang))
      .sort((a, b) => Number(b.localService) - Number(a.localService));
    const speakers = [...new Set(lines.map(([speaker]) => speaker))];
    const session = { owner, onDone };
    audioSession = session;
    let index = 0;

    function next() {
      if (audioSession !== session) return;
      if (index >= lines.length) {
        audioSession = undefined;
        onDone("Прослушано.");
        return;
      }
      const [speaker, text] = lines[index++];
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = voices[speakers.indexOf(speaker) % voices.length];
      session.utterance = utterance;
      utterance.lang = voice?.lang || "en-GB";
      if (voice) utterance.voice = voice;
      utterance.rate = rate;
      utterance.onend = next;
      utterance.onerror = () => {
        if (audioSession !== session) return;
        audioSession = undefined;
        onDone("Не удалось воспроизвести звук. Можно открыть текст.");
      };
      window.speechSynthesis.speak(utterance);
    }
    next();
  }

  function audioButton(owner, lines, rate, label, status, beforeStart) {
    const button = action(label, () => {
      if (audioSession?.owner === owner) {
        stopAudio();
        return;
      }
      beforeStart?.();
      status.textContent = "Воспроизводится…";
      button.textContent = "Остановить";
      speak(owner, lines, rate(), message => {
        status.textContent = message;
        button.textContent = label;
      });
    }, "primary");
    return button;
  }

  function makeQuiz(items, onScore, heading = "Проверь себя") {
    const form = node("form", "", "academy-quiz");
    const outcomes = [];
    form.append(node("h3", heading));
    items.forEach(([prompt, ...choices], index) => {
      const field = node("fieldset", "", "test-question");
      field.lang = "en";
      field.append(node("legend", `${index + 1}. ${prompt}`));
      const shift = [...prompt].reduce((sum, char) => sum + char.charCodeAt(0), index) % choices.length;
      for (let order = 0; order < choices.length; order++) {
        const position = (order + shift) % choices.length;
        const input = node("input");
        input.type = "radio";
        input.name = `item-${index}`;
        input.value = position;
        const label = node("label", "", "test-option");
        label.append(input, node("span", choices[position]));
        field.append(label);
      }
      const evidence = node("p", "", "academy-answer");
      field.append(evidence);
      outcomes.push({ field, evidence, correct: choices[0] });
      form.append(field);
    });

    const submit = node("button", "Проверить ответы", "btn primary");
    submit.type = "submit";
    const feedback = notice();
    const retry = action("Повторить задания", () => {
      form.reset();
      for (const { field, evidence } of outcomes) {
        field.disabled = false;
        evidence.textContent = "";
      }
      submit.disabled = false;
      retry.hidden = true;
      feedback.textContent = "";
      outcomes[0].field.querySelector("input").focus();
    });
    retry.hidden = true;
    form.append(toolbar(submit, retry), feedback);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (submit.disabled) return;
      const answers = new FormData(form);
      if (outcomes.some((_, index) => !answers.has(`item-${index}`))) {
        feedback.textContent = "Выбери один ответ в каждом задании.";
        return;
      }
      const good = [];
      const missed = [];
      outcomes.forEach(({ field, evidence, correct }, index) => {
        const right = answers.get(`item-${index}`) === "0";
        (right ? good : missed).push(index + 1);
        evidence.lang = "ru";
        evidence.textContent = right ? "Верно." : `Правильный вариант: ${correct}`;
        evidence.dataset.correct = String(right);
        field.disabled = true;
      });
      feedback.textContent = `${good.length} / ${items.length}. ` +
        (good.length ? `Получились задания ${good.join(", ")}. ` : "") +
        (missed.length ? `Повтори задания ${missed.join(", ")} и сравни их с правилом или текстом.` : "Все ответы совпали с ключом.");
      submit.disabled = true;
      retry.hidden = false;
      onScore?.({ good: good.length, total: items.length });
    });
    return form;
  }

  function showGrammarOverview() {
    const overview = $("grammarOverview");
    const weak = [];
    const strong = [];
    let studied = 0;
    for (const [, lessons] of academyGrammar) {
      for (const [id, name] of lessons) {
        const score = grammarProgress[id];
        if (!score || !Number.isFinite(score.good)) continue;
        studied++;
        (score.good === score.total ? strong : weak).push(name);
      }
    }
    const total = academyGrammar.reduce((sum, [, lessons]) => sum + lessons.length, 0);
    overview.replaceChildren(node("h3", "Мои результаты"), node("p", `${studied} из ${total} тем с проверенными заданиями`, "panel-hint"));
    if (strong.length) overview.append(node("p", `Уверенно по ключам: ${strong.join(", ")}.`, "academy-strong"));
    if (weak.length) overview.append(node("p", `Стоит повторить: ${weak.join(", ")}.`, "academy-weak"));
  }

  function stopLessonVideo() {
    closeLessonVideo?.();
  }

  function lessonVideo(clips) {
    const media = node("section", "", "lesson-media");
    const heading = node("h3", "Видео с преподавателем");
    const topic = node("p", "", "lesson-video-topic");
    const credit = node("p", "", "panel-hint");
    const screen = node("div", "", "lesson-video-screen");
    const player = node("div", "", "lesson-video-player");
    const options = node("select");
    options.setAttribute("aria-label", "Выбрать видео по теме");
    optionList(options, clips.map(([, , title], index) => [String(index), title]));
    const link = node("a", "Открыть на YouTube", "lesson-video-link");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const launch = action("▶ Смотреть здесь", () => {
      playClip();
      player.firstElementChild.focus();
    }, "primary");
    launch.classList.add("lesson-video-start");
    const close = action("Закрыть плеер", () => {
      resetPlayer();
      launch.focus();
    });

    function resetPlayer() {
      player.replaceChildren();
      launch.hidden = false;
      close.hidden = true;
    }

    function playClip() {
      const [id, , title] = clips[Number(options.value)];
      stopAudio();
      document.dispatchEvent(new Event("ielts-focus-pause"));
      const frame = node("iframe", "", "grammar-video");
      frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&cc_load_policy=1&rel=0`;
      frame.title = title;
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      player.replaceChildren(frame);
      launch.hidden = true;
      close.hidden = false;
    }

    function selectClip() {
      const [id, teacher, title] = clips[Number(options.value)];
      topic.textContent = title;
      credit.textContent = `${teacher} · на английском`;
      link.href = `https://www.youtube.com/watch?v=${id}`;
      if (player.firstElementChild) playClip();
    }

    options.addEventListener("change", selectClip);
    media.append(heading, topic, credit);
    if (clips.length > 1) media.append(options);
    screen.append(launch, player);
    media.append(screen, toolbar(close, link));
    closeLessonVideo = resetPlayer;
    resetPlayer();
    selectClip();
    return media;
  }

  function writeExample(id, title) {
    const form = node("form", "", "application-form");
    const label = node("label", `Напиши свой пример по теме «${title}».`);
    const answer = node("textarea");
    const check = node("button", "Проверить применение", "btn subtle");
    const status = notice();
    const summary = node("div", "", "application-result");
    answer.id = "grammarExample";
    answer.lang = "en";
    answer.maxLength = 450;
    answer.rows = 2;
    answer.required = true;
    label.htmlFor = answer.id;
    check.type = "submit";
    form.append(node("h3", "Применение"), label, answer, toolbar(check), status, summary);

    function showReview(row) {
      if (!row) return;
      const names = { applied: "Конструкция применена", partial: "Конструкция видна, нужна правка", missing: "Нужная конструкция не обнаружена" };
      summary.replaceChildren(node("strong", names[row.verdict] || "Разбор"),
        node("p", row.observation), node("p", row.nextStep, "panel-hint"));
    }
    if (publicDemo) {
      check.hidden = true;
      status.textContent = "Сравни своё предложение с примерами выше и проверь, подходит ли правило.";
      return form;
    }
    showReview(grammarProgress[id]?.review);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const value = answer.value.trim();
      if (check.disabled || value.length < 5) return;
      check.disabled = true;
      answer.readOnly = true;
      status.textContent = "Локальная модель проверяет пример…";
      try {
        const review = await postJson("/api/grammar-practice", { topic: id, answer: value });
        grammarProgress = { ...grammarProgress, [id]: { ...grammarProgress[id], review } };
        const saved = saveLocal(grammarKey, grammarProgress);
        status.textContent = saved ? "" : "Разбор доступен до закрытия вкладки.";
        showReview(review);
      } catch (error) {
        status.textContent = error.message;
      } finally {
        check.disabled = false;
        answer.readOnly = false;
      }
    });
    return form;
  }

  function renderGrammar() {
    stopAudio();
    stopLessonVideo();
    const group = academyGrammar[Number($("grammarGroup").value)];
    const [id, title, level, rule, , first, second, items] =
      group[1].find(row => row[0] === $("grammarTopic").value) || group[1][0];
    const lesson = $("grammarLesson");
    const examples = node("div", "", "academy-examples");
    examples.append(english(first), english(second));
    lesson.replaceChildren(node("p", level, "academy-level-label"), node("h2", title), lessonVideo(academyLessonVideos[id]),
      node("p", rule, "academy-rule"), examples,
      makeQuiz(items, score => {
        grammarProgress[id] = { ...grammarProgress[id], ...score };
        saveLocal(grammarKey, grammarProgress);
        showGrammarOverview();
      }), writeExample(id, title));
    showGrammarOverview();
  }

  function updateGrammarGroup() {
    const selected = academyGrammar[Number($("grammarGroup").value)];
    optionList($("grammarTopic"), selected[1].map(([id, title, level]) => [id, `${level} · ${title}`]));
    renderGrammar();
  }

  optionList($("grammarGroup"), academyGrammar.map(([title], index) => [String(index), title]));
  $("grammarGroup").addEventListener("change", updateGrammarGroup);
  $("grammarTopic").addEventListener("change", renderGrammar);
  $("drawerGrammarGroups").append(...academyGrammar.map(([title], index) => {
    const item = node("button", title);
    item.type = "button";
    item.dataset.study = "grammar";
    item.dataset.grammarGroup = String(index);
    return item;
  }));
  updateGrammarGroup();

  const wordDialog = $("academyWord");
  const wordInput = $("wordTranslation");
  const wordButton = $("wordSave");
  const wordStatus = $("wordStatus");
  const sentenceButton = $("wordSentenceButton");
  const sentenceResult = $("wordSentenceResult");
  let lookedUpWord;

  async function openWord(term, sentence = "") {
    term = term.trim();
    if (!term) return;
    wordRequest?.abort();
    const controller = new AbortController();
    wordRequest = controller;
    lookedUpWord = { term, context: sentence };
    $("wordTitle").textContent = term;
    $("wordExample").textContent = sentence;
    sentenceButton.hidden = !sentence || new TextEncoder().encode(sentence).length > 450;
    sentenceButton.disabled = false;
    sentenceResult.hidden = true;
    sentenceResult.textContent = "";
    wordInput.value = "";
    wordButton.disabled = true;
    wordStatus.textContent = "Подбираю перевод и пример…";
    if (!wordDialog.open) wordDialog.showModal();
    const lookup = JSON.stringify([term.toLowerCase(), sentence]);
    try {
      const result = translations.get(lookup) || (publicDemo ? await quickTranslation(term, "en", sentence, controller.signal) : await postJson("/api/card", {
        term, source: "en", context: sentence
      }, controller.signal));
      if (wordRequest !== controller) return;
      if (!result.translation?.trim()) throw new Error("Модель не вернула перевод.");
      translations.set(lookup, result);
      lookedUpWord.context = sentence || result.context || "";
      $("wordExample").textContent = lookedUpWord.context;
      if (!wordInput.value.trim()) wordInput.value = result.translation;
      wordButton.disabled = !wordInput.value.trim();
      wordStatus.textContent = sentence ? "Значение слова зависит от контекста. При необходимости переведи предложение целиком." : "";
    } catch (error) {
      if (wordRequest === controller) wordStatus.textContent = `${error.message} Перевод можно ввести вручную.`;
    }
  }

  sentenceButton.addEventListener("click", async () => {
    if (sentenceButton.disabled || !wordRequest || !lookedUpWord?.context) return;
    const request = wordRequest;
    const sentence = lookedUpWord.context;
    sentenceButton.disabled = true;
    sentenceResult.hidden = false;
    sentenceResult.textContent = "Перевожу предложение…";
    try {
      const translation = publicDemo ? await quickSentenceTranslation(sentence, request.signal)
        : (await postJson("/api/translate-sentence", { text: sentence }, request.signal)).translation;
      if (wordRequest === request) sentenceResult.textContent = translation;
    } catch (error) {
      if (wordRequest === request) sentenceResult.textContent = error.message;
    } finally {
      if (wordRequest === request) sentenceButton.disabled = false;
    }
  });

  $("wordClose").addEventListener("click", () => wordDialog.close());
  wordDialog.addEventListener("close", () => {
    if (wordDialog.open) return;
    wordRequest?.abort();
    wordRequest = undefined;
  });
  wordInput.addEventListener("input", () => { wordButton.disabled = !wordInput.value.trim(); });
  wordButton.addEventListener("click", () => {
    const trans = wordInput.value.trim();
    if (!trans || !lookedUpWord) return;
    const outcome = addToDeck({ term: lookedUpWord.term, trans, context: lookedUpWord.context, sourceLang: "en" }, true);
    wordStatus.textContent = {
      saved: "Карточка добавлена в колоду.",
      duplicate: "Такая карточка уже есть в колоде.",
      temporary: "Карточка добавлена до закрытия вкладки. Хранилище недоступно."
    }[outcome];
    wordButton.disabled = true;
  });

  function bookCover(id, level, title, byline, label, open) {
    const cover = node("button", "", "book-cover");
    cover.type = "button";
    cover.dataset.level = level;
    const name = node("strong", title);
    name.lang = "en";
    cover.append(node("span", level, "book-level"), name, node("span", byline),
      node("small", readingProgress[id] ? "Продолжить чтение →" : label));
    cover.addEventListener("click", open);
    return cover;
  }

  function cancelBookLoad() {
    bookRequest?.abort();
    bookRequest = undefined;
    $("bookStatus").textContent = "";
  }

  async function openFullBook(edition, level, title, author, cover) {
    cancelBookLoad();
    const id = `pg-${edition}`;
    const cached = loadedBooks.get(id);
    if (cached) {
      readBook(cached, readingProgress[id]?.chapter ?? 1);
      return;
    }
    const request = new AbortController();
    bookRequest = request;
    cover.disabled = true;
    const status = $("bookStatus");
    status.textContent = `Загружаю ${title}…`;
    try {
      const response = await fetch(`books/pg${edition}.json`, { signal: request.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { chapters, words } = await response.json();
      if (!Array.isArray(chapters) || !chapters.length) throw new Error("No chapters");
      if (request.signal.aborted) return;
      const book = [id, level, title, author, chapters, edition, words];
      loadedBooks.set(id, book);
      readBook(book, readingProgress[id]?.chapter ?? 1);
      status.textContent = "";
    } catch (error) {
      if (!request.signal.aborted) status.textContent = "Книга не загрузилась. Нажми на обложку, чтобы попробовать ещё раз.";
    } finally {
      cover.disabled = false;
      if (bookRequest === request) bookRequest = undefined;
    }
  }

  function showBookShelf() {
    cancelBookLoad();
    $("bookShelf").hidden = false;
    $("bookReader").hidden = true;
    $("bookReader").replaceChildren();
    const selectedLevel = $("bookLevel").value;
    const rows = academyFullBooks.filter(([, level]) => level === selectedLevel);
    $("bookGrid").replaceChildren(...rows.map(([edition, level, title, author]) =>
      bookCover(`pg-${edition}`, level, title, author, "Читать полный текст →", event =>
        openFullBook(edition, level, title, author, event.currentTarget))));

    const previous = academyBooks.filter(([id]) => readingProgress[id]);
    $("legacyBooks").hidden = !previous.length;
    $("legacyBookGrid").replaceChildren(...previous.map(book => {
      const [id, level, title, genre] = book;
      return bookCover(id, level, title, genre, "Читать →", () => {
        cancelBookLoad();
        readBook(book, readingProgress[id]?.chapter ?? 0);
      });
    }));
  }

  const sentenceSegmenter = Intl.Segmenter ? new Intl.Segmenter("en", { granularity: "sentence" }) : null;

  function readingCopy(text) {
    const page = node("div", "", "reader-copy");
    page.lang = "en";
    for (const paragraph of text.split(/\n+/).filter(Boolean)) {
      const block = node("p");
      const segments = sentenceSegmenter ? [...sentenceSegmenter.segment(paragraph)].map(part => part.segment) : [paragraph];
      for (const segment of segments) {
        const sentence = node("span");
        sentence.dataset.sentence = segment.trim();
        segment.split(/(\p{Script=Latin}+(?:['’–-]\p{Script=Latin}+)*)/u).forEach((text, index) => {
          if (index % 2) {
            const word = node("span", text, "reader-word");
            word.dataset.term = text;
            sentence.append(word);
          } else sentence.append(text);
        });
        block.append(sentence);
      }
      page.append(block);
    }
    page.addEventListener("click", event => {
      const word = event.target.closest("[data-term]");
      if (!word || !document.getSelection()?.isCollapsed) return;
      openWord(word.dataset.term, word.parentElement.dataset.sentence);
    });
    return page;
  }

  function readBook(book, index) {
    const [id, level, title, author, chapters, edition, words] = book;
    const chapter = Math.max(0, Math.min(chapters.length - 1, index));
    const entry = readingProgress[id] ||= { chapter: 0, bookmarks: [], notes: {} };
    entry.chapter = chapter;
    saveLocal(readingKey, readingProgress);
    $("bookShelf").hidden = true;
    const reader = $("bookReader");
    reader.hidden = false;
    const [name, text] = chapters[chapter];
    const heading = node("h2", title);
    heading.lang = "en";
    const details = node("p", author, "book-source");
    if (edition) {
      if (edition === 103) details.append(" · перевод Джорджа М. Тоула");
      details.append(` · ${new Intl.NumberFormat("ru").format(words)} слов · `);
      const source = node("a", "Издание Project Gutenberg");
      source.href = `https://www.gutenberg.org/ebooks/${edition}`;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      details.append(source);
    }
    const chapterControl = node("select");
    chapterControl.setAttribute("aria-label", "Оглавление");
    chapterControl.className = "reader-chapter";
    optionList(chapterControl, chapters.map(([label], i) => [String(i), label]), String(chapter));
    chapterControl.addEventListener("change", () => readBook(book, Number(chapterControl.value)));
    const mark = action(entry.bookmarks.includes(chapter) ? "✓ В закладках" : "Сохранить закладку", () => {
      const exists = entry.bookmarks.includes(chapter);
      entry.bookmarks = exists ? entry.bookmarks.filter(number => number !== chapter) : [...entry.bookmarks, chapter].sort((a, b) => a - b);
      if (!saveLocal(readingKey, readingProgress)) notesStatus.textContent = "Закладка сохранена до закрытия вкладки.";
      mark.textContent = exists ? "Сохранить закладку" : "✓ В закладках";
      mark.setAttribute("aria-pressed", String(!exists));
      renderBookmarks();
    });
    mark.setAttribute("aria-pressed", String(entry.bookmarks.includes(chapter)));
    const prev = action("← Предыдущая глава", () => readBook(book, chapter - 1));
    const next = action("Следующая глава →", () => readBook(book, chapter + 1));
    prev.disabled = chapter === 0;
    next.disabled = chapter === chapters.length - 1;
    const notes = node("textarea");
    notes.id = "chapterNotes";
    notes.maxLength = 2400;
    notes.rows = 3;
    notes.value = entry.notes[chapter] || "";
    const notesStatus = notice();
    notes.addEventListener("input", () => {
      entry.notes[chapter] = notes.value;
      if (!saveLocal(readingKey, readingProgress)) notesStatus.textContent = "Заметка сохраняется до закрытия вкладки.";
    });
    const notesLabel = node("label", "Мои заметки к главе");
    notesLabel.htmlFor = notes.id;
    const lookup = node("form", "", "reader-lookup");
    const lookupInput = node("input");
    lookupInput.type = "search";
    lookupInput.maxLength = 80;
    lookupInput.lang = "en";
    lookupInput.required = true;
    lookupInput.placeholder = "Слово или фраза";
    lookupInput.setAttribute("aria-label", "Слово или фраза из книги");
    const translate = node("button", "Перевести", "btn subtle");
    translate.type = "submit";
    lookup.append(lookupInput, translate);
    lookup.addEventListener("submit", event => {
      event.preventDefault();
      const term = lookupInput.value.trim();
      if (!term) return;
      const offset = text.toLowerCase().indexOf(term.toLowerCase());
      const matched = offset >= 0 ? sentenceSegmenter?.segment(text).containing(offset) : undefined;
      openWord(term, matched?.segment.trim() || "");
    });
    const bookmarks = node("div", "", "reader-bookmarks");
    function renderBookmarks() {
      bookmarks.hidden = entry.bookmarks.length === 0;
      bookmarks.replaceChildren(node("h3", "Закладки"), toolbar(...entry.bookmarks.map(i =>
        action(`${i + 1}. ${chapters[i][0]}`, () => readBook(book, i)))));
    }
    renderBookmarks();
    const copy = readingCopy(text);
    reader.replaceChildren(action("← Библиотека", showBookShelf), node("p", level, "academy-level-label"),
      heading, details, toolbar(chapterControl, mark), node("h3", name), copy, lookup, toolbar(prev, next),
      bookmarks, notesLabel, notes, notesStatus);
    reader.scrollIntoView({ block: "start" });
  }

  optionList($("bookLevel"), levels.map(level => [level, level]));
  $("bookLevel").addEventListener("change", showBookShelf);
  showBookShelf();

  const listening = [...academyListening, ...IELTS_PRACTICE.map(([id, title, level, [text, ...items]], index) =>
    [`practice-${id}`, level, index % 2 ? "Монолог" : "Аудиозаметка", title, [["", text]], items])];

  function renderListening() {
    if (audioSession?.owner.startsWith("listening-")) stopAudio();
    const [id, level, style, title, lines, items] = listening.find(row => row[0] === $("listeningTopic").value);
    const rate = node("select");
    rate.setAttribute("aria-label", "Скорость аудио");
    optionList(rate, [["0.75", "0,75×"], ["0.9", "0,9×"], ["1", "1×"], ["1.15", "1,15×"]], "1");
    const status = notice();
    const control = audioButton(`listening-${id}`, lines, () => Number(rate.value), "▶ Слушать", status);
    const transcript = node("details", "", "academy-transcript");
    transcript.append(node("summary", "Показать текст"), ...lines.map(([speaker, text]) =>
      english(speaker ? `${speaker}: ${text}` : text)));
    $("listeningLesson").replaceChildren(node("p", `${level} · ${style}`, "academy-level-label"),
      node("h2", title), toolbar(control, rate), status, makeQuiz(items, undefined, "Понимание на слух"), transcript);
  }

  function selectListeningLevel() {
    optionList($("listeningTopic"), listening.filter(row => row[1] === $("listeningLevel").value)
      .map(([id, , kind, title]) => [id, `${kind} · ${title}`]));
    renderListening();
  }

  optionList($("listeningLevel"), levels.map(level => [level, level]), "B1");
  $("listeningLevel").addEventListener("change", selectListeningLevel);
  $("listeningTopic").addEventListener("change", renderListening);
  selectListeningLevel();

  let dictionaryPage = 0;
  const pageLength = 36;
  const lexicon = levels.flatMap(level => academyVocabulary[level].map(([term, part]) => ({ term, part, level, needle: term.toLowerCase() })));

  function renderDictionary() {
    const level = $("dictionaryLevel").value;
    const query = $("dictionarySearch").value.trim().toLowerCase();
    const results = lexicon.filter(row => (level === "all" || row.level === level) && row.needle.includes(query));
    const pageCount = Math.max(1, Math.ceil(results.length / pageLength));
    dictionaryPage = Math.min(dictionaryPage, pageCount - 1);
    const formatter = new Intl.NumberFormat("ru");
    $("dictionaryCount").textContent = results.length ? `Слов и выражений: ${formatter.format(results.length)}` : "По запросу ничего не найдено.";
    $("dictionaryEntries").replaceChildren(...results.slice(dictionaryPage * pageLength, (dictionaryPage + 1) * pageLength)
      .map(({ term, part, level }) => {
        const item = node("button", "", "dictionary-entry");
        item.type = "button";
        const name = node("strong", term);
        name.lang = "en";
        item.append(name, node("small", [level, part].filter(Boolean).join(" · ")));
        item.addEventListener("click", () => openWord(term));
        return item;
      }));
    const previous = action("←", () => { dictionaryPage--; renderDictionary(); $("dictionarySearch").focus({ preventScroll: true }); });
    const next = action("→", () => { dictionaryPage++; renderDictionary(); $("dictionarySearch").focus({ preventScroll: true }); });
    previous.setAttribute("aria-label", "Предыдущая страница словаря");
    next.setAttribute("aria-label", "Следующая страница словаря");
    previous.disabled = dictionaryPage === 0;
    next.disabled = dictionaryPage >= pageCount - 1;
    $("dictionaryPages").replaceChildren(previous, node("span", `${dictionaryPage + 1} / ${pageCount}`), next);
    $("dictionaryPages").hidden = pageCount < 2;
  }

  function resetDictionary() { dictionaryPage = 0; renderDictionary(); }
  optionList($("dictionaryLevel"), [["all", "Все уровни"], ...levels.map(level => [level, level])]);
  $("dictionaryLevel").addEventListener("change", resetDictionary);
  $("dictionarySearch").addEventListener("input", resetDictionary);
  renderDictionary();

  document.addEventListener("ielts-section-change", ({ detail }) => {
    if (detail !== "library") cancelBookLoad();
    if (detail !== "grammar") stopLessonVideo();
    if ((detail !== "grammar" && !audioSession?.owner.startsWith("listening-")) ||
      (detail !== "listening" && audioSession?.owner.startsWith("listening-"))) stopAudio();
  });
})();
