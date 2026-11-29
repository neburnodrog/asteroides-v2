import { test, expect } from "./fixtures.mjs";

// Covers the pickup in GLOSSARY.md and the rules in issue #7.

const shipPoint = async (a) => {
  const { x, y } = (await a.fieldState()).ship;
  return { x, y };
};

test.describe("the heart's real edge", () => {
  // Below the left lobe the heart's edge slants in toward the tip. (-9, 9) is 4.2px outside that
  // edge, but inside the heart's bounding box and 12.7px from its centre, inside the 14.1px a
  // circle round its corners would reach. (-10, -5) is 2px inside the left lobe.
  test("the air beside the lower edge does not collect, the lobe does", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.parkAsteroids();

    await a.putPickupAtNose({ x: -9, y: 9 });
    await a.step();
    expect(await a.snapshot()).toMatchObject({ lives: 3, pickups: 1 });

    // The first pickup stays where it is, uncollected, so one is still on the field after this.
    await a.putPickupAtNose({ x: -10, y: -5 });
    await a.step();
    expect(await a.snapshot()).toMatchObject({ lives: 4, pickups: 1 });
  });
});

test.describe("collecting a life", () => {
  test("flying into a pickup adds a life and uses the pickup up", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.parkAsteroids();
    await a.putPickupAt(await shipPoint(a));

    await a.step();

    expect(await a.snapshot()).toMatchObject({ lives: 4, pickups: 0 });
  });

  test("at five lives a pickup is used up and adds nothing", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.parkAsteroids();
    await a.setRun({ lives: 5 });
    await a.putPickupAt(await shipPoint(a));

    await a.step();

    expect(await a.snapshot()).toMatchObject({ lives: 5, pickups: 0 });
  });

  test("collecting plays the pickup cue", async ({ asteroides: a }) => {
    await a.startRun();
    await a.parkAsteroids();
    await a.putPickupAt(await shipPoint(a));

    await a.step();

    expect((await a.cuePlayCounts()).lifePickup).toBe(1);
  });

  test("a ghost collects", async ({ asteroides: a }) => {
    await a.startRun();
    await a.enterGhost();
    await a.putPickupAt(await shipPoint(a));

    await a.step();

    expect(await a.snapshot()).toMatchObject({
      state: "ghost",
      lives: 3,
      pickups: 0,
    });
  });

  test("touching a pickup and an asteroid on the last life saves the run", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.setRun({ lives: 1 });
    await a.putAsteroidsOnShip(1);
    await a.putPickupAt(await shipPoint(a));

    await a.step();

    expect(await a.snapshot()).toMatchObject({
      state: "dying",
      lives: 1,
      pickups: 0,
    });
  });

  test("a ghost whose grace runs out on a rock and a pickup, on the last life, is saved", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    const { ghostWindow } = await a.enterGhost();
    await a.setRun({ lives: 1 });
    await a.putAsteroidsOnShip(1);

    // The window, then all but the last frame of the grace the rock buys.
    await a.step(ghostWindow + 59);
    expect(await a.snapshot()).toMatchObject({ state: "ghost", lives: 1 });

    await a.putPickupAt(await shipPoint(a));
    await a.step();

    expect(await a.snapshot()).toMatchObject({
      state: "dying",
      lives: 1,
      pickups: 0,
    });
  });
});

test.describe("a break ejecting a pickup", () => {
  for (const size of ["X", "M", "S"]) {
    test(`an ${size} asteroid breaking can eject one`, async ({
      asteroides: a,
    }) => {
      await a.startRun();
      await a.keepAsteroids(1);
      await a.parkAsteroids();
      const rock = { x: 100, y: 100 };
      await a.putAsteroidAt({ ...rock, size });
      await a.forcePickups();

      await a.explodeAllAsteroids();
      await a.step();
      expect((await a.snapshot()).pickups).toBe(1);
      expect((await a.pickups())[0]).toMatchObject({ ...rock, moving: true });

      await a.step(10);
      const [pickup] = await a.pickups();
      expect(Math.hypot(pickup.x - rock.x, pickup.y - rock.y)).toBeGreaterThan(0);
    });
  }

  // 420 breaks at 3% would eject nothing about once in 360,000 runs, so a pickup here means the
  // chance reached a spec.
  test("no unforced break ejects one under the harness", async ({
    asteroides: a,
  }) => {
    await a.setRun({ level: 30 });
    await a.requestRebuild("playing");
    await a.step();
    expect(await a.parkAsteroids()).toBe(60);

    for (let round = 0; round < 3; round++) {
      await a.explodeAllAsteroids();
      await a.step();
    }

    expect(await a.snapshot()).toMatchObject({ asteroids: 0, pickups: 0 });
  });

  test("no break rolls while a pickup is on the field", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.keepAsteroids(2);
    await a.parkAsteroids();
    await a.forcePickups();

    // Two breaks on one frame: the first ejects, the second finds it out.
    await a.explodeAllAsteroids();
    await a.step();
    expect((await a.snapshot()).pickups).toBe(1);

    // The four M asteroids they broke into, on a later frame.
    await a.explodeAllAsteroids();
    await a.step();
    expect(await a.snapshot()).toMatchObject({ asteroidSizes: "SSSSSSSS", pickups: 1 });
  });

  test("no break rolls while the run holds five lives", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.keepAsteroids(1);
    await a.parkAsteroids();
    await a.setRun({ lives: 5 });
    await a.forcePickups();

    await a.explodeAllAsteroids();
    await a.step();

    expect((await a.snapshot()).pickups).toBe(0);
  });
});

