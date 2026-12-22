import assert from "node:assert/strict";
import { layoutFactors } from "../components/player/AuctionValueTile";

const widths = [102, 94, 87, 91, 104, 88, 93, 98];
const heights = [36, 37, 34, 35, 38, 36, 34, 37];
const width = 288;
const height = 190;
const centre = { x: width / 2, y: height / 2, halfWidth: 40, halfHeight: 34 };
const boxes = widths.map((boxWidth, index) => ({ x: 0, y: 0, halfWidth: boxWidth / 2, halfHeight: heights[index] / 2 }));
const points = layoutFactors(boxes, centre, width, height);

assert.equal(points.filter(Boolean).length, 8, "All eight factor boxes should fit");
points.forEach((point, index) => {
  assert.ok(point);
  assert.ok(point.x - boxes[index].halfWidth >= 2 && point.x + boxes[index].halfWidth <= width - 2);
  assert.ok(point.y - boxes[index].halfHeight >= 2 && point.y + boxes[index].halfHeight <= height - 2);
  const collides = (other: typeof centre) => Math.abs(point.x - other.x) < boxes[index].halfWidth + other.halfWidth
    && Math.abs(point.y - other.y) < boxes[index].halfHeight + other.halfHeight;
  assert.ok(!collides(centre), `Factor ${index} overlaps the price`);
  points.slice(0, index).forEach((other, otherIndex) => {
    assert.ok(other);
    assert.ok(!collides({ ...boxes[otherIndex], ...other }), `Factors ${index} and ${otherIndex} overlap`);
  });
});

const compact = [102, 52, 64, 77, 89, 83, 76, 83].map(w => ({
  x: 0, y: 0, halfWidth: w / 2, halfHeight: 16,
}));
const aligned = layoutFactors(compact, { ...centre, x: 131, y: 85 }, 262, 170);
const rows = aligned.map(p => Math.round(p!.y)).sort((a, b) => a - b);
assert.deepEqual(rows, [22, 22, 58, 58, 112, 112, 148, 148]);
for (const point of aligned) {
  assert.ok(point);
  if (Math.abs(point.y - 85) > 50) assert.ok(Math.abs(point.x - 131) < 51);
}
const spacious = layoutFactors(compact, { ...centre, x: 220, y: 160 }, 440, 320);
for (const point of spacious) {
  assert.ok(point);
  assert.ok(Math.abs(Math.hypot(point.x - 220, point.y - 160) - 141) < 0.01);
}
for (const y of Array.from(new Set(rows))) {
  assert.equal(aligned.filter(p => Math.round(p!.y) === y && p!.x < 131).length, 1);
}
