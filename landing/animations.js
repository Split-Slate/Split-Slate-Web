(() => {
  "use strict";

  const root = document.documentElement;
  const motionButton = document.querySelector(".motion-toggle");
  const motionLabel = document.querySelector(".motion-label");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let manuallyPaused = false;

  const applyMotion = () => {
    const off = manuallyPaused || reducedMotion.matches;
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
  };

  const handleMotionToggle = () => {
    manuallyPaused = !manuallyPaused;
    applyMotion();
  };

  const handleVisibility = () => {
    root.classList.toggle("is-page-hidden", document.hidden);
  };

  motionButton.hidden = false;
  motionButton.addEventListener("click", handleMotionToggle);
  reducedMotion.addEventListener("change", applyMotion);
  document.addEventListener("visibilitychange", handleVisibility);
  applyMotion();
  handleVisibility();
})();
