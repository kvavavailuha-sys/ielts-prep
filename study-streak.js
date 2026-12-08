(() => {
  const interval = 5000;
  const idleLimit = 180000;
  const slotsPerDay = 1800 / (interval / 1000);
  const prefix = "ielts-prep.activity.";
  const countLabel = document.getElementById("streakCount");
  const todayLabel = document.getElementById("streakToday");
  const progress = document.getElementById("streakProgress");
  const plural = new Intl.PluralRules("ru");
  const dayLabels = { one: "день", few: "дня", many: "дней", other: "дня" };
  const memory = new Map();
  let activeFrom = 0;
  let lastAction = 0;
  let lastTick = Date.now();

  function dayKey(date) {
    return prefix + [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
  }

  function readDay(key) {
    if (memory.has(key)) return memory.get(key);
    try {
      const slots = JSON.parse(localStorage.getItem(key));
      return Array.isArray(slots) ? slots : [];
    } catch {
      return [];
    }
  }

  function writeDay(key, slots) {
    try {
      localStorage.setItem(key, JSON.stringify(slots));
    } catch {
      memory.set(key, slots);
    }
  }

  function render(now = Date.now()) {
    const date = new Date(now);
    const todaySlots = Math.min(readDay(dayKey(date)).length, slotsPerDay);
    if (todaySlots < slotsPerDay) date.setDate(date.getDate() - 1);
    let days = 0;
    while (readDay(dayKey(date)).length >= slotsPerDay) {
      days++;
      date.setDate(date.getDate() - 1);
    }
    countLabel.textContent = `${days} ${dayLabels[plural.select(days)]}`;
    const seconds = todaySlots * (interval / 1000);
    todayLabel.textContent = `Сегодня ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} / 30:00`;
    progress.value = seconds;
  }

  function recordSlot(slot) {
    const key = dayKey(new Date(slot * interval));
    const current = readDay(key);
    if (current.length >= slotsPerDay || current.includes(slot)) return;
    writeDay(key, [...current, slot]);
  }

  function tick() {
    const now = Date.now();
    const since = lastTick;
    lastTick = now;
    if (!lastAction || !document.hasFocus() || document.hidden || now - since > 2 * interval) {
      if (now - since > 2 * interval) activeFrom = now;
      render(now);
      return;
    }

    const firstSlot = Math.max(Math.floor(since / interval), Math.ceil(activeFrom / interval));
    const endSlot = Math.floor(Math.min(now, lastAction + idleLimit) / interval);
    const update = () => {
      for (let slot = firstSlot; slot < endSlot; slot++) recordSlot(slot);
      render(now);
    };
    if (navigator.locks) {
      navigator.locks.request("ielts-practice-clock", update).catch(() => render());
    } else {
      update();
    }
  }

  function markActivity(event) {
    if (!event.isTrusted || document.hidden || !document.hasFocus()) return;
    if (event.target instanceof Element && !event.target.closest(".tab-content.active, .tabs, .placement-dialog")) return;
    const now = Date.now();
    if (!lastAction || now - lastAction >= idleLimit) activeFrom = now;
    lastAction = now;
  }

  for (const event of ["pointerdown", "keydown", "input", "wheel", "touchstart"]) {
    document.addEventListener(event, markActivity, { passive: true });
  }
  function pause() {
    activeFrom = Date.now();
    lastAction = 0;
    render();
  }
  window.addEventListener("blur", pause);
  document.addEventListener("visibilitychange", pause);
  window.addEventListener("storage", event => {
    if (event.key?.startsWith(prefix)) render();
  });
  setInterval(tick, interval);
  render();
})();
