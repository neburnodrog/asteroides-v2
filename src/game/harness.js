// Test seam. Attached to window only when the bundle is built for development AND the page is
// loaded with ?e2e=1, so it exists in no deployed build. See ARCHITECTURE.md.
//
// The interface is arrangement verbs, never the game's fields. A spec says
// "put two asteroids on the ship", not "reach into asteroids.array and assign position", so
// moving a field inside Game does not rewrite the suite.
//
// There is one clock. Frames advance only through step(), and nothing in the engine reads wall
// time. Nothing in a spec should wait and hope.

import { STORAGE_KEY } from "./highScores.js";
import {
  STORAGE_KEY as VOLUME_KEY,
  STORAGE_VERSION as VOLUME_VERSION,
} from "./volume.js";
import { NOSE_REACH } from "./geometry.js";
import { setHitboxes } from "./debugDraw.js";
import { variationRange } from "./soundManager.js";
import { PALETTE, STAR_TINTS, bandPaintCount } from "./elements/background.js";
import { setPickupRandom } from "./elements/pickups.js";

// mulberry32. Any value in [0, 1) will do; this one is short and seeds from one integer.
const seededRandom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function attachHarness({
  p5,
  run,
  highScores,
  volume,
  autoPause,
  fullscreen,
  getGame,
  getBackground,
  rebuildBackground,
}) {
  const game = () => getGame();

  // No break ejects a pickup unless a spec calls forcePickups, so no spec depends on the chance.
  setPickupRandom(() => 1);

  // Reported as a boolean rather than two floats, so a spec asserts the ship came back where it
  // died without naming a coordinate.
  const atReturnPoint = (g) => {
    const point = g.state.returnPoint;
    if (!point) return false;
    return g.ship.position.x === point.x && g.ship.position.y === point.y;
  };

  const harness = {
    /** TIME */
    freeze() {
      p5.noLoop();
      // noLoop only stops the next frame being scheduled. A frame already queued still fires, and
      // on a loaded machine it can arrive in the middle of a test and add a frame no step() asked
      // for, which shows up as a death ending one frame early. p5's own remove() cancels it the
      // same way.
      if (p5._requestAnimId) window.cancelAnimationFrame(p5._requestAnimId);
    },

    resume() {
      p5.loop();
    },

    step(frames = 1) {
      for (let i = 0; i < frames; i++) p5.redraw();
    },

    // How long the ship is off the canvas before the ghost begins. Shortening it keeps the real
    // code path under test instead of bypassing it, and leaves the ghost at its real length,
    // which is what the specs measure. A rebuild after a cleared level makes a new GameState, so
    // call this again after one.
    setAbsenceFrames(frames) {
      game().state.absenceFrames = frames;
    },

    /** PAUSING */
    pauseGame() {
      game().pause();
    },

    resumeGame() {
      game().resume();
    },

    // The path a blur or a hidden tab takes. The real listeners ignore both while the harness is
    // attached, so this is the only way a spec reaches it.
    autoPause() {
      autoPause();
    },

    /** READING */
    fullscreenState() {
      return {
        active: fullscreen.isActive(),
        buttonFocused: document.activeElement === fullscreen.button,
      };
    },

    snapshot() {
      const g = game();
      return {
        state: g.state.current,
        nextState: g.state.nextState,
        deathFrames: g.state.deathFrames,
        ghostFrames: g.state.ghostFrames,
        ghostLength: g.state.ghostLength,
        ghostWindow: g.state.ghostWindow,
        returnPoint: g.state.returnPoint,
        shipAtReturnPoint: atReturnPoint(g),
        canvas: { width: p5.width, height: p5.height },
        score: run.score,
        lives: run.lives,
        level: run.level,
        highScores: highScores.entries(),
        // Where the run that just ended landed, or null. Only a game over sets it.
        rank: g.rank,
        asteroids: g.asteroids.array.length,
        asteroidSizes: g.asteroids.array.map((a) => a.size).sort().join(""),
        debris: g.asteroids.asteroidDebris.length,
        pickups: g.pickups.array.length,
        shots: g.ship.shots.length,
        shipExploded: g.ship.exploded,
        shipDebris: g.ship.shipDebris.length,
        shipMoving: g.ship.velocity.x !== 0 || g.ship.velocity.y !== 0,
        ghostHidden: g.state.ghostAlpha() === null,
        // The one float in here. A death keeps the heading, so a spec asserts this is the same
        // number either side of one rather than asserting any particular angle.
        shipHeading: g.ship.angleOfShip,
      };
    },

    // Where everything on the canvas stands: position, heading or spin, and fade. Only for a
    // spec to compare two readings of, never to assert a value from.
    fieldState() {
      const g = game();
      const at = ({ position }) => ({ x: position.x, y: position.y });
      const faded = (item) => ({ ...at(item), alpha: item.color?.stroke?.A ?? item.alpha });

      return {
        ship: { ...at(g.ship), heading: g.ship.angleOfShip },
        asteroids: g.asteroids.array.map((asteroid) => ({
          ...at(asteroid),
          angle: asteroid.rotation.angle,
        })),
        shots: g.ship.shots.map(at),
        debris: [...g.asteroids.asteroidDebris, ...g.ship.shipDebris].map(faded),
        traces: g.ship.traces.map(faded),
      };
    },

    // Every pickup on the field. Only for a spec to relate a position to another reading or to a
    // point it arranged, never to assert a coordinate the game chose.
    pickups() {
      return game().pickups.array.map((pickup) => ({
        x: pickup.position.x,
        y: pickup.position.y,
        moving: pickup.driftFrames > 0,
        visible: pickup.visible,
        age: pickup.age,
      }));
    },

    /** ARRANGING THE RUN */
    startRun() {
      game().state.startPlaying();
    },

    setRun({ score, lives, level } = {}) {
      if (score !== undefined) run.score = score;
      if (lives !== undefined) run.lives = lives;
      if (level !== undefined) run.level = level;
    },

    // Kills the ship where it stands, the same path a collision takes. Specs about the ghost
    // need a death that does not leave an asteroid parked on the return point.
    killShip() {
      game().killShip();
    },

    // Asks index.js for a rebuild on the next frame, the same signal GameState sends.
    requestRebuild(state) {
      game().state.nextState = state;
    },

    /** ARRANGING THE HIGH SCORE TABLE */
    readHighScores() {
      return highScores.entries();
    },

    // Filled through record(), the same door a finished run uses, so no spec depends on a second
    // way of writing the table.
    setHighScores(entries) {
      highScores.clear();
      [...entries]
        .sort((a, b) => b.score - a.score)
        .forEach(({ score, level }) => highScores.record(score, level));

      return highScores.entries();
    },

    clearHighScores() {
      highScores.clear();
    },

    // What a private window does to every write for the rest of the page. Breaking the browser
    // API rather than the module keeps the module's real catch under test.
    breakStorage() {
      Storage.prototype.setItem = function () {
        throw new Error("storage is not available");
      };
    },

    // A hand edited value. The key comes from the module, so a spec names no storage detail.
    corruptStorage() {
      window.localStorage.setItem(STORAGE_KEY, "{ not json");
    },

    /** ARRANGING THE VOLUME */
    volumeStep() {
      return volume.get();
    },

    // Through the module's own set, the door the volume control uses, so the output level follows.
    setVolume(step) {
      volume.set(step);
    },

    // The level SoundManager last handed p5.sound's output gain.
    outputLevel() {
      return game().soundManager.outputLevel;
    },

    // Writes the stored value directly, past the module's clamp, so a spec can hand the next
    // page load a step or a version the module has to reject.
    seedVolume(step, { version = VOLUME_VERSION } = {}) {
      window.localStorage.setItem(VOLUME_KEY, JSON.stringify({ version, step }));
    },

    corruptVolumeStorage() {
      window.localStorage.setItem(VOLUME_KEY, "{ not json");
    },

    /** ARRANGING THE FIELD */
    clearField() {
      game().asteroids.array = [];
    },

    // Drops every asteroid past the first n, so a spec can arrange a field of exactly the size
    // it cares about without depending on what the level spawned.
    keepAsteroids(n) {
      const g = game();
      g.asteroids.array = g.asteroids.array.slice(0, n);
      return g.asteroids.array.length;
    },

    // Stops every asteroid and lines them along the bottom edge, clear of the ship at the
    // centre, so nothing drifts into a test that is still setting itself up.
    parkAsteroids() {
      const g = game();
      const list = g.asteroids.array;
      const gap = p5.width / (list.length + 1);

      list.forEach((asteroid, i) => {
        asteroid.velocity = { x: 0, y: 0 };
        asteroid.rotation.velocity = 0;
        asteroid.position = { x: gap * (i + 1), y: p5.height - 60 };
      });

      return list.length;
    },

    // Strokes the shapes collisions.js measures, so a death that looks wrong can be watched
    // rather than guessed at.
    showHitboxes(on = true) {
      setHitboxes(on);
    },

    // Sets the ship moving without pressing anything. Thrust reaches a given speed over dozens
    // of frames, and a spec that needs a known displacement in one frame cannot spend them.
    // Resistance still applies on the next step, so the ship travels velocity * 0.98.
    setShipVelocity({ x = 0, y = 0 } = {}) {
      game().ship.velocity = { x, y };
    },

    // Stacks n asteroids on the ship. Everything else is parked first, so the only overlap in
    // the frame is the one the test asked for.
    putAsteroidsOnShip(n = 1) {
      const g = game();
      harness.parkAsteroids();

      const stacked = g.asteroids.array.slice(0, n);
      stacked.forEach((asteroid) => {
        asteroid.position = { ...g.ship.position };
      });

      return stacked.length;
    },

    // Parks one asteroid in the ship's line of fire. The ship starts at angle 0, facing +x.
    // `gapFromNose` is the clear air between the ship's nose and the asteroid's circumcircle,
    // and is what a spec about contact should use; `distance` is from the ship's origin and is
    // what the shooting specs already use. Radius, sides and angle are settable because the
    // shape of the contact is the thing under test and the RNG picks all three.
    putAsteroidInFrontOfShip({
      size = "X",
      distance = 220,
      gapFromNose,
      radius,
      sides,
      angle,
    } = {}) {
      const g = game();
      harness.parkAsteroids();

      const target = g.asteroids.array[0];
      target.size = size;
      if (radius !== undefined) target.radius = radius;
      if (sides !== undefined) target.sides = sides;
      if (angle !== undefined) target.rotation.angle = angle;

      const along =
        gapFromNose === undefined
          ? distance
          : NOSE_REACH + target.radius + gapFromNose;

      target.position = { x: g.ship.position.x + along, y: g.ship.position.y };

      return { size: target.size, radius: target.radius, sides: target.sides };
    },

    // Places one asteroid at an exact point. The radius comes back because it is random, and a
    // spec that aims this asteroid at the ship needs it to work out when the shapes overlap.
    putAsteroidAt({ x, y, index = 0, size, radius, sides, angle }) {
      const asteroid = game().asteroids.array[index];
      asteroid.velocity = { x: 0, y: 0 };
      // Spin too, or a spec that placed a chosen corner toward the ship loses that orientation
      // at up to 0.1 radians a frame while it arranges the rest of the world.
      asteroid.rotation.velocity = 0;
      asteroid.position = { x, y };
      if (size !== undefined) asteroid.size = size;
      if (radius !== undefined) asteroid.radius = radius;
      if (sides !== undefined) asteroid.sides = sides;
      if (angle !== undefined) asteroid.rotation.angle = angle;
      return { x, y, radius: asteroid.radius };
    },

    /** ARRANGING PICKUPS */
    // An angle sends it off that way, the way a break does. Without one it sits still, as if its
    // drift were already spent.
    putPickupAt({ x, y, angle }) {
      const pickup = game().pickups.eject({ x, y }, angle ?? 0);
      if (angle === undefined) pickup.driftFrames = 0;
    },

    // A still pickup placed so the ship's nose lands on (x, y) in the heart's own coordinates:
    // 24px across, y down the screen, centred on the pickup's position. The heart never turns.
    putPickupAtNose({ x, y }) {
      const { position, angleOfShip } = game().ship;
      harness.putPickupAt({
        x: position.x + NOSE_REACH * Math.cos(angleOfShip) - x,
        y: position.y + NOSE_REACH * Math.sin(angleOfShip) - y,
      });
    },

    // From here on every break that is allowed to roll ejects a pickup, across rebuilds too.
    forcePickups() {
      setPickupRandom(() => 0);
    },

    /** THE BACKGROUND */
    // Every star as it would be drawn this frame. Only for a spec to compare two readings of or
    // to relate to each other, never to assert a coordinate from.
    background() {
      const background = getBackground();
      return {
        canvas: { width: p5.width, height: p5.height },
        frame: background.frame,
        direction: { ...background.direction },
        band: { fromLeft: background.band.fromLeft },
        bandPaints: bandPaintCount(),
        palette: PALETTE,
        layers: background.layers.map((layer) => ({
          name: layer.name,
          speed: layer.speed,
          stars: layer.stars.map((star) => ({
            x: layer.xOf(star),
            y: layer.yOf(star),
            alpha: layer.alphaOf(star, background.frame),
            brightness: star.brightness,
            tint: STAR_TINTS[star.tint],
          })),
        })),
      };
    },

    seedBackground(seed) {
      rebuildBackground({ random: seededRandom(seed) });
    },

    placeStar({ layer, index, x, y }) {
      getBackground().layers[layer].place(index, x, y);
    },

    /** SOUND */
    // The cue keys SoundManager holds. A cue the game plays but never loads is the defect this
    // reports on: play() no-ops on a missing key, so nothing throws and nothing sounds.
    soundCueKeys() {
      return Object.keys(game().soundManager.sounds);
    },

    // Which cues report themselves as sounding. A headless browser keeps the audio context
    // suspended, so this is the cue's own account of whether it was started and not yet
    // stopped, which is the part the game controls.
    playingCues() {
      const { sounds } = game().soundManager;
      return Object.keys(sounds).filter((key) => sounds[key].isPlaying?.());
    },

    playCue(key) {
      game().soundManager.play(key);
    },

    cueVariation() {
      return Object.fromEntries(
        harness.soundCueKeys().map((key) => [key, variationRange(key)])
      );
    },

    // The rate and level the cue was last handed, or undefined before its first play.
    lastCuePlay(key) {
      return game().soundManager.lastPlay[key];
    },

    cuePlayCounts() {
      return { ...game().soundManager.playCount };
    },

    // Every draw from the variation's random source returns `value`, in [0, 1).
    pinSoundRandom(value) {
      game().soundManager.random = () => value;
    },

    explodeAllAsteroids() {
      const g = game();
      g.asteroids.array.forEach((asteroid) => {
        asteroid.exploded = true;
      });
      return g.asteroids.array.length;
    },
  };

  window.__asteroides = harness;
  return harness;
}
