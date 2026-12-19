import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activityTier, spendTier } from '../app/calc.js';

// Expected values are worked out by hand from the Watershed (2026) factors, shown in each comment.
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('Activity Tier, big cloud provider, input and output known', () => {
  // (1,000,000 × 0.29 + 100,000 × 0.87) ÷ 1,000 = 377 Wh; × 1.1 ÷ 1,000 = 0.4147 kWh
  // 0.4147 × 0.341 + 0.017 × 1.1 = 0.1601127 kg; training 0.1 × 1.1 = 0.11 kg
  const r = activityTier({ provider: 'hyperscaler', input: 1_000_000, output: 100_000 });
  near(r.kWh, 0.4147);
  near(r.kg, 0.1601127);
  near(r.trainingKg, 0.11);
});

test('Activity Tier, unknown data centre, only a total known', () => {
  // 2,000,000 × 0.73 ÷ 1,000 = 1,460 Wh; × 1.56 ÷ 1,000 = 2.2776 kWh
  // 2.2776 × 0.341 + 0.025 × 2 = 0.8266616 kg; training 0.5 × 2 = 1 kg
  const r = activityTier({ provider: 'unknown', total: 2_000_000 });
  near(r.kWh, 2.2776);
  near(r.kg, 0.8266616);
  near(r.trainingKg, 1);
});

test('Spend Tier: $1,000 × 0.134 = 134 kg', () => {
  near(spendTier(1000).kg, 134);
});
