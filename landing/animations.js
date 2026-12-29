(() => {
  "use strict";

  const root = document.documentElement;
  const motionButton = document.querySelector(".motion-toggle");
  const motionLabel = document.querySelector(".motion-label");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const desktopStory = window.matchMedia("(min-width: 56.001rem) and (min-height: 42rem)");
  const story = document.querySelector(".story-section");
  const chapters = [...document.querySelectorAll("[data-chapter]")];
  const heroScene = document.querySelector(".hero-scene");
  const sceneParallax = document.querySelector(".scene-parallax");
  const progressBar = document.querySelector(".reading-progress");
  const revealAnimations = new Set();
  let manuallyPaused = false;
  let frame = 0;
  let heroVisible = false;
  let pointerX = 0;
  let pointerY = 0;

  const motionOff = () => manuallyPaused || reducedMotion.matches;
  const canAnimate = () => !motionOff() && !document.hidden;

  const renderPage = () => {
    frame = 0;
    if (document.hidden) return;

    const scrollable = Math.max(root.scrollHeight - window.innerHeight, 1);
    const readingProgress = Math.min(Math.max(window.scrollY / scrollable, 0), 1);
    progressBar.style.transform = `scaleX(${readingProgress})`;

    if (desktopStory.matches) {
      const trigger = window.innerHeight * 0.56;
      let stage = "1";
      chapters.forEach((chapter) => {
        if (chapter.getBoundingClientRect().top <= trigger) stage = chapter.dataset.chapter;
      });
      story.dataset.stage = stage;
    } else {
      story.dataset.stage = "3";
    }

    if (heroVisible && canAnimate() && finePointer.matches) {
      const heroTop = heroScene.getBoundingClientRect().top;
      const shift = Math.max(-18, Math.min(18, (80 - heroTop) * 0.055));
      sceneParallax.style.setProperty("--scene-shift", `${shift.toFixed(2)}px`);
      sceneParallax.style.setProperty("--tilt-x", `${(-pointerY * 4).toFixed(2)}deg`);
      sceneParallax.style.setProperty("--tilt-y", `${(pointerX * 5).toFixed(2)}deg`);
    } else if (sceneParallax) {
      sceneParallax.style.setProperty("--scene-shift", "0px");
      sceneParallax.style.setProperty("--tilt-x", "0deg");
      sceneParallax.style.setProperty("--tilt-y", "0deg");
    }
  };

  const scheduleRender = () => {
    if (!frame && !document.hidden) frame = window.requestAnimationFrame(renderPage);
  };

  const applyStoryLayout = () => {
    story.classList.toggle("story-enhanced", desktopStory.matches);
    scheduleRender();
  };

  const applyMotion = () => {
    const off = motionOff();
    root.dataset.motion = off ? "off" : "on";
    window.dispatchEvent(new CustomEvent("split-slate:motion-change", { detail: { off } }));
    motionButton.setAttribute("aria-pressed", String(off));
    motionButton.disabled = reducedMotion.matches;
    motionLabel.textContent = reducedMotion.matches
      ? "Motion reduced"
      : off
        ? "Motion off"
        : "Motion on";
    motionButton.setAttribute(
      "aria-label",
      reducedMotion.matches
        ? "Animations reduced to match your device preference"
        : off
          ? "Resume animations"
          : "Pause animations",
    );

    if (off) {
      revealAnimations.forEach((animation) => animation.cancel());
      revealAnimations.clear();
    }
    scheduleRender();
  };

  const handleMotionToggle = () => {
    manuallyPaused = !manuallyPaused;
    applyMotion();
  };

  const handlePointerMove = (event) => {
    if (!finePointer.matches || !canAnimate()) return;
    const bounds = heroScene.getBoundingClientRect();
    pointerX = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width - 0.5) * 2));
    pointerY = Math.max(-1, Math.min(1, ((event.clientY - bounds.top) / bounds.height - 0.5) * 2));
    scheduleRender();
  };

  const handlePointerLeave = () => {
    pointerX = 0;
    pointerY = 0;
    scheduleRender();
  };

  const handleVisibility = () => {
    root.classList.toggle("is-page-hidden", document.hidden);
    if (document.hidden) {
      window.cancelAnimationFrame(frame);
      frame = 0;
      revealAnimations.forEach((animation) => animation.finish());
      revealAnimations.clear();
    } else {
      scheduleRender();
    }
  };

  const observeScenes = () => {
    const scenes = [...document.querySelectorAll("[data-scene]")];
    if (!("IntersectionObserver" in window)) {
      scenes.forEach((scene) => scene.classList.add("is-in-view"));
      heroScene?.classList.add("has-entered");
      heroVisible = Boolean(heroScene);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle("is-in-view", entry.isIntersecting);
          if (entry.isIntersecting) entry.target.classList.add("has-entered");
          if (entry.target === heroScene) {
            heroVisible = entry.isIntersecting;
            scheduleRender();
          }
        });
      },
      { threshold: 0.05 },
    );
    scenes.forEach((scene) => observer.observe(scene));
  };

  const observeReveals = () => {
    if (!("IntersectionObserver" in window) || !("animate" in Element.prototype)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          observer.unobserve(entry.target);
          if (!canAnimate()) return;

          const delay = Number(entry.target.dataset.delay || 0);
          const animation = entry.target.animate(
            [
              { opacity: 0, transform: "translateY(24px)" },
              { opacity: 1, transform: "translateY(0)" },
            ],
            {
              duration: 800,
              delay,
              easing: "cubic-bezier(0.16, 1, 0.3, 1)",
              fill: "backwards",
            },
          );
          revealAnimations.add(animation);
          animation.onfinish = () => revealAnimations.delete(animation);
          animation.oncancel = () => revealAnimations.delete(animation);
        });
      },
      { threshold: 0.12 },
    );
    document.querySelectorAll("[data-reveal]").forEach((element) => observer.observe(element));
  };

  const enhanceQuestions = () => {
    if (!("animate" in Element.prototype)) return;
    document.querySelectorAll(".faq-list details").forEach((details) => {
      let animation = null;
      details.addEventListener("toggle", () => {
        if (animation) animation.cancel();
        if (!details.open || !canAnimate()) return;
        const answer = details.querySelector(".faq-answer");
        animation = answer.animate(
          [
            { opacity: 0, transform: "translateY(-8px)" },
            { opacity: 1, transform: "translateY(0)" },
          ],
          { duration: 300, easing: "ease-out" },
        );
        revealAnimations.add(animation);
        const current = animation;
        current.onfinish = () => revealAnimations.delete(current);
        current.oncancel = () => revealAnimations.delete(current);
      });
    });
  };

  motionButton.hidden = false;
  motionButton.addEventListener("click", handleMotionToggle);
  heroScene?.addEventListener("pointermove", handlePointerMove);
  heroScene?.addEventListener("pointerleave", handlePointerLeave);
  window.addEventListener("scroll", scheduleRender, { passive: true });
  window.addEventListener("resize", scheduleRender, { passive: true });
  document.addEventListener("visibilitychange", handleVisibility);
  reducedMotion.addEventListener("change", applyMotion);
  finePointer.addEventListener("change", handlePointerLeave);
  desktopStory.addEventListener("change", applyStoryLayout);
  applyMotion();
  applyStoryLayout();
  handleVisibility();
  observeScenes();
  observeReveals();
  enhanceQuestions();
})();
