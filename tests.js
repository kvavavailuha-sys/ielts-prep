(() => {
  const $ = id => document.getElementById(id);
  const storageKey = "ielts-prep.tests.v1";
  const sections = ["Listening", "Reading", "Writing", "Speaking"];
  const dateFormat = new Intl.DateTimeFormat("ru", { dateStyle: "long", timeStyle: "short" });
  const wordCount = text => (text.match(/[\p{Script=Latin}]+(?:['’-][\p{Script=Latin}]+)*/gu) || []).length;
  const practiceById = new Map(IELTS_PRACTICE.map(topic => [topic[0], topic]));
  const dayHistory = $("placementHistory");
  const examBody = $("examBody");
  const intro = $("placementIntro");
  const exitDialog = $("exitDialog");
  let state = { history: [], attempt: null, practice: null, promptedFor: null };
  let storeAvailable = true;
  let selectedResult;
  let currentAudio;
  let currentRecorder;

  function readState() {
    if (!storeAvailable) return state;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      return saved && Array.isArray(saved.history) ? saved : state;
    } catch {
      return state;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      storeAvailable = false;
    }
  }

  function withLock(callback) {
    return navigator.locks
      ? navigator.locks.request(storageKey, callback)
      : Promise.resolve(callback());
  }

  function addMonth(timestamp) {
    const date = new Date(timestamp);
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + 1);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
    return date.getTime();
  }

  function node(tag, text = "", className = "") {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function button(label, action, variant = "subtle") {
    const element = node("button", label, `btn ${variant}`);
    element.type = "button";
    element.addEventListener("click", action);
    return element;
  }

  function examDefinition(attempt) {
    if (attempt.kind === "placement") {
      const form = IELTS_DIAGNOSTIC[attempt.variant];
      return {
        title: "Вступительный тест",
        bundles: [1, 2].map(index => form.topics.map(row => ({ level: row[0], exercise: row[index] }))),
        writing: form.writing,
        speaking: form.speaking,
        minutes: [12, 14, 18, 5],
        guide: "Напиши столько, сколько можешь. Для надёжного разбора развёрнутого текста желательно 80–180 слов."
      };
    }
    const [, topic, level, listening, reading, writing, speaking] = practiceById.get(attempt.topic);
    const index = IELTS_LEVELS.indexOf(level);
    return {
      title: `${level} · ${topic}`,
      bundles: [[{ level, exercise: listening }], [{ level, exercise: reading }]],
      writing,
      speaking,
      minutes: [3 + Math.floor(index / 2), 4 + Math.floor(index / 2), 6 + index * 2, 3],
      guide: ["Ориентир 25–40 слов.", "Ориентир 40–65 слов.", "Ориентир 65–100 слов.",
        "Ориентир 100–150 слов.", "Ориентир 130–180 слов.", "Ориентир 150–220 слов."][index]
    };
  }

  function lastPlacement() {
    return state.history.at(-1);
  }

  function placementReady(now = Date.now()) {
    return !lastPlacement() || now >= lastPlacement().nextAt;
  }

  function offerPlacement() {
    if (publicDemo) return;
    const cycle = lastPlacement()?.nextAt ?? "initial";
    const openingWriting = document.readyState === "loading" && (["#writing", "#writing-plus"].includes(location.hash) || new URLSearchParams(location.search).has("writing_checkout"));
    if (openingWriting || $("writing").classList.contains("active")) return;
    if (state.attempt || !placementReady() || state.promptedFor === cycle || intro.open || exitDialog.open) return;
    state.promptedFor = cycle;
    saveState();
    if (lastPlacement()) {
      $("placementIntroTitle").textContent = "Доступен повторный тест";
      $("placementIntroText").textContent = "Прошёл календарный месяц. Пройди следующий вариант, чтобы сравнить результат с предыдущей попыткой.";
    }
    intro.showModal();
  }

  function updatePlacementStatus() {
    const last = lastPlacement();
    const ready = placementReady();
    $("placementStart").disabled = !ready;
    $("placementStart").textContent = last ? "Открыть повторный тест" : "Открыть вступительный тест";
    $("placementStatus").textContent = ready
      ? last ? "Новый вариант доступен." : "49 минут · четыре секции"
      : `Следующая попытка откроется ${dateFormat.format(last.nextAt)}.`;
  }

  function updateTopics() {
    const level = $("testLevel").value;
    $("testTopic").replaceChildren(...IELTS_PRACTICE.filter(row => row[2] === level).map(([id, label]) => {
      const option = node("option", label);
      option.value = id;
      return option;
    }));
    updateDuration();
  }

  function updateDuration() {
    const minutes = examDefinition({ kind: "practice", topic: $("testTopic").value }).minutes;
    $("practiceDuration").textContent = `${minutes.reduce((sum, item) => sum + item, 0)} мин · четыре секции`;
  }

  async function startExam(kind) {
    try {
      await withLock(() => {
        state = readState();
        if (!state.attempt) {
          if (kind === "placement" && !placementReady()) return;
          if (kind === "placement") state.promptedFor = lastPlacement()?.nextAt ?? "initial";
          state.attempt = {
            id: crypto.randomUUID(),
            kind,
            topic: $("testTopic").value,
            variant: state.history.length % IELTS_DIAGNOSTIC.length,
            part: 0,
            deadline: null,
            answers: [{}, {}, "", ""],
            played: {},
            oral: false
          };
          selectedResult = undefined;
          saveState();
        }
        if (intro.open) intro.close();
        openSection("tests");
        render();
        $("sectionTitle").focus();
      });
    } catch (error) {
      $("placementStatus").textContent = "Не удалось открыть тест. Обнови страницу и попробуй ещё раз.";
      console.error(error);
    }
  }

  function stopMedia() {
    if (currentAudio) {
      currentAudio = undefined;
      window.speechSynthesis.cancel();
    }
    if (currentRecorder) {
      const recorder = currentRecorder;
      currentRecorder = undefined;
      recorder.abort();
    }
  }

  function countdown(now = Date.now()) {
    const attempt = state.attempt;
    if (!attempt) return;
    const limit = examDefinition(attempt).minutes[attempt.part] * 60;
    const remaining = attempt.deadline ? Math.max(0, Math.ceil((attempt.deadline - now) / 1000)) : limit;
    const clock = $("sectionClock");
    clock.textContent = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;
    clock.classList.toggle("clock-low", Boolean(attempt.deadline) && remaining < 60);
    if (remaining === 0) advance(true).catch(console.error);
  }

  function canEdit(attempt) {
    return state.attempt === attempt && attempt.deadline && Date.now() < attempt.deadline;
  }

  function listen(attempt, text, index, control, status) {
    if (!canEdit(attempt) || (attempt.kind === "placement" && attempt.played[index])) return;
    if (currentAudio) window.speechSynthesis.cancel();
    const audio = new SpeechSynthesisUtterance(text);
    currentAudio = audio;
    audio.lang = "en-GB";
    audio.rate = 0.91;
    audio.voice = window.speechSynthesis.getVoices().find(voice => voice.localService && voice.lang === "en-GB") || null;
    const controls = [...examBody.querySelectorAll("[data-audio]")];
    controls.forEach(item => { item.disabled = true; });
    status.textContent = "Запускаю аудио…";
    audio.onstart = () => {
      if (currentAudio !== audio || !canEdit(attempt)) return;
      attempt.played[index] = true;
      saveState();
      status.textContent = "Воспроизводится…";
    };
    audio.onend = audio.onerror = event => {
      if (currentAudio !== audio) return;
      currentAudio = undefined;
      controls.forEach(item => {
        item.disabled = attempt.kind === "placement" && Boolean(attempt.played[item.dataset.audio]);
      });
      status.textContent = event.type === "error" ? "Ошибка воспроизведения. Проверь голос английского в браузере."
        : attempt.kind === "placement" ? "Аудио прослушано" : "Можно прослушать ещё раз";
      control.textContent = attempt.played[index] && attempt.kind === "placement" ? "Прослушано" : "▶ Слушать";
    };
    document.dispatchEvent(new Event("ielts-focus-pause"));
    window.speechSynthesis.speak(audio);
  }

  function objectiveTasks(attempt, groups) {
    const list = node("div", "", "exam-bundles");
    let questionNo = 0;
    groups.forEach(({ level, exercise }, groupIndex) => {
      const group = node("article", "", "exam-bundle");
      const [text, ...questions] = exercise;
      group.append(node("h3", groups.length > 1 ? `Часть ${groupIndex + 1} · ${level}` : "Задание"));
      if (attempt.part === 0) {
        const audioReady = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
        const played = attempt.kind === "placement" && attempt.played[groupIndex];
        const status = node("span", audioReady ? "" : "Озвучивание недоступно в этом браузере.", "panel-hint");
        status.setAttribute("role", "status");
        const play = button(played ? "Прослушано" : "▶ Слушать", () => listen(attempt, text, groupIndex, play, status));
        play.dataset.audio = groupIndex;
        play.disabled = played || !audioReady;
        const audioControls = node("div", "", "test-actions audio-controls");
        audioControls.append(play, status);
        group.append(audioControls);
      } else {
        const passage = node("p", text, "test-passage");
        passage.lang = "en";
        group.append(passage);
      }
      questions.forEach(([question, ...choices], index) => {
        const n = questionNo++;
        const key = `${groupIndex}:${index}`;
        const fieldset = node("fieldset", "", "test-question");
        fieldset.lang = "en";
        fieldset.append(node("legend", `${n + 1}. ${question}`));
        const hash = [...question].reduce((value, character) => (Math.imul(value, 31) + character.charCodeAt(0)) | 0, n + 1);
        const rotation = (hash >>> 0) % choices.length;
        choices.forEach((_, order) => {
          const answerIndex = (order + rotation) % choices.length;
          const label = node("label", "", "test-option");
          const input = node("input");
          input.type = "radio";
          input.name = `question-${key}`;
          input.value = String(answerIndex);
          input.checked = attempt.answers[attempt.part][key] === answerIndex;
          input.addEventListener("change", () => {
            if (!canEdit(attempt)) return;
            attempt.answers[attempt.part][key] = answerIndex;
            saveState();
          });
          label.append(input, node("span", choices[answerIndex]));
          fieldset.append(label);
        });
        group.append(fieldset);
      });
      list.append(group);
    });
    return list;
  }

  function speakingControls(attempt, textarea) {
    const bar = node("div", "", "test-actions audio-controls");
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const status = node("span", Recognition ? "" : "Диктовка недоступна в этом браузере.", "panel-hint");
    status.setAttribute("role", "status");
    const start = button("Диктовать ответ", () => {
      if (currentRecorder) {
        currentRecorder.stop();
        return;
      }
      if (!canEdit(attempt)) return;
      try {
        const recorder = new Recognition();
        recorder.lang = "en-GB";
        recorder.continuous = true;
        const hadWrittenText = Boolean(textarea.value.trim()) && !attempt.oral;
        recorder.onresult = event => {
          if (currentRecorder !== recorder || !canEdit(attempt)) return;
          const lines = [];
          for (let index = event.resultIndex; index < event.results.length; index++) {
            if (event.results[index].isFinal) lines.push(event.results[index][0].transcript.trim());
          }
          if (!lines.length) return;
          textarea.value = [textarea.value.trim(), ...lines].filter(Boolean).join(" ").slice(0, textarea.maxLength);
          attempt.answers[3] = textarea.value;
          attempt.oral = !hadWrittenText;
          saveState();
        };
        recorder.onend = () => {
          if (currentRecorder !== recorder) return;
          currentRecorder = undefined;
          textarea.readOnly = false;
          start.textContent = "Диктовать ответ";
          if (status.textContent === "Слушаю…") status.textContent = "Диктовка завершена.";
        };
        recorder.onerror = () => { status.textContent = "Не удалось распознать речь. Проверь доступ к микрофону."; };
        document.dispatchEvent(new Event("ielts-focus-pause"));
        recorder.start();
        currentRecorder = recorder;
        textarea.readOnly = true;
        start.textContent = "Остановить диктовку";
        status.textContent = "Слушаю…";
      } catch {
        status.textContent = "Не удалось запустить диктовку.";
      }
    });
    start.disabled = !Recognition;
    bar.append(start, status);
    return bar;
  }

  function openTask(attempt, definition) {
    const speaking = attempt.part === 3;
    const form = node("div", "", "open-task");
    const question = node("p", speaking ? definition.speaking : definition.writing, "test-passage");
    question.lang = "en";
    const guidance = speaking
      ? "Диктовка заполняет расшифровку. Можно напечатать ответ для репетиции. Разбор оценивает текст, произношение остаётся без оценки."
      : definition.guide;
    const textarea = node("textarea");
    textarea.lang = "en";
    textarea.maxLength = 4200;
    textarea.value = attempt.answers[attempt.part];
    textarea.setAttribute("aria-label", "Ответ на английском");
    textarea.placeholder = speaking ? "Здесь появится расшифровка или печатный ответ…" : "Напиши ответ на английском…";
    const count = node("p", `${wordCount(textarea.value)} · слов в ответе`, "panel-hint");
    textarea.addEventListener("input", () => {
      if (!canEdit(attempt)) return;
      attempt.answers[attempt.part] = textarea.value;
      if (speaking) attempt.oral = false;
      count.textContent = `${wordCount(textarea.value)} · слов в ответе`;
      saveState();
    });
    form.append(question, node("p", guidance, "panel-hint"), textarea);
    if (speaking) form.append(speakingControls(attempt, textarea));
    else form.append(count);
    return form;
  }

  function renderExam(attempt) {
    const definition = examDefinition(attempt);
    const { part, deadline } = attempt;
    $("examTitle").textContent = definition.title;
    $("sectionTitle").textContent = sections[part];
    $("examSteps").replaceChildren(...sections.map((section, index) => {
      const step = node("li", section, index < part ? "step-complete" : "");
      if (index === part) step.setAttribute("aria-current", "step");
      return step;
    }));
    $("advanceExam").textContent = deadline ? part === 3 ? "Завершить тест" : "Завершить секцию" : `Начать ${sections[part]}`;
    if (!deadline) {
      const modes = [
        `Прослушай аудио и выбери ответы. ${attempt.kind === "placement" ? "Каждый фрагмент можно включить один раз." : "Аудио можно повторять."}`,
        "Прочитай текст и выбери ответы на вопросы.",
        "Напиши ответ на английском. Разбор появится после завершения теста.",
        "Ответь вслух с диктовкой или напечатай ответ для репетиции."
      ];
      examBody.replaceChildren(node("p", modes[part], "exam-ready"),
        node("p", "Таймер начнётся после нажатия кнопки. Когда время закончится, ответы секции сохранятся.", "panel-hint"));
    } else {
      examBody.replaceChildren(part < 2 ? objectiveTasks(attempt, definition.bundles[part]) : openTask(attempt, definition));
    }
    countdown();
  }

  function scoreObjective(groups, answers, played) {
    return groups.map(({ level, exercise }, group) => {
      const items = exercise.slice(1).map(([question, ...choices], index) => {
        const answer = answers[`${group}:${index}`];
        return { question, correct: choices[0], chosen: choices[answer] ?? null, point: answer === 0 && (!played || Boolean(played[group])) };
      });
      return { level, items, total: items.length, answered: items.filter(item => item.chosen !== null).length,
        correct: items.filter(item => item.point).length, heard: !played || Boolean(played[group]) };
    });
  }

  function indicateLevel(groups) {
    let level;
    for (const group of groups) {
      if (!group.heard || group.answered < group.total) {
        return { level, limited: true };
      }
      if (group.correct / group.total < 2 / 3) break;
      level = group.level;
    }
    const higherPass = groups.slice(level ? IELTS_LEVELS.indexOf(level) + 2 : 1)
      .some(group => group.heard && group.answered === group.total && group.correct / group.total >= 2 / 3);
    return { level, limited: higherPass };
  }

  function sumScores(groups) {
    return groups.reduce((sum, group) => ({
      correct: sum.correct + group.correct, total: sum.total + group.total
    }), { correct: 0, total: 0 });
  }

  function placementGuidance(result) {
    const estimates = [indicateLevel(result.listening), indicateLevel(result.reading)];
    if (estimates.some(row => !row.level || row.limited)) {
      return "Единый ориентир пока не подтверждён. Посмотри результаты по отдельным навыкам и уровням.";
    }
    const writing = result.report?.writing?.level;
    if (!IELTS_LEVELS.includes(writing)) {
      return publicDemo ? "В демо доступны результаты по Listening и Reading. Общий уровень не рассчитывается."
        : "Для общего ориентира пока мало данных по Writing. Баллы за Listening и Reading доступны ниже.";
    }
    const minimum = Math.min(...[writing, ...estimates.map(row => row.level)].map(level => IELTS_LEVELS.indexOf(level)));
    return `Для тренировки начни с ${IELTS_LEVELS[minimum]}. Ориентир основан на Listening, Reading и Writing. Уровень устной речи отдельно не определён.`;
  }

  function renderObjective(label, groups, placement, transcriptText) {
    const score = sumScores(groups);
    const panel = node("div", "", "result-skill");
    panel.append(node("h3", label), node("strong", `${score.correct} / ${score.total}`, "skill-score"));
    if (placement) {
      const estimate = indicateLevel(groups);
      panel.append(node("p", estimate.level ? `По этим заданиям: ${estimate.level}${estimate.limited ? " · неполный или неровный профиль" : ""}`
        : estimate.limited ? "Мало данных для ориентира" : "A1 по этой секции пока не подтверждён", "panel-hint"));
      const breakdown = node("ul", "", "level-breakdown");
      for (const group of groups) {
        const row = node("li");
        const bar = node("progress");
        bar.max = group.total;
        bar.value = group.correct;
        bar.setAttribute("aria-label", `${label}, ${group.level}`);
        row.append(node("span", group.level), bar, node("span", `${group.correct}/${group.total}`));
        breakdown.append(row);
      }
      panel.append(breakdown);
    } else {
      const explanations = node("details", "", "test-answers");
      explanations.append(node("summary", "Ответы на вопросы"));
      if (transcriptText) {
        const transcript = node("p", transcriptText, "test-passage");
        transcript.lang = "en";
        explanations.append(transcript);
      }
      for (const item of groups[0].items) {
        const row = node("div", "", "answer-row");
        const question = node("p", item.question);
        question.lang = "en";
        row.append(question, node("p", item.point ? `Верно: ${item.correct}` :
          `Твой ответ: ${item.chosen ?? "пропуск"}. Правильный ответ: ${item.correct}.`, "panel-hint"));
        explanations.append(row);
      }
      panel.append(explanations);
    }
    return panel;
  }

  function renderSkill(result, key) {
    const writing = key === "writing";
    const panel = node("div", "", "result-skill");
    panel.append(node("h3", writing ? "Writing" : "Speaking · по тексту"));
    const row = result.report?.[key];
    const count = result[key + "Words"];
    if (row && row.level !== "insufficient") {
      const assessment = writing ? `${row.level} по этому ответу` : `Язык ответа: ориентир ${row.level}`;
      panel.append(node("strong", assessment, "skill-score"), node("p", row.evidence), node("p", row.nextStep, "panel-hint"));
    } else {
      const minimum = writing ? 15 : 10;
      const waiting = result.pendingAt && Date.now() - result.pendingAt < 125000;
      const message = publicDemo ? "Практика пройдена. Оценка ответа доступна в полной версии." : count < minimum ? "Мало текста для оценки." : row?.evidence || result.gradeError ||
        (waiting ? "Локальная модель оценивает ответ…" : "Разбор модели недоступен для этой попытки.");
      panel.append(node("p", message, waiting && !row && !result.gradeError && count >= minimum
        ? "panel-hint grade-pending" : "panel-hint"));
    }
    if (!writing) panel.append(node("p", result.oral
      ? "Разбор расшифровки. Произношение и беглость не оценивались."
      : "Текстовая репетиция. Навык устной речи не измерялся.", "panel-hint"));
    return panel;
  }

  function renderResult(result) {
    const target = $("testResults");
    target.hidden = !result;
    target.replaceChildren();
    if (!result) return;
    const placement = result.kind === "placement";
    const cards = node("div", "", "result-skills");
    const transcript = placement ? "" : practiceById.get(result.topic)?.[3][0];
    cards.append(renderObjective("Listening", result.listening, placement, transcript), renderObjective("Reading", result.reading, placement),
      renderSkill(result, "writing"), renderSkill(result, "speaking"));
    target.append(node("h2", placement ? "Результат вступительного теста" : `Результат · ${result.title}`));
    if (placement) target.append(node("p", placementGuidance(result), "test-guidance"),
      node("p", "Баллы разных вариантов сравниваются как результат этих заданий. Варианты не калиброваны по официальной шкале IELTS.", "panel-hint"));
    target.append(cards);
  }

  function renderCatalog() {
    updatePlacementStatus();
    dayHistory.replaceChildren();
    if (state.history.length) {
      dayHistory.append(node("h3", "История попыток"));
      const ordered = [...state.history].reverse();
      ordered.forEach((row, index) => {
        const listening = sumScores(row.listening);
        const reading = sumScores(row.reading);
        const previous = ordered[index + 1];
        const item = node("div", "", "history-row");
        item.append(node("time", dateFormat.format(row.completedAt)),
          node("p", `Listening ${listening.correct}/${listening.total} · Reading ${reading.correct}/${reading.total}`));
        if (previous) {
          const change = listening.correct + reading.correct - sumScores(previous.listening).correct - sumScores(previous.reading).correct;
          item.append(node("p", `Изменение к прошлой попытке: ${change > 0 ? "+" : ""}${change} правильных ответов`));
        }
        item.append(button("Показать результат", () => {
          selectedResult = row.id;
          renderResult(row);
          $("testResults").scrollIntoView({ block: "start" });
        }));
        dayHistory.append(item);
      });
    }
    renderResult(visibleResult());
  }

  function visibleResult() {
    return state.history.find(row => row.id === selectedResult) || state.practice || lastPlacement();
  }

  function render() {
    $("testSession").hidden = !state.attempt;
    $("testCatalog").hidden = Boolean(state.attempt);
    if (state.attempt) renderExam(state.attempt);
    else renderCatalog();
  }

  function completeExam(attempt) {
    const definition = examDefinition(attempt);
    const completedAt = Date.now();
    const writingWords = wordCount(attempt.answers[2]);
    const speakingWords = wordCount(attempt.answers[3]);
    const samples = {};
    if (writingWords >= 15) samples.writing = { prompt: definition.writing, answer: attempt.answers[2] };
    if (speakingWords >= 10) samples.speaking = { prompt: definition.speaking, answer: attempt.answers[3] };
    const result = {
      id: attempt.id, kind: attempt.kind, topic: attempt.topic, title: definition.title, completedAt,
      nextAt: addMonth(completedAt),
      listening: scoreObjective(definition.bundles[0], attempt.answers[0], attempt.played),
      reading: scoreObjective(definition.bundles[1], attempt.answers[1]),
      writingWords, speakingWords, oral: attempt.oral,
      pendingAt: !publicDemo && Object.keys(samples).length ? completedAt : null
    };
    if (attempt.kind === "placement") state.history.push(result);
    else state.practice = result;
    state.attempt = null;
    selectedResult = result.id;
    saveState();
    render();
    return { result, samples };
  }

  async function loadAssessment({ result, samples }) {
    if (!result.pendingAt) return;
    let report;
    let gradeError;
    try {
      report = await postJson("/api/assessment", samples);
    } catch (error) {
      gradeError = error.message;
    }
    await withLock(() => {
      state = readState();
      const saved = state.history.find(row => row.id === result.id) ||
        (state.practice?.id === result.id ? state.practice : null);
      if (!saved) return;
      saved.pendingAt = null;
      saved.report = report;
      saved.gradeError = gradeError;
      saveState();
      if (!state.attempt) renderCatalog();
    });
  }

  let advancing = false;
  async function advance(expired = false) {
    if (advancing || !state.attempt) return;
    advancing = true;
    const current = state.attempt;
    $("advanceExam").disabled = true;
    try {
      const completed = await withLock(() => {
        state = readState();
        const attempt = state.attempt;
        if (!attempt || attempt.id !== current.id || attempt.part !== current.part || attempt.deadline !== current.deadline) return;
        if (!attempt.deadline) {
          attempt.deadline = Date.now() + examDefinition(attempt).minutes[attempt.part] * 60000;
        } else {
          stopMedia();
          if (attempt.part === 3) return completeExam(attempt);
          attempt.part++;
          attempt.deadline = null;
        }
        saveState();
        renderExam(attempt);
        $("examMessage").textContent = expired ? "Время секции вышло. Ответы сохранены." : "";
        return null;
      });
      if (completed) loadAssessment(completed).catch(console.error);
    } finally {
      advancing = false;
      $("advanceExam").disabled = false;
      if (state.attempt && $("tests").classList.contains("active")) $("sectionTitle").focus();
    }
  }

  $("testLevel").replaceChildren(...IELTS_LEVELS.map(level => node("option", level)));
  $("testLevel").value = "B1";
  $("testLevel").addEventListener("change", updateTopics);
  $("testTopic").addEventListener("change", updateDuration);
  $("practiceForm").addEventListener("submit", event => {
    event.preventDefault();
    startExam("practice");
  });
  $("introStart").addEventListener("click", () => startExam("placement"));
  $("placementStart").addEventListener("click", () => startExam("placement"));
  $("advanceExam").addEventListener("click", () => advance().catch(console.error));
  $("exitExam").addEventListener("click", () => {
    $("exitDialogText").textContent = "Ответы этой незавершённой попытки будут удалены. Завершённые результаты останутся в истории.";
    exitDialog.showModal();
  });
  $("confirmExit").addEventListener("click", () => {
    const id = state.attempt?.id;
    withLock(() => {
      state = readState();
      if (state.attempt?.id === id) {
        stopMedia();
        state.attempt = null;
        saveState();
      }
      exitDialog.close();
      render();
    }).catch(console.error);
  });

  window.addEventListener("storage", event => {
    if (event.key !== storageKey) return;
    const previous = state.attempt;
    state = readState();
    if (previous) stopMedia();
    render();
  });
  state = readState();
  updateTopics();
  render();
  if (state.attempt) openSection("tests");
  offerPlacement();
  setInterval(() => {
    countdown();
    if (!state.attempt) {
      updatePlacementStatus();
      offerPlacement();
      const result = visibleResult();
      if (result?.pendingAt && Date.now() - result.pendingAt >= 125000 && $("testResults").querySelector(".grade-pending")) {
        renderResult(result);
      }
    }
  }, 1000);
})();
