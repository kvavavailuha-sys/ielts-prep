(() => {
  const $ = id => document.getElementById(id);
  const wordPattern = /[\p{L}\p{N}]+(?:['’\p{Pd}][\p{L}\p{N}]+)*/gu;
  const draftsKey = "ielts-prep.writing-drafts.v1";
  const issues = Object.assign({}, ...writingCriteria.map(([, , codes]) => codes));
  const date = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", year: "numeric" });
  const editor = $("writingEditor");
  const text = $("writingText");
  const task = $("writingTask");
  const buy = $("writingBuy");
  const recoveryForm = $("writingRestore");
  const paymentStatus = $("writingPaymentStatus");
  const reviewStatus = $("writingStatus");
  const url = new URL(window.location.href);
  let order = url.searchParams.get("writing_checkout");
  let state;
  let loading;
  let currentResult;
  let parent = null;
  let reviewing = false;
  let reviewRequest;
  let drafts = {};
  try { drafts = JSON.parse(localStorage.getItem(draftsKey)) || {}; } catch {}

  function el(tag, value, className) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  async function api(action, body = {}, signal) {
    const response = await fetch(`api/writing/${action}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Запрос не удался. Попробуй ещё раз.");
    return data;
  }

  function focusEditor(field = text) {
    editor.scrollIntoView({ block: "start" });
    field.focus({ preventScroll: true });
  }

  function focusPlan() {
    $("writingPlan").scrollIntoView({ block: "start" });
    if (!buy.hidden) buy.focus({ preventScroll: true });
    else $("writingPlanTitle").focus({ preventScroll: true });
  }

  function updateWords() {
    const count = (text.value.match(wordPattern) || []).length;
    $("writingWords").textContent = `${count} слов · Цель 250+${!publicDemo && count < 120 ? " · Для проверки нужно от 120" : ""}`;
  }

  function showTask() {
    const row = writingTasks.find(([id]) => id === task.value);
    $("writingPrompt").textContent = row[2];
    text.value = typeof drafts[task.value] === "string" ? drafts[task.value] : "";
    updateWords();
  }

  function setParent(id) {
    parent = id;
    $("writingRevision").hidden = id === null;
    $("writingCancelRevision").hidden = id === null;
    $("writingRevision").textContent = id === null ? "" : "Исправленная версия. После проверки сравним замечания с предыдущей попыткой.";
  }

  function flagged(review) {
    return new Map(review.report.criteria.filter(row => row.issue).map(row => [row.issue, issues[row.issue]]));
  }

  function showTrends() {
    const panel = $("writingTrends");
    panel.hidden = !state.access || state.history.length < 2;
    if (panel.hidden) return;
    const recent = state.history.slice(0, 12);
    const counts = new Map();
    for (const review of recent) {
      for (const [code, label] of flagged(review)) {
        const entry = counts.get(code) || { label, count: 0 };
        entry.count++;
        counts.set(code, entry);
      }
    }
    const recurring = [...counts.values()].filter(entry => entry.count > 1).sort((a, b) => b.count - a.count).slice(0, 4);
    panel.replaceChildren(el("h3", "Повторяющиеся замечания"));
    if (!recurring.length) {
      panel.append(el("p", "В последних разборах модель пока не отметила повторяющихся ошибок.", "panel-hint"));
      return;
    }
    const list = el("ul");
    list.append(...recurring.map(({ label, count }) => el("li", `${label} · ${count} из ${recent.length}`)));
    panel.append(list);
  }

  function showComparison(review) {
    const panel = $("writingComparison");
    const earlier = state.history.find(item => item.id === review.parent);
    panel.hidden = !earlier;
    if (!earlier) return;
    const old = flagged(earlier);
    const current = flagged(review);
    panel.replaceChildren(el("h3", "Сравнение версий"));
    if (!old.size && !current.size) {
      panel.append(el("p", "У модели нет подтверждённых цитатами замечаний для сравнения."));
      return;
    }
    const list = el("ul");
    for (const [code, label] of old) {
      list.append(el("li", `${label} · ${current.has(code) ? "отмечено снова" : "в новой версии не отмечено"}`));
    }
    for (const [code, label] of current) {
      if (!old.has(code)) list.append(el("li", `${label} · новое замечание`));
    }
    panel.append(list);
  }

  function showReview(review, focus = false) {
    currentResult = review?.id;
    $("writingResult").hidden = !review;
    if (!review) return;
    const name = writingTasks.find(([id]) => id === review.task)?.[1] || "Эссе";
    $("writingResultMeta").textContent = `${name} · ${review.words} слов`;
    $("writingCriteria").replaceChildren(...writingCriteria.map(([id, name]) => {
      const row = review.report.criteria.find(item => item.id === id);
      const card = el("section", "", "writing-criterion");
      card.append(el("h3", name), el("p", row.comment));
      if (row.quote) {
        const quote = el("blockquote", row.quote);
        quote.lang = "en";
        card.append(quote, el("p", row.change));
      }
      return card;
    }));
    $("writingExercise").replaceChildren(el("h3", "Что потренировать"), el("p", review.report.exercise));
    $("writingRevise").textContent = state.access?.remaining ? "Переписать и сравнить" : "Открыть доступ для сравнения";
    showComparison(review);
    if (focus && $("writing").classList.contains("active")) {
      $("writingResult").scrollIntoView({ block: "start" });
      $("writingResultTitle").focus({ preventScroll: true });
    }
  }

  function render(next, { reset = false, focus = false } = {}) {
    state = next;
    const { offer, access, history, recovery, firstFree } = state;
    const preview = offer.payments === "preview";
    $("writingAllowance").hidden = false;
    $("writingAllowance").textContent = firstFree ? "Первый разбор бесплатно" : access?.remaining ? `Доступно проверок · ${access.remaining}` : "Бесплатный разбор использован";
    $("writingStart").textContent = firstFree ? "Начать бесплатный разбор" : access?.remaining ? "Продолжить практику" : "Посмотреть мой разбор";
    $("writingPrice").replaceChildren(new Intl.NumberFormat("en-US", { style: "currency", currency: offer.currency, maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(offer.price / 100), el("span", `за ${offer.days} дней`));
    $("writingCheckLimit").textContent = `До ${offer.limit} дополнительных проверок`;
    $("writingAccess").hidden = !access;
    $("writingAccess").textContent = access ? `${preview ? "Демо-доступ" : "Доступ"} до ${date.format(access.expires)} · осталось ${access.remaining} из ${offer.limit}` : "";
    $("writingPaymentTerms").textContent = preview ? "Предпросмотр. Оплаты в этом режиме нет." : "Один платёж. Без автопродления.";
    buy.hidden = offer.payments === "off" || Boolean(access?.remaining);
    buy.textContent = order && order !== "cancelled" ? "Проверить статус оплаты" : preview ? "Включить демо-доступ" : offer.payments === "test" ? "Открыть тестовую оплату" : "Открыть доступ";
    if (offer.payments === "off") paymentStatus.textContent = "Оплата пока недоступна. Первый разбор можно попробовать бесплатно.";
    $("writingRecoveryOwn").hidden = !recovery;
    $("writingCode").value = recovery || "";
    const entries = history.map(review => {
      const name = writingTasks.find(([id]) => id === review.task)?.[1] || "Эссе";
      const button = el("button", `${name} · ${date.format(review.created)}${review.parent ? " · исправленная версия" : ""}`, "btn subtle");
      button.type = "button";
      button.addEventListener("click", () => showReview(review, true));
      return button;
    });
    $("writingHistory").hidden = !entries.length;
    $("writingHistoryItems").replaceChildren(...entries);
    const selected = next.selected ?? (reset ? undefined : currentResult);
    showReview(history.find(row => row.id === selected) || history[0], focus);
    showTrends();
  }

  function clearOrder() {
    url.searchParams.delete("writing_checkout");
    history.replaceState(history.state, "", `${url.pathname}${url.search}#writing`);
    order = null;
  }

  async function confirmOrder() {
    paymentStatus.textContent = "Проверяю оплату…";
    try {
      const result = await api("payment", { id: order });
      if (result.confirmed) clearOrder();
      render(result);
      const successful = result.offer.payments === "test" ? "Тестовая оплата подтверждена. Демо-доступ открыт." : "Оплата подтверждена. Доступ открыт.";
      paymentStatus.textContent = result.confirmed ? successful : "Оплата ещё обрабатывается. Проверь статус чуть позже.";
    } catch (error) {
      paymentStatus.textContent = error.message;
      buy.hidden = false;
      buy.textContent = "Проверить статус оплаты";
    }
  }

  function load() {
    if (loading) return loading;
    loading = api("status").then(async result => {
      render(result);
      if (order === "cancelled") {
        clearOrder();
        paymentStatus.textContent = "Оплата отменена. Твои разборы остались в истории.";
      } else if (order) await confirmOrder();
      return state;
    }).finally(() => { loading = undefined; });
    return loading;
  }

  for (const [id, name] of writingTasks) {
    const option = el("option", name);
    option.value = id;
    task.append(option);
  }
  task.addEventListener("change", () => { setParent(null); showTask(); });
  showTask();
  text.addEventListener("input", () => {
    drafts[task.value] = text.value;
    try { localStorage.setItem(draftsKey, JSON.stringify(drafts)); } catch {}
    updateWords();
  });

  $("writingExampleButton").addEventListener("click", event => {
    const example = $("writingExample");
    example.hidden = !example.hidden;
    event.currentTarget.setAttribute("aria-expanded", String(!example.hidden));
    event.currentTarget.textContent = example.hidden ? "Посмотреть пример" : "Скрыть пример";
  });
  $("openWriting").addEventListener("click", () => {
    openSection("writing");
    $("writingStart").focus();
  });
  $("writingPlanLink").addEventListener("click", focusPlan);
  $("openWritingPlus").addEventListener("click", () => {
    openSection("writing");
    focusPlan();
  });

  if (publicDemo) {
    $("writingPrice").replaceChildren("$9", el("span", "за 30 дней"));
    $("writingCheckLimit").textContent = "Первый разбор бесплатно, затем до 12 дополнительных проверок";
    $("writingPaymentStatus").textContent = "Предпросмотр тарифа. Покупка и индивидуальные разборы будут доступны после запуска сервера.";
    $("writingRecovery").hidden = true;
    $("writingSelfCheck").hidden = false;
    $("writingIntro").textContent = "Напиши эссе и пройдись по четырём критериям самопроверки. Черновик сохранится в этом браузере.";
    $("writingSteps").children[1].textContent = "Проверь структуру и аргументы";
    $("writingSteps").children[2].textContent = "Перечитай и исправь текст";
    $("writingCrosslinkHint").textContent = "Потренируй IELTS Writing Task 2 с заданиями и чек-листом.";
    $("openWriting").textContent = "Открыть практику эссе →";
    $("writingStart").textContent = "Начать эссе";
    $("writingSubmit").textContent = "Показать самопроверку";
    $("writingPrivacy").textContent = "Самопроверка доступна в демо. Индивидуальный ИИ-разбор работает в полной версии.";
    $("writingStart").addEventListener("click", event => {
      event.preventDefault();
      focusEditor();
    });
    editor.addEventListener("submit", event => {
      event.preventDefault();
      const count = (text.value.match(wordPattern) || []).length;
      const target = 250;
      $("writingSelfCheckResult").textContent = `Слов в эссе: ${count}. ${count < target ? `До ориентира в ${target} слов осталось ${target - count}.` : `Ориентир в ${target} слов достигнут.`}`;
      $("writingSelfCheck").scrollIntoView({ block: "start" });
      $("writingSelfCheckTitle").focus({ preventScroll: true });
    });
    if (url.hash === "#writing" || url.hash === "#writing-plus") openSection("writing");
    if (url.hash === "#writing-plus") requestAnimationFrame(focusPlan);
    return;
  }

  editor.addEventListener("submit", async event => {
    event.preventDefault();
    if (reviewing) return;
    const submit = $("writingSubmit");
    reviewing = true;
    const controller = new AbortController();
    reviewRequest = controller;
    submit.disabled = true;
    $("writingStop").hidden = false;
    task.disabled = true;
    text.readOnly = true;
    reviewStatus.textContent = "Проверяю эссе… Это может занять пару минут.";
    try {
      const account = state || await load();
      if (!account.firstFree && !account.access?.remaining) {
        reviewStatus.textContent = "Твой бесплатный разбор уже в истории. Для нового разбора нужен Writing Plus.";
        focusPlan();
        return;
      }
      const result = await api("review", { task: task.value, text: text.value, parent }, controller.signal);
      render(result, { focus: true });
      setParent(null);
      reviewStatus.textContent = result.unchanged ? "Этот текст уже разобран. Дополнительная проверка не списана." : "Разбор готов.";
    } catch (error) {
      reviewStatus.textContent = controller.signal.aborted ? "Проверка отменена. Черновик остался в браузере." : error.message;
    } finally {
      reviewing = false;
      reviewRequest = undefined;
      submit.disabled = false;
      $("writingStop").hidden = true;
      task.disabled = false;
      text.readOnly = false;
    }
  });
  $("writingStop").addEventListener("click", () => reviewRequest?.abort());

  $("writingRevise").addEventListener("click", () => {
    if (!state.access?.remaining) { focusPlan(); return; }
    const review = state.history.find(row => row.id === currentResult);
    if (!review) return;
    task.value = review.task;
    showTask();
    setParent(review.id);
    focusEditor();
  });
  $("writingCancelRevision").addEventListener("click", () => setParent(null));

  buy.addEventListener("click", async () => {
    buy.disabled = true;
    try {
      if (order) await confirmOrder();
      else if (state.offer.payments === "preview") {
        render(await api("preview"));
        paymentStatus.textContent = "Демо-доступ открыт. Можно проверить платные функции без оплаты.";
      } else {
        paymentStatus.textContent = "Открываю страницу оплаты…";
        const checkout = await api("checkout");
        window.location.assign(checkout.url);
      }
    } catch (error) {
      paymentStatus.textContent = error.message;
    } finally { buy.disabled = false; }
  });

  recoveryForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (reviewing || loading) return;
    const button = recoveryForm.querySelector("button");
    button.disabled = true;
    try {
      const code = $("writingRestoreCode");
      render(await api("restore", { code: code.value }), { reset: true });
      code.value = "";
      setParent(null);
      $("writingRecoveryStatus").textContent = "Доступ и история восстановлены.";
    } catch (error) {
      $("writingRecoveryStatus").textContent = error.message;
    } finally { button.disabled = false; }
  });

  $("writingCopyCode").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("writingCode").value);
      $("writingRecoveryStatus").textContent = "Код скопирован.";
    } catch {
      $("writingCode").select();
      $("writingRecoveryStatus").textContent = "Код выделен. Скопируй его вручную.";
    }
  });

  $("writingStart").addEventListener("click", event => {
    event.preventDefault();
    if (state && !state.firstFree && !state.access?.remaining && state.history.length) showReview(state.history[0], true);
    else focusEditor();
  });
  document.addEventListener("ielts-section-change", ({ detail }) => {
    if (detail === "writing" && !reviewing) load().catch(error => { reviewStatus.textContent = error.message; });
  });
  if (order || url.hash === "#writing" || url.hash === "#writing-plus") openSection("writing");
  if (url.hash === "#writing-plus") requestAnimationFrame(focusPlan);
})();
