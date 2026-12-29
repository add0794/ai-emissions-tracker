import { ACTIVITY, GRID_KG_PER_KWH, SPEND_KG_PER_USD } from './factors.js';

// Activity Tier: tokens -> electricity and emissions. Input tokens include cached input.
export function activityTier({ provider = 'unknown', input = 0, output = 0, total = 0, region = 'us_average' }) {
  const f = ACTIVITY[provider] ?? ACTIVITY.unknown;
  // "total" is tokens with no input/output split (e.g. read off a dashboard); it uses the blended factor.
  const tokens = input + output + total;
  const wh = (input * f.inWh + output * f.outWh + total * f.blendedWh) / 1000;
  const kWh = (wh * f.pue) / 1000;
  const kg = kWh * (GRID_KG_PER_KWH[region] ?? GRID_KG_PER_KWH.us_average) + (f.embodiedKgPerM * tokens) / 1e6;
  return { kWh, kg, trainingKg: (f.trainingKgPerM * tokens) / 1e6 };
}

// Spend Tier: AI spend in USD -> emissions.
export function spendTier(aiSpendUsd) {
  return { kWh: null, kg: aiSpendUsd * SPEND_KG_PER_USD, trainingKg: null };
}

// Range shown for Spend Tier results. ASSUMPTION to confirm: Watershed says the spend factor
// "can misestimate AI emissions by several times"; we show a third to three times the estimate.
export const SPEND_RANGE = [1 / 3, 3];
