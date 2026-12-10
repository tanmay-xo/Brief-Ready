import type { Brief } from "../types/brief";

export interface ReadinessMetrics {
  percentage: number;
  verifiedConfirmed: number;
  unverifiedCount: number;
  resolvedMissing: number;
  resolvedUnclear: number;
  totalItems: number;
  unresolvedTbcCount: number;
  unresolvedUnclearCount: number;
}

/**
 * Computes live Scope Readiness:
 * readiness = (verified Confirmed + resolved Missing + resolved Unclear) / (Confirmed + Unclear + Missing)
 * Unverified items are strictly excluded from the verified Confirmed count.
 */
export function calculateReadiness(brief: Brief | null): ReadinessMetrics {
  if (!brief) {
    return {
      percentage: 0,
      verifiedConfirmed: 0,
      unverifiedCount: 0,
      resolvedMissing: 0,
      resolvedUnclear: 0,
      totalItems: 0,
      unresolvedTbcCount: 0,
      unresolvedUnclearCount: 0,
    };
  }

  const verifiedConfirmed = brief.confirmed.filter((c) => c.verified).length;
  const unverifiedConfirmed = brief.confirmed.filter((c) => !c.verified).length;
  const unverifiedUnclear = brief.unclear.filter((u) => !u.verified).length;
  const resolvedMissing = brief.missing.filter((m) => m.resolved).length;
  const resolvedUnclear = brief.unclear.filter((u) => u.clarification.trim().length > 0).length;

  const totalItems = brief.confirmed.length + brief.unclear.length + brief.missing.length;
  const numerator = verifiedConfirmed + resolvedMissing + resolvedUnclear;
  const percentage = totalItems === 0 ? 0 : Math.round((numerator / totalItems) * 100);

  return {
    percentage,
    verifiedConfirmed,
    unverifiedCount: unverifiedConfirmed + unverifiedUnclear,
    resolvedMissing,
    resolvedUnclear,
    totalItems,
    unresolvedTbcCount: brief.missing.filter((m) => !m.resolved).length,
    unresolvedUnclearCount: brief.unclear.filter((u) => u.clarification.trim().length === 0).length,
  };
}
