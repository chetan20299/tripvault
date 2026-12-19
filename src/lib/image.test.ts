import { expect, test } from 'vitest';
import { applyAdjust, NO_ADJUST } from './image';

const px = () => new Uint8ClampedArray([200, 100, 50, 255, 10, 220, 130, 255]);

test('no adjustment leaves pixels unchanged', () => {
  const d = px();
  applyAdjust(d, NO_ADJUST);
  expect([...d]).toEqual([...px()]);
});

test('saturate 0 gives grey, brightness/contrast move values the CSS way', () => {
  const d = px();
  applyAdjust(d, { ...NO_ADJUST, saturate: 0 });
  expect(d[0]).toBe(d[1]); expect(d[1]).toBe(d[2]);
  const b = px();
  applyAdjust(b, { ...NO_ADJUST, brightness: 2 });
  expect([b[0], b[1], b[2]]).toEqual([255, 200, 100]);
  const c = px();
  applyAdjust(c, { ...NO_ADJUST, contrast: 0 });
  expect([c[0], c[1], c[2]]).toEqual([128, 128, 128]); // 127.5 rounds up in Uint8ClampedArray
  expect(d[3]).toBe(255); // alpha untouched
});
