import type { Company } from "@/lib/types";

export function parseFundingToMillions(funding: string): number {
  const normalized = funding.replace(/[$,\s]/g, "").toUpperCase();
  const value = Number.parseFloat(normalized);
  if (Number.isNaN(value)) return 0;

  if (normalized.endsWith("B")) return value * 1000;
  if (normalized.endsWith("M")) return value;
  if (normalized.endsWith("K")) return value / 1000;
  return value / 1000000;
}

export type FundingBucket = "0-10" | "10-30" | "30-70" | "70+";

export function inFundingBucket(company: Company, bucket: FundingBucket): boolean {
  const millions = parseFundingToMillions(company.funding);
  if (bucket === "0-10") return millions <= 10;
  if (bucket === "10-30") return millions > 10 && millions <= 30;
  if (bucket === "30-70") return millions > 30 && millions <= 70;
  return millions > 70;
}

export function estimateEmployees(company: Company): number {
  const fundingMillions = parseFundingToMillions(company.funding);
  const stageMultiplier: Record<string, number> = {
    "Pre-Seed": 18,
    Seed: 28,
    "Series A": 52,
    "Series B": 95,
    "Series C": 160
  };
  const stageBase = stageMultiplier[company.stage] ?? 40;
  const idHash = company.id.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return Math.max(8, Math.round(stageBase + fundingMillions * 2.5 + (idHash % 35)));
}
