import caRatesRaw from "@/data/ca_rates.json";
import coRatesRaw from "@/data/co_rates.json";

export type StateCode = "CA" | "CO";

export type SoftwareType =
  | "prewritten_saas"
  | "custom_software"
  | "co_negotiated"
  | "non_ca_deploy"
  | "exempt_digital";

export interface CityRate {
  city: string;
  county: string;
  stateRate: number;
  districtRate: number;
  totalRate: number;
}

export const CA_RATES: CityRate[] = caRatesRaw as CityRate[];
export const CO_RATES: CityRate[] = coRatesRaw as CityRate[];

export const CA_NEXUS_THRESHOLD = 500_000;
export const CA_DIRECT_PAY_THRESHOLD = 5_000_000;
export const CO_NEXUS_THRESHOLD = 100_000;

export const FLAGSHIP_CA_CITIES = [
  "San Francisco",
  "Los Angeles",
  "San Jose",
  "San Diego",
  "Oakland",
  "Sacramento",
] as const;

export const FLAGSHIP_CO_CITIES = [
  "Denver",
  "Boulder",
  "Colorado Springs",
  "Aurora",
] as const;

export function slugifyCity(city: string): string {
  return city
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function getCityBySlug(state: StateCode, slug: string): CityRate | undefined {
  const list = state === "CA" ? CA_RATES : CO_RATES;
  return list.find((c) => slugifyCity(c.city) === slug.toLowerCase());
}

export function getFlagshipCities(state: StateCode): CityRate[] {
  const names = state === "CA" ? FLAGSHIP_CA_CITIES : FLAGSHIP_CO_CITIES;
  const list = state === "CA" ? CA_RATES : CO_RATES;
  return names
    .map((name) => list.find((c) => c.city === name))
    .filter((c): c is CityRate => Boolean(c));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatPct(rate: number): string {
  const pct = rate * 100;
  if (Math.abs(pct * 100 - Math.round(pct * 100)) < 0.001) {
    return `${pct.toFixed(2)}%`;
  }
  return `${Number(pct.toFixed(3))}%`;
}

export interface TaxCalculationInput {
  state: StateCode;
  cityRate: CityRate;
  invoiceAmount: number;
  annualSales: number | null;
  softwareType: SoftwareType;
  exceedsFiveMillion: boolean;
}

export interface TaxCalculationResult {
  isExempt: boolean;
  exemptReason: string | null;
  effectiveRate: number;
  stateRate: number;
  localRate: number;
  totalTax: number;
  nexusStatus: "neutral" | "triggered" | "below";
  nexusLabel: string;
  nexusDescription: string;
  liabilityStatus: "vendor" | "buyer_direct_pay" | "review" | "review_direct_pay" | "exempt" | "no_nexus";
  liabilityLabel: string;
  liabilityDescription: string;
}

export function calculateSaasTax(input: TaxCalculationInput): TaxCalculationResult {
  const { state, cityRate, invoiceAmount, annualSales, softwareType, exceedsFiveMillion } =
    input;

  let isExempt = false;
  let isStateOnlyExempt = false;
  let exemptReason: string | null = null;

  if (softwareType === "custom_software") {
    isExempt = true;
    exemptReason = "Custom-software treatment selected for this estimate. Confirm the statutory definition and development facts under current state rules.";
  } else if (softwareType === "co_negotiated" && state === "CO") {
    // Keep the state portion and the local portion separate in this estimate.
    // City status alone cannot establish how each local tax is administered or
    // whether its exemption matches the state rule.
    isStateOnlyExempt = true;
    exemptReason = `Negotiated-license treatment selected for the state portion of this estimate. Confirm individual bargaining, written terms, signatures, timing, and whether each local tax follows the state exemption before relying on the local amount.`;
  } else if (softwareType === "non_ca_deploy" && state === "CA") {
    isExempt = true;
    exemptReason = "Out-of-state use selected for this estimate. Confirm sourcing, use-location records, and applicable California rules.";
  } else if (softwareType === "exempt_digital") {
    isExempt = true;
    exemptReason = "A digital-product exclusion selected for this estimate. Confirm that the product fits the applicable statutory definition and other requirements.";
  }

  const threshold = state === "CA" ? CA_NEXUS_THRESHOLD : CO_NEXUS_THRESHOLD;
  let nexusStatus: "neutral" | "triggered" | "below" = "neutral";
  let nexusLabel = "Enter Sales";
  let nexusDescription =
    state === "CA"
      ? "Enter annual California sales to test the $500,000 economic nexus threshold."
      : "Enter annual Colorado retail sales to test the $100,000 economic nexus threshold.";

  if (annualSales !== null && annualSales >= 0) {
    const pctOfThreshold = Math.round((annualSales / threshold) * 100);
    if (annualSales > threshold) {
      nexusStatus = "triggered";
      nexusLabel = "TRIGGERED";
      nexusDescription = `${formatCurrency(annualSales).replace(".00", "")} exceeds ${state} ${formatCurrency(threshold).replace(".00", "")} threshold (${pctOfThreshold}%).`;
    } else {
      nexusStatus = "below";
      nexusLabel = "Below Threshold";
      nexusDescription = `${formatCurrency(annualSales).replace(".00", "")} is at ${pctOfThreshold}% of the ${state} ${formatCurrency(threshold).replace(".00", "")} economic nexus threshold.`;
    }
  }

  const effectiveStateRate = isExempt || isStateOnlyExempt ? 0 : cityRate.stateRate;
  const effectiveLocalRate = isExempt ? 0 : cityRate.districtRate;
  const effectiveRate = isExempt
    ? 0
    : isStateOnlyExempt
      ? cityRate.districtRate
      : cityRate.totalRate;
  const totalTax = invoiceAmount > 0 ? invoiceAmount * effectiveRate : 0;

  let liabilityStatus: "vendor" | "buyer_direct_pay" | "review" | "review_direct_pay" | "exempt" | "no_nexus" = "review";
  let liabilityLabel = "Enter Sales to Review";
  let liabilityDescription =
    state === "CA"
      ? "Enter California sales to screen one nexus threshold. The seller-collection result depends on additional facts not checked here."
      : "Enter Colorado sales to screen one nexus threshold. The result depends on additional facts and local rules not checked here.";

  if (isExempt) {
    liabilityStatus = "review";
    liabilityLabel = "Selected Treatment · Verify";
    liabilityDescription = exemptReason || "The selected treatment changes this estimate. Confirm the transaction facts and applicable state requirements.";
  } else if (isStateOnlyExempt) {
    liabilityStatus = "review";
    liabilityLabel = "Review State and Local Treatment";
    liabilityDescription = exemptReason || "The selected agreement may affect state tax; verify the transaction and local home-rule treatment independently.";
  } else if (state === "CA" && exceedsFiveMillion) {
    liabilityStatus = "review_direct_pay";
    liabilityLabel = "Review Direct-Pay Eligibility";
    liabilityDescription =
      "The entered amount is over $5M. This alone does not establish a direct-payment result. Confirm qualifying 2027 sales between this retailer and purchaser, the buyer's permit and timely certificate, insurer treatment, sourcing, and any waiver before changing collection.";
  } else if (nexusStatus === "below") {
    liabilityStatus = "no_nexus";
    liabilityLabel = "Below Entered Sales Threshold";
    liabilityDescription = `The entered amount is below ${formatCurrency(threshold).replace(".00", "")}. This is not a no-nexus determination: the applicable period, related-person sales, physical presence, marketplace rules, product treatment, and other state rules are not evaluated here.`;
  }

  return {
    isExempt,
    exemptReason,
    effectiveRate,
    stateRate: effectiveStateRate,
    localRate: effectiveLocalRate,
    totalTax,
    nexusStatus,
    nexusLabel,
    nexusDescription,
    liabilityStatus,
    liabilityLabel,
    liabilityDescription,
  };
}

export const CITY_INSIGHTS: Record<string, string> = {
  "san-francisco": "Rates and tax treatment depend on the transaction and purchaser location. Use CDTFA's address lookup and review applicable sourcing and direct-pay rules before relying on a rate.",
  "los-angeles": "Rates and tax treatment depend on the transaction and purchaser location. Use CDTFA's address lookup and review applicable sourcing and direct-pay rules before relying on a rate.",
  "san-jose": "Rates and tax treatment depend on the transaction and purchaser location. Use CDTFA's address lookup and review applicable sourcing and direct-pay rules before relying on a rate.",
  "san-diego": "Rates and tax treatment depend on the transaction and purchaser location. Use CDTFA's address lookup and review applicable sourcing and direct-pay rules before relying on a rate.",
  oakland: "Rates and tax treatment depend on the transaction and purchaser location. Use CDTFA's address lookup and review applicable sourcing and direct-pay rules before relying on a rate.",
  sacramento: "Rates and tax treatment depend on the transaction and purchaser location. Use CDTFA's address lookup and review applicable sourcing and direct-pay rules before relying on a rate.",
  denver: "Colorado local rates and tax treatment can vary by address and local jurisdiction. Confirm the purchaser's street address, applicable local rules, and filing requirements with Colorado and the relevant city before relying on an estimate.",
  boulder: "Colorado local rates and tax treatment can vary by address and local jurisdiction. Confirm the purchaser's street address, applicable local rules, and filing requirements with Colorado and the relevant city before relying on an estimate.",
  "colorado-springs": "Colorado local rates and tax treatment can vary by address and local jurisdiction. Confirm the purchaser's street address, applicable local rules, and filing requirements with Colorado and the relevant city before relying on an estimate.",
  aurora: "Colorado local rates and tax treatment can vary by address and county boundary. Confirm the purchaser's street address, applicable local rules, and filing requirements with Colorado and the relevant city before relying on an estimate.",
};

export const OFFICIAL_SOURCES = {
  cdtfaRates: "https://www.cdtfa.ca.gov/taxes-and-fees/rates.aspx",
  cdtfaDataset: "https://cdtfa.ca.gov/dataportal/dataset.htm?url=SalesTaxRates",
  caSb122: "https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=202520260SB122",
  coDr1002: "https://tax.colorado.gov/DR1002",
  coHb261223: "https://leg.colorado.gov/bills/hb26-1223",
  coSuts: "https://tax.colorado.gov/SUTS-info",
  pwcCa:
    "https://www.pwc.com/us/en/services/tax/library/california-imposes-sales-and-use-tax-on-digital-products-and-saas.html",
  /** CDTFA Special Notice L-1036: sales/use tax applies to digital products from 1 Jan 2027 (first-party). */
  cdtfaL1036: "https://www.cdtfa.ca.gov/formspubs/L1036.pdf",
  /** CDTFA Tax Guide for Retailers and Purchasers of Digital Products (first-party). */
  cdtfaDigitalGuide: "https://www.cdtfa.ca.gov/industry/retailers-and-purchasers-of-digital-products/",
  hcvtCa:
    "https://www.hcvt.com/alertarticle-california-saas-sales-tax-updated-cdtfa-guidance-2027",
  rskCo: "https://rskadvisors.com/insights/colorado-saas-sales-tax-2027",
  salesTaxCo:
    "https://sales.tax/sales-tax-updates/colorado-hb-26-1223-software-saas-sales-tax-2027/",
  numeralCa: "https://www.cdtfa.ca.gov/formspubs/cdtfa95.pdf",
};
