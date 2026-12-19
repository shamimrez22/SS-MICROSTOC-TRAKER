import { OpportunityScoreBreakdown, ResearchConfidence, SalesRecord } from '../types';

export interface ScoreInput {
  demandEvidence: number;
  buyerIntent: number;
  competitionSafety: number;
  seasonalTiming: number;
  countryRelevance: number;
  differentiation: number;
  marketplaceFit: number;
  category?: string;
  assetType?: string;
  salesRecords?: SalesRecord[];
  confidence?: ResearchConfidence;
}

const WEIGHTS = {
  demandEvidence: 0.19,
  buyerIntent: 0.16,
  competitionSafety: 0.14,
  seasonalTiming: 0.14,
  countryRelevance: 0.09,
  differentiation: 0.11,
  marketplaceFit: 0.09,
  personalSalesRelevance: 0.08,
};

function clampScore(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function computeOpportunityScore(input: ScoreInput): OpportunityScoreBreakdown {
  let personalSalesRelevance = 50; // Neutral baseline when no personal sales exist

  if (input.salesRecords && input.salesRecords.length > 0) {
    const validSales = input.salesRecords.filter((s) => s.status === 'Sold');
    if (validSales.length > 0) {
      const totalRev = validSales.reduce((acc, r) => acc + r.revenue, 0);
      const matchingCat = validSales.filter(
        (r) =>
          (input.category && r.category.toLowerCase().includes(input.category.toLowerCase())) ||
          (input.assetType && r.assetType === input.assetType)
      );
      const matchingRev = matchingCat.reduce((acc, r) => acc + r.revenue, 0);
      const share = totalRev > 0 ? matchingRev / totalRev : 0;
      personalSalesRelevance = clampScore(42 + share * 56);
    }
  }

  const d = clampScore(input.demandEvidence);
  const b = clampScore(input.buyerIntent);
  const c = clampScore(input.competitionSafety);
  const t = clampScore(input.seasonalTiming);
  const r = clampScore(input.countryRelevance);
  const diff = clampScore(input.differentiation);
  const mp = clampScore(input.marketplaceFit);

  let rawOverall =
    d * WEIGHTS.demandEvidence +
    b * WEIGHTS.buyerIntent +
    c * WEIGHTS.competitionSafety +
    t * WEIGHTS.seasonalTiming +
    r * WEIGHTS.countryRelevance +
    diff * WEIGHTS.differentiation +
    mp * WEIGHTS.marketplaceFit +
    personalSalesRelevance * WEIGHTS.personalSalesRelevance;

  const confidence: ResearchConfidence = input.confidence ?? (d < 45 ? 'Low' : d < 70 ? 'Medium' : 'High');

  // Lower score modestly when evidence confidence is weak so incomplete data never gets inflated scores
  if (confidence === 'Low') rawOverall *= 0.88;
  if (confidence === 'Insufficient Data') rawOverall *= 0.75;

  const overall = clampScore(rawOverall);

  const strongestFactor = [
    { label: 'buyer intent', val: b },
    { label: 'seasonal timing', val: t },
    { label: 'lower estimated saturation', val: c },
    { label: 'design differentiation', val: diff },
  ].sort((x, y) => y.val - x.val)[0];

  const reason = `Prioritization estimate driven primarily by ${strongestFactor.label} (${strongestFactor.val}/100) with ${confidence.toLowerCase()} research confidence. Not a sales forecast.`;

  return {
    demandEvidence: d,
    buyerIntent: b,
    competitionSafety: c,
    seasonalTiming: t,
    countryRelevance: r,
    differentiation: diff,
    marketplaceFit: mp,
    personalSalesRelevance,
    overall,
    confidence,
    reason,
  };
}
