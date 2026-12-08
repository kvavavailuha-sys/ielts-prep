(() => {
  const key = "ielts-prep.theme";
  const preferred = window.matchMedia("(prefers-color-scheme: dark)");
  let mode;
  try {
    mode = localStorage.getItem(key);
  } catch {
    // The control also works with session-only settings.
  }
  if (mode !== "dark" && mode !== "light") mode = undefined;
  const theme = () => mode || (preferred.matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme();

  window.addEventListener("DOMContentLoaded", () => {
    const toggle = document.getElementById("themeToggle");
    const menu = document.getElementById("studyMenu");
    const open = document.getElementById("openStudyMenu");
    const close = document.getElementById("closeStudyMenu");
    let exitTimer;

    function paintTheme() {
      const current = theme();
      document.documentElement.dataset.theme = current;
      document.getElementById("themeIcon").textContent = current === "dark" ? "☀" : "☾";
      const name = current === "dark" ? "Включить светлую тему" : "Включить тёмную тему";
      toggle.setAttribute("aria-label", name);
      toggle.title = name;
    }

    toggle.addEventListener("click", () => {
      mode = theme() === "dark" ? "light" : "dark";
      try { localStorage.setItem(key, mode); } catch {}
      paintTheme();
    });
    preferred.addEventListener("change", paintTheme);
    window.addEventListener("storage", event => {
      if (event.key !== key) return;
      mode = ["dark", "light"].includes(event.newValue) ? event.newValue : undefined;
      paintTheme();
    });
    paintTheme();

    function closeMenu(destination) {
      if (!menu.open) return;
      clearTimeout(exitTimer);
      const finish = () => {
        menu.close();
        menu.classList.remove("drawer-closing");
        open.setAttribute("aria-expanded", "false");
        if (destination) {
          window.scrollTo(0, 0);
          const heading = document.querySelector(`#${destination} h1`);
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        } else {
          open.focus();
        }
      };
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
      else {
        menu.classList.add("drawer-closing");
        exitTimer = setTimeout(finish, 180);
      }
    }

    open.setAttribute("aria-expanded", "false");
    open.addEventListener("click", () => {
      if (menu.open) return;
      const focusPlayer = document.getElementById("focusPlayer");
      const streak = document.getElementById("studyStreak");
      focusPlayer.open = false;
      streak.open = false;
      menu.showModal();
      open.setAttribute("aria-expanded", "true");
      close.focus();
    });
    close.addEventListener("click", () => closeMenu());
    menu.addEventListener("cancel", event => {
      event.preventDefault();
      closeMenu();
    });
    menu.addEventListener("click", event => {
      const item = event.target.closest("[data-study]");
      if (item) {
        const section = item.dataset.study;
        if (item.dataset.grammarGroup !== undefined) {
          const selection = document.getElementById("grammarGroup");
          selection.value = item.dataset.grammarGroup;
          selection.dispatchEvent(new Event("change"));
        }
        openSection(section);
        closeMenu(section);
      } else if (event.target === menu && event.clientX > menu.getBoundingClientRect().right) {
        closeMenu();
      }
    });
    document.addEventListener("ielts-section-change", ({ detail }) => {
      menu.querySelectorAll("[data-study]").forEach(item => {
        if (item.dataset.study === detail && item.dataset.grammarGroup === undefined) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
      });
    });
  });
})();
