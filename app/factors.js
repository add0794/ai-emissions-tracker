// Watershed (2026), "Estimating GHG emissions from AI". Page refs in the source workbook's Emission Factors tab.
export const FACTORS_SOURCE = 'Watershed (2026)';

export const SPEND_KG_PER_USD = 0.134; // p.22, Open CEDA 2023

export const ACTIVITY = {
  hyperscaler: { inWh: 0.29, outWh: 0.87, blendedWh: 0.73, pue: 1.1, embodiedKgPerM: 0.017, trainingKgPerM: 0.1 },
  unknown:     { inWh: 0.7,  outWh: 2.1,  blendedWh: 0.73, pue: 1.56, embodiedKgPerM: 0.025, trainingKgPerM: 0.5 },
}; // Wh per 1,000 tokens before PUE; kgCO2e per million tokens. Table 2, p.24

// Grid intensity (location-based), kgCO2e per kWh.
const LB = 0.45359237 / 1000; // lb/MWh -> kg/kWh
const EGRID_SRC = 'EPA eGRID2023 (rev. 2, June 2025), subregion total output CO2e rate';
const EMBER_SRC = 'Ember (2026), 2025 data via Our World in Data; lifecycle intensity';
const EGRID = { // CO2e lb/MWh
  AKGD: ['Alaska grid', 905.109], AKMS: ['Alaska, other', 522.400], AZNM: ['Southwest (Arizona, New Mexico)', 706.189],
  CAMX: ['California', 429.983], ERCT: ['Texas (ERCOT)', 736.629], FRCC: ['Florida', 784.785], HIMS: ['Hawaii, other islands', 1133.294],
  HIOA: ['Hawaii, Oahu', 1498.947], MROE: ['Midwest East (Wisconsin)', 1404.963], MROW: ['Midwest West (Iowa, Minnesota, Dakotas)', 926.552],
  NEWE: ['New England', 543.178], NWPP: ['Northwest (Oregon, Washington, Nevada)', 635.267], NYCW: ['New York City and Westchester', 865.744],
  NYLI: ['Long Island', 1189.333], NYUP: ['Upstate New York', 242.776], PRMS: ['Puerto Rico', 1548.530], RFCE: ['Mid-Atlantic (RFC East)', 599.170],
  RFCM: ['Michigan', 975.978], RFCW: ['Ohio Valley (RFC West: Ohio, Illinois, Indiana)', 916.054], RMPA: ['Rockies (Colorado)', 1042.539],
  SPNO: ['Kansas, Missouri (SPP North)', 867.740], SPSO: ['Oklahoma (SPP South)', 875.567], SRMV: ['Mississippi Valley', 741.741],
  SRMW: ['SERC Midwest', 1248.582], SRSO: ['Southeast (Georgia, Alabama)', 846.007], SRTV: ['Tennessee Valley', 903.306],
  SRVC: ['Virginia and Carolinas', 596.326],
};
const EMBER = { // gCO2e/kWh
  IE: ['Ireland', 256.54], GB: ['United Kingdom', 217.41], FR: ['France', 41.44], DE: ['Germany', 329.65], NL: ['Netherlands', 253.56],
  BE: ['Belgium', 149.82], SE: ['Sweden', 35.26], FI: ['Finland', 57.47], IT: ['Italy', 284.78], ES: ['Spain', 153.6], CH: ['Switzerland', 39.22],
  PL: ['Poland', 588.6], CA: ['Canada', 190.72], JP: ['Japan', 477.26], KR: ['South Korea', 417.06], SG: ['Singapore', 497.09],
  AU: ['Australia', 525.18], IN: ['India', 670.13], BR: ['Brazil', 109.95], IL: ['Israel', 492.69], ZA: ['South Africa', 699.29],
  AE: ['United Arab Emirates (2024 data)', 467.51], ID: ['Indonesia (2024 data)', 680.25], MX: ['Mexico', 474.02],
};
export const GRID = {
  us_average: { label: 'U.S. average (Watershed default)', kg: 0.341, source: 'Watershed (2026) Table 2: eGRID 2024 U.S. average' },
  ...Object.fromEntries(Object.entries(EGRID).map(([k, [n, lb]]) => [`egrid:${k}`, { label: `U.S. ${n} (eGRID ${k})`, kg: lb * LB, source: EGRID_SRC }])),
  ...Object.fromEntries(Object.entries(EMBER).map(([k, [n, g]]) => [`country:${k}`, { label: n, kg: g / 1000, source: EMBER_SRC }])),
};
export const GRID_KG_PER_KWH = Object.fromEntries(Object.entries(GRID).map(([k, v]) => [k, v.kg]));

// Cloud region codes -> grid. U.S. regions by data-centre state (approximate).
const C = (keys, grid) => keys.split(' ').map(k => [k, grid]);
export const CLOUD_REGIONS = Object.fromEntries([
  ...C('us-east-1 us-east4 eastus eastus2 us-east1', 'egrid:SRVC'), ...C('us-east-2 us-east5', 'egrid:RFCW'), ...C('northcentralus', 'egrid:RFCW'),
  ...C('us-west-1 westus us-west2', 'egrid:CAMX'), ...C('us-west-2 us-west1 westus2 us-west4', 'egrid:NWPP'), ...C('westus3 us-west3', 'egrid:AZNM'),
  ...C('us-central1 centralus', 'egrid:MROW'), ...C('southcentralus us-south1', 'egrid:ERCT'), ...C('westcentralus', 'egrid:RMPA'),
  ...C('eu-west-1 northeurope', 'country:IE'), ...C('eu-west-2 uksouth ukwest europe-west2', 'country:GB'), ...C('eu-west-3 francecentral europe-west9', 'country:FR'),
  ...C('eu-central-1 germanywestcentral europe-west3', 'country:DE'), ...C('westeurope europe-west4', 'country:NL'), ...C('europe-west1', 'country:BE'),
  ...C('eu-north-1 swedencentral', 'country:SE'), ...C('europe-north1', 'country:FI'), ...C('eu-south-1 italynorth europe-west8', 'country:IT'),
  ...C('eu-south-2 spaincentral europe-southwest1', 'country:ES'), ...C('eu-central-2 switzerlandnorth europe-west6', 'country:CH'), ...C('polandcentral europe-central2', 'country:PL'),
  ...C('ca-central-1 canadacentral canadaeast northamerica-northeast1 northamerica-northeast2', 'country:CA'),
  ...C('ap-northeast-1 ap-northeast-3 japaneast japanwest asia-northeast1 asia-northeast2', 'country:JP'), ...C('ap-northeast-2 koreacentral asia-northeast3', 'country:KR'),
  ...C('ap-southeast-1 southeastasia asia-southeast1', 'country:SG'), ...C('ap-southeast-2 australiaeast australia-southeast1', 'country:AU'),
  ...C('ap-south-1 centralindia asia-south1', 'country:IN'), ...C('sa-east-1 brazilsouth southamerica-east1', 'country:BR'),
  ...C('il-central-1 israelcentral me-west1', 'country:IL'), ...C('af-south-1 southafricanorth africa-south1', 'country:ZA'),
  ...C('me-central-1 uaenorth', 'country:AE'), ...C('ap-southeast-3 asia-southeast2', 'country:ID'), ...C('mx-central-1 mexicocentral northamerica-south1', 'country:MX'),
]);
