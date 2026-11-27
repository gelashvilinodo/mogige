import { test } from "node:test";
import assert from "node:assert/strict";
import { reserveBudget, RESERVE_MICRO_USD } from "../worker/budget";
test("budget reserves cost before requests and blocks beyond total cap", () => {
  const ledger = reserveBudget(undefined, 0.004, 100, "2026-11-27");
  assert.equal(ledger.spent, RESERVE_MICRO_USD);
  const second = reserveBudget(ledger, 0.004, 100, "2026-11-27");
  assert.equal(second.spent, 4000);
  assert.throws(() => reserveBudget(second, 0.004, 100, "2026-11-27"));
  assert.equal(ledger.spent, 2000);
});
test("daily reset restores request quota but never resets the lifetime spending ledger", () => {
  const previous = { spent: 100000, day: "2026-11-26", count: 1000 };
  const next = reserveBudget(previous, 4, 1000, "2026-11-27");
  assert.equal(next.count, 1);
  assert.equal(next.spent, 102000);
  assert.throws(() =>
    reserveBudget(
      { spent: 0, day: "2026-11-27", count: 1000 },
      4,
      1000,
      "2026-11-27",
    ),
  );
});
test("invalid limits fail closed", () => {
  for (const cap of [0, -1, NaN, Infinity])
    assert.throws(() => reserveBudget(undefined, cap, 100));
  for (const daily of [0, -1, NaN, 1.5])
    assert.throws(() => reserveBudget(undefined, 4, daily));
});
