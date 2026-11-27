import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";

test("app icons contain one complete nine-part emblem, opaque pixels and clear edges", async () => {
  for (const [name, size] of [
    ["apple-touch-icon", 180],
    ["icon-192", 192],
    ["icon-512", 512],
    ["maskable-512", 512],
  ] as const) {
    const { data, info } = await sharp(`public/icons/mogige-${name}-v2.png`)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(info.width, size);
    assert.equal(info.height, size);
    const foreground = new Uint8Array(size * size);
    for (let p = 0; p < foreground.length; p++) {
      const i = p * 4;
      assert.equal(data[i + 3], 255, `${name}: transparent pixel`);
      foreground[p] =
        Math.abs(data[i] - 18) +
          Math.abs(data[i + 1] - 24) +
          Math.abs(data[i + 2] - 32) >
        110
          ? 1
          : 0;
      if (
        p < size ||
        p >= size * (size - 1) ||
        p % size === 0 ||
        p % size === size - 1
      )
        assert.equal(foreground[p], 0, `${name}: emblem touches an edge`);
    }
    let components = 0;
    for (let p = 0; p < foreground.length; p++) {
      if (!foreground[p]) continue;
      let count = 0;
      const stack = [p];
      foreground[p] = 0;
      while (stack.length) {
        const at = stack.pop()!;
        count++;
        const x = at % size,
          y = Math.floor(at / size);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
            const next = ny * size + nx;
            if (foreground[next]) {
              foreground[next] = 0;
              stack.push(next);
            }
          }
      }
      if (count > 4) components++;
    }
    // Three rays, three heads and three bodies. A repeated/clipped logo fails.
    assert.equal(components, 9, `${name}: repeated or incomplete emblem`);
  }
});