test.describe("a pickup on the field", () => {
  test("slows to a stop over 60 frames", async ({ asteroides: a }) => {
    await a.startRun();
    await a.parkAsteroids();
    await a.putPickupAt({ x: 200, y: 200, angle: 0 });
    const [start] = await a.pickups();

    await a.step(59);
    const [late] = await a.pickups();
    expect(late.moving).toBe(true);
    expect(late.x).toBeGreaterThan(start.x);

    await a.step();
    const [stopped] = await a.pickups();
    expect(stopped.moving).toBe(false);
    expect(stopped.x).toBeGreaterThan(late.x);

    await a.step(30);
    const [after] = await a.pickups();
    expect(after).toMatchObject({ x: stopped.x, y: stopped.y });
  });

  test("wraps at the edge like the ship and the rocks", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.parkAsteroids();
    const { canvas } = await a.snapshot();
    await a.putPickupAt({ x: canvas.width - 10, y: 200, angle: 0 });

    await a.step(60);

    const [pickup] = await a.pickups();
    expect(pickup.x).toBeLessThan(canvas.width / 2);
  });

  test("is gone 480 frames after it appeared", async ({ asteroides: a }) => {
    await a.startRun();
    await a.parkAsteroids();
    await a.putPickupAt({ x: 200, y: 200 });

    await a.step(479);
    expect((await a.snapshot()).pickups).toBe(1);

    await a.step();
    expect((await a.snapshot()).pickups).toBe(0);
  });

  test("counts its frames through a death and holds still under a pause", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.parkAsteroids();
    await a.putPickupAt({ x: 200, y: 200, angle: 0 });
    await a.killShip();

    await a.step(30);
    expect((await a.snapshot()).state).toBe("dying");
    expect((await a.pickups())[0]).toMatchObject({ age: 30, moving: true });

    await a.pauseGame();
    const held = await a.pickups();
    await a.step(100);
    expect(await a.pickups()).toEqual(held);

    await a.resumeGame();
    await a.step();
    expect((await a.pickups())[0].age).toBe(31);
  });

  test("a return to the menu drops it with the rest of the field", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.parkAsteroids();
    await a.putPickupAt({ x: 200, y: 200 });

    await a.requestRebuild("menu");
    await a.step(2);

    expect(await a.snapshot()).toMatchObject({ state: "menu", pickups: 0 });
  });

  test("a rock passes over it", async ({ asteroides: a }) => {
    await a.startRun();
    await a.keepAsteroids(1);
    await a.putAsteroidAt({ x: 200, y: 200, size: "S" });
    await a.putPickupAt({ x: 200, y: 200 });

    await a.step(10);

    expect(await a.snapshot()).toMatchObject({ asteroids: 1, pickups: 1, score: 0 });
  });

  test("a shot passes over it", async ({ asteroides: a }) => {
    await a.startRun();
    await a.parkAsteroids();
    const ship = await shipPoint(a);
    await a.putPickupAt({ x: ship.x + 100, y: ship.y });

    await a.press("Space");
    await a.step(10);

    expect(await a.snapshot()).toMatchObject({ shots: 1, pickups: 1, lives: 3 });
    expect((await a.fieldState()).shots[0].x).toBeGreaterThan(ship.x + 100);
  });

  test("blinks only in its last 120 frames, in step with a ghost", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.parkAsteroids();
    // The absence ends on frame 360, so the ghost's blink and the pickup's both take their first
    // step on frame 361.
    await a.setAbsenceFrames(360);
    await a.putPickupAt({ x: 200, y: 200 });
    await a.killShip();

    for (let frame = 1; frame <= 360; frame++) {
      await a.step();
      expect((await a.pickups())[0].visible).toBe(true);
    }

    let darkFrames = 0;
    for (let frame = 361; frame < 480; frame++) {
      await a.step();
      const [pickup] = await a.pickups();
      const { state, ghostHidden } = await a.snapshot();
      expect(state).toBe("ghost");
      expect(pickup.visible).toBe(!ghostHidden);
      if (!pickup.visible) darkFrames += 1;
    }
    expect(darkFrames).toBeGreaterThan(0);
  });
});

test.describe("a level with a pickup still out", () => {
  test("waits for the pickup the last rock ejected to fade", async ({
    asteroides: a,
  }) => {
    await a.startRun();
    await a.keepAsteroids(1);
    await a.putAsteroidAt({ x: 200, y: 200, size: "S" });
    await a.forcePickups();

    await a.explodeAllAsteroids();
    await a.step();
    expect(await a.snapshot()).toMatchObject({
      state: "playing",
      asteroids: 0,
      pickups: 1,
    });

    // Ejected on that frame, so its 480th frame is 480 steps from here.
    await a.step(479);
    expect(await a.snapshot()).toMatchObject({ state: "playing", pickups: 1 });

    await a.step();
    expect(await a.snapshot()).toMatchObject({
      state: "levelComplete",
      pickups: 0,
      level: 2,
    });
  });

  test("clears on the frame the ship collects it", async ({ asteroides: a }) => {
    await a.startRun();
    const ship = await shipPoint(a);
    await a.putPickupAt({ x: ship.x + 100, y: ship.y });
    await a.clearField();

    await a.setShipVelocity({ x: 5 });
    let snapshot = await a.snapshot();
    for (let frame = 0; frame < 60 && snapshot.pickups > 0; frame++) {
      expect(snapshot.state).toBe("playing");
      await a.step();
      snapshot = await a.snapshot();
    }

    expect(snapshot).toMatchObject({
      state: "levelComplete",
      pickups: 0,
      lives: 4,
      level: 2,
    });
  });
});
