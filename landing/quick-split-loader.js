(() => {
  "use strict";

  // The calculator is fetched only on the first sign of interest, never with the page itself.
  const script = document.currentScript;
  const host = document.querySelector("[data-quick-split]");
  if (!script || !host) return;

  const quick = (window.SplitSlateQuick ||= {});
  quick.storageKey = "split-slate:quick-split:v1";
  const base = new URL("./", script.src);
  const form = host.querySelector("[data-quick-start]");
  const input = form.querySelector("input");
  const fieldset = form.querySelector("fieldset");
  const status = form.querySelector("[data-quick-status]");
  let loading = null;
  let started = false;

  const loadFile = (tag, attributes) =>
    new Promise((resolve, reject) => {
      const element = document.createElement(tag);
      element.addEventListener("load", resolve, { once: true });
      element.addEventListener(
        "error",
        () => {
          element.remove();
          reject(new Error("Quick Split could not be loaded"));
        },
        { once: true },
      );
      Object.assign(element, attributes);
      document.head.append(element);
    });
  const loadScript = (path) => loadFile("script", { src: new URL(path, base).href });

  const load = () => {
    if (loading) return loading;
    loading = Promise.all([
      loadFile("link", {
        rel: "stylesheet",
        href: new URL("components/quick-split/styles.css", base).href,
      }),
      loadScript("utils/quick-split-math.js"),
      loadScript("components/quick-split/index.js"),
    ]).catch((error) => {
      loading = null;
      throw error;
    });
    return loading;
  };

  const preload = () => {
    // A failed preload stays quiet; submitting the form retries and reports it.
    load().catch(() => {});
  };

  const start = async (options) => {
    if (started) return;
    started = true;
    fieldset.disabled = true;
    form.setAttribute("aria-busy", "true");
    status.textContent = "Getting Quick Split ready…";
    try {
      await load();
      quick.mount(host, options);
    } catch {
      started = false;
      fieldset.disabled = false;
      form.removeAttribute("aria-busy");
      status.textContent = "Quick Split couldn’t load. Check your connection and try again.";
    }
  };

  const hasSavedSplit = () => {
    try {
      return sessionStorage.getItem(quick.storageKey) !== null;
    } catch {
      return false;
    }
  };

  const handleNearby = () => {
    if (hasSavedSplit()) start({ restore: true });
    else preload();
  };

  const observe = () => {
    if (!("IntersectionObserver" in window)) {
      if (hasSavedSplit()) handleNearby();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        handleNearby();
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(host);
  };

  form.addEventListener("focusin", preload, { once: true });
  form.addEventListener("pointerdown", preload, { once: true });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!input.value.trim()) {
      status.textContent = "Add at least one name to start.";
      input.focus();
      return;
    }
    start({ names: input.value });
  });
  form.querySelector("[data-quick-example]").addEventListener("click", () => {
    start({ example: true });
  });
  fieldset.disabled = false;

  // Wait for the page to finish loading before even looking at the section's position.
  if (document.readyState === "complete") observe();
  else window.addEventListener("load", observe, { once: true });
})();
