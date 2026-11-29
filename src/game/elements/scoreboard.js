import { MAX_LIVES } from "../run.js";

const HEART_SIZE = 20;
const SCORE_COLOR = "#00ca8d";
// The score starts one slot past the last heart a full run can hold, so a gained life never
// draws under it and the score stays put as lives come and go.
const SCORE_X = (MAX_LIVES + 1) * HEART_SIZE;

export default class Scoreboard {
  constructor(p5, heartImage) {
    this.p5 = p5;
    this.heartImage = heartImage;
  }

  draw(run) {
    const p5 = this.p5;

    p5.push();

    for (let i = 0; i < run.lives; i++) {
      p5.image(this.heartImage, (i + 1) * HEART_SIZE, 15, HEART_SIZE, HEART_SIZE);
    }

    p5.textSize(24);
    p5.fill(SCORE_COLOR);
    p5.textAlign(p5.LEFT, p5.CENTER);
    p5.text(run.score, SCORE_X, 12);

    p5.pop();
  }
}
