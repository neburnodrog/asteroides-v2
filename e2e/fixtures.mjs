import { test as base, expect } from "@playwright/test";

// Every verb the harness exposes. Naming them here means a spec calls a.step() instead of
// writing page.evaluate, and a verb that gets renamed fails in one place.
const VERBS = [
  "freeze",
  "resume",
  "step",
  "setAbsenceFrames",
  "snapshot",
  "startRun",
  "setRun",
  "killShip",
  "requestRebuild",
  "readHighScores",
  "setHighScores",
  "clearHighScores",
  "breakStorage",
  "corruptStorage",
  "clearField",
  "keepAsteroids",
  "parkAsteroids",
  "setShipVelocity",
  "showHitboxes",
  "putAsteroidsOnShip",
  "putAsteroidInFrontOfShip",
  "putAsteroidAt",
  "explodeAllAsteroids",
  "soundCueKeys",
  "playingCues",
  "playCue",
  "cueVariation",
  "lastCuePlay",
  "cuePlayCounts",
  "pinSoundRandom",
  "volumeStep",
  "setVolume",
  "outputLevel",
  "corruptVolumeStorage",
  "pauseGame",
  "resumeGame",
  "autoPause",
  "fieldState",
  "seedVolume",
  "background",
  "seedBackground",
  "placeStar",
  "fullscreenState",
  "putPickupAt",
  "forcePickups",
  "pickups",
  "putPickupAtNose",
];

export const test = base.extend({
  // A frozen game on a fresh page, sitting at the start menu. One page per test, so no test
  // inherits a world that another test arranged.
  asteroides: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    // reuseExistingServer accepts any app already answering on PORT, and without this check every
    // test would sit out its full timeout waiting for a harness that app never attaches.
    const openGame = async () => {
      await page.goto("/?e2e=1");
      const title = await page.title();
      if (title !== "Asteroides") {
        throw new Error(
          `${page.url()} serves "${title}", not the game. Set PORT to a free port.`
        );
      }
      await page.waitForFunction(() => Boolean(window.__asteroides));
    };

    await openGame();

    const api = { page, errors };

    for (const verb of VERBS) {
      api[verb] = (...args) =>
        page.evaluate(
          ([name, callArgs]) => window.__asteroides[name](...callArgs),
          [verb, args]
        );
    }

    // A real page load, because a persistence assertion is only worth anything across one. The
    // game comes back frozen at the menu, the way the fixture handed it over.
    api.reload = async () => {
      await openGame();
      await api.freeze();
    };

    // A real key event, then exactly one frame for the game to read it. p5 reads the keyboard
    // during draw, so a press with no frame after it is a press nothing ever sees.
    api.press = async (key, frames = 1) => {
      await page.keyboard.press(key);
      await api.step(frames);
    };

    // A real window event, the kind the browser sends when the player switches away or back.
    api.dispatchWindowEvent = (type) =>
      page.evaluate((name) => window.dispatchEvent(new Event(name)), type);

    // Waits rather than steps. See "The exceptions to never wait" in README.md.
    api.resize = async (width, height) => {
      const { bandPaints } = await api.background();
      await page.setViewportSize({ width, height });
      await page.waitForFunction(
        (before) => window.__asteroides.background().bandPaints > before,
        bandPaints
      );
    };

    // See "The exceptions to never wait" in README.md.
    api.waitForFullscreen = async (on) => {
      await page.waitForFunction(
        (wanted) => Boolean(document.fullscreenElement) === wanted,
        on
      );
      await api.step();
    };

    // A real click on the button, then one frame for the game to read anything that reached it.
    api.clickFullscreenButton = async () => {
      await page.getByRole("button", { name: "Fullscreen" }).click();
      await api.step();
    };

    api.hold = async (key, frames) => {
      await page.keyboard.down(key);
      await api.step(frames);
      await page.keyboard.up(key);
    };

    // Kills the ship with nothing near it and steps out the absence, leaving the game in a ghost
    // on a clear return point. The absence is shortened so the suite does not spend two seconds
    // of frames on it; the ghost runs its real length, which is what the ghost specs measure.
    api.enterGhost = async (absenceFrames = 20) => {
      await api.setAbsenceFrames(absenceFrames);
      await api.parkAsteroids();
      await api.killShip();
      await api.step(absenceFrames);

      const arrived = await api.snapshot();
      expect(arrived).toMatchObject({ state: "ghost", ghostFrames: 0 });
      return arrived;
    };

    // The whole death, absence and ghost, leaving the ship mortal again.
    api.killShipAndRebuild = async (absenceFrames = 20) => {
      const { ghostWindow } = await api.enterGhost(absenceFrames);
      await api.step(ghostWindow);
    };

    await api.freeze();
    await use(api);

    expect(errors, `console errors: ${errors.join(" | ")}`).toEqual([]);
  },
});

export { expect };
