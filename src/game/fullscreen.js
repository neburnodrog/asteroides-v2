// The corner button is the one DOM control on the page. A browser grants fullscreen only shortly
// after a real key press or click, so a request follows one: the button's own click, or the F
// press read on the next frame.

const ICON = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
  <path d="M1 5V1h4M11 1h4v4M15 11v4h-4M5 15H1v-4" fill="none" stroke="currentColor" stroke-width="1.5"/>
</svg>`;

export default class Fullscreen {
  // `onExit` runs whenever fullscreen ends, however it ended.
  constructor({ onExit = () => {} } = {}) {
    this.onExit = onExit;
    // iPhone Safari has no element fullscreen, so there the page gets no button and F does nothing.
    this.supported = Boolean(document.fullscreenEnabled);
    this.button = null;
    if (!this.supported) return;

    this.button = document.createElement("button");
    this.button.className = "fullscreen-toggle";
    this.button.setAttribute("aria-label", "Fullscreen");
    this.button.setAttribute("aria-pressed", "false");
    // A focused button would take the next Space or Enter, which the game reads as shoot or
    // confirm. Out of the tab order, and the mousedown default is what moves focus on a click.
    this.button.tabIndex = -1;
    this.button.innerHTML = ICON;
    this.button.addEventListener("mousedown", (event) => event.preventDefault());
    this.button.addEventListener("click", () => this.toggle());
    document.body.appendChild(this.button);

    document.addEventListener("fullscreenchange", () => {
      this.button.setAttribute("aria-pressed", String(this.isActive()));
      if (!this.isActive()) this.onExit();
    });
  }

  isActive() {
    return Boolean(document.fullscreenElement);
  }

  toggle() {
    if (!this.supported) return;
    // A refusal rejects the promise. The game carries on in the window.
    if (this.isActive()) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }
}
