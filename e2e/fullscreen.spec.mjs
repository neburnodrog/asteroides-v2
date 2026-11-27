import { test, expect } from "./fixtures.mjs";

test.describe("fullscreen", () => {
  test("F enters and leaves it on the menu without leaving the menu", async ({
    asteroides: a,
  }) => {
    await a.press("f");
    await a.waitForFullscreen(true);
    expect((await a.snapshot()).state).toBe("menu");

    await a.press("f");
    await a.waitForFullscreen(false);
    expect((await a.snapshot()).state).toBe("menu");
  });

  test("F enters it during play and play goes on", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.parkAsteroids();
    await a.press("f");
    await a.waitForFullscreen(true);

    expect((await a.snapshot()).state).toBe("playing");
  });

  test("leaving it during play pauses", async ({ asteroides: a }) => {
    await a.startRun();
    await a.parkAsteroids();
    await a.press("f");
    await a.waitForFullscreen(true);

    await a.press("f");
    await a.waitForFullscreen(false);

    expect((await a.snapshot()).state).toBe("paused");
  });

  test("the corner button toggles it and never takes focus", async ({
    asteroides: a,
  }) => {
    await a.clickFullscreenButton();
    await a.waitForFullscreen(true);
    expect(await a.fullscreenState()).toEqual({
      active: true,
      buttonFocused: false,
    });
    expect((await a.snapshot()).state).toBe("menu");

    await a.clickFullscreenButton();
    await a.waitForFullscreen(false);
    expect((await a.fullscreenState()).buttonFocused).toBe(false);
  });
});
