import { HEART, HEART_REACH } from "../geometry.js";
import { blinkIntervalAt } from "../gameState.js";
import { wrapPast } from "../helpers.js";

// The scoreboard heart's red, so a pickup reads as the life it adds.
const FILL = "#D40000";
// Per break. Issue #7 set it as a first guess, not yet tuned against play.
const EJECT_CHANCE = 0.03;
// Pixels per frame as it leaves the break, falling in a straight line to zero over EJECT_FRAMES,
// which carries it EJECT_SPEED * (EJECT_FRAMES + 1) / 2 = 91.5px from the break.
const EJECT_SPEED = 3;
const EJECT_FRAMES = 60;
// Frames from the break to the pickup being gone, counted only on frames the field steps. It
// blinks through the last BLINK_FRAMES of them.
const LIFETIME_FRAMES = 480;
const BLINK_FRAMES = 120;

// Module scope rather than a field on Pickups, because a cleared level rebuilds the Game and its
// Pickups with it, and the source the harness sets has to outlive that.
let random = Math.random;

export function setPickupRandom(source) {
  random = source;
}

export default class Pickups {
  constructor(p5) {
    this.p5 = p5;
    this.array = [];
  }

  // One pickup at a time: a break with one already out does not roll.
  rollAt(position) {
    if (this.array.length > 0) return;
    if (random() < EJECT_CHANCE) this.eject(position);
  }

  eject(position, angle = Math.random() * 2 * Math.PI) {
    const pickup = new Pickup(this.p5, position, angle);
    this.array.push(pickup);
    return pickup;
  }

  remove(pickup) {
    this.array = this.array.filter((other) => other !== pickup);
  }

  // An expired pickup goes in the step rather than the draw, so the level clear that runs between
  // the two sees the field as it will be drawn.
  step() {
    this.array.forEach((pickup) => pickup.step());
    this.array = this.array.filter((pickup) => pickup.age < LIFETIME_FRAMES);
  }

  render() {
    this.array.forEach((pickup) => pickup.render());
  }
}

class Pickup {
  constructor(p5, { x, y }, angle) {
    this.p5 = p5;
    this.position = { x, y };
    this.heading = { x: Math.cos(angle), y: Math.sin(angle) };
    this.driftFrames = EJECT_FRAMES;
    this.age = 0;
    this.blinkPhase = 0;
  }

  step() {
    const blinkFrame = this.age - (LIFETIME_FRAMES - BLINK_FRAMES);
    if (blinkFrame >= 0) this.blinkPhase += 1 / blinkIntervalAt(blinkFrame / BLINK_FRAMES);

    this.age += 1;
    if (this.driftFrames > 0) this.drift();
    // Like an asteroid, it leaves by its whole reach before it comes back on the other side.
    wrapPast(this.position, HEART_REACH, this.p5.width, this.p5.height);
  }

  get visible() {
    return Math.floor(this.blinkPhase) % 2 === 0;
  }

  drift() {
    const speed = (EJECT_SPEED * this.driftFrames) / EJECT_FRAMES;
    this.position.x += this.heading.x * speed;
    this.position.y += this.heading.y * speed;
    this.driftFrames -= 1;
  }

  render() {
    const { p5 } = this;
    if (!this.visible) return;

    p5.push();
    p5.translate(this.position.x, this.position.y);
    p5.noStroke();
    p5.fill(FILL);
    p5.beginShape();
    for (const [x, y] of HEART) p5.vertex(x, y);
    p5.endShape(p5.CLOSE);
    p5.pop();
  }
}
