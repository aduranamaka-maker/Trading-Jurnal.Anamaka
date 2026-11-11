/**
 * Economic Calendar Event Title & Abbreviation Normalization System
 *
 * Provides a canonical mapping between macroeconomic event descriptions
 * and their universally recognized financial abbreviations (NFP, CPI, PPI, FOMC, GDP, etc.).
 *
 * Rules:
 * - High-profile indicators receive standard traders' abbreviations as their primary display name.
 * - Full official titles are preserved for subtitles and tooltips.
 * - Never invents speculative or guessing acronyms: events without recognized abbreviations
 *   use their clean standard short name.
 * - Multi-lingual search support: matches abbreviation, full name, currency, and keywords.
 */

export interface EventTitleMapping {
  abbreviation: string;
  fullTitle: string;
  category?: 'employment' | 'inflation' | 'central_bank' | 'growth' | 'business' | 'consumer' | 'holiday';
}

/**
 * Standard macroeconomic title patterns and their accepted market abbreviations.
 * Case-insensitive match on normalized title string.
 */
interface AbbreviationRule {
  pattern: RegExp;
  abbreviation: string;
  category?: EventTitleMapping['category'];
  extractPeriod?: boolean;
}

const ABBREVIATION_RULES: AbbreviationRule[] = [
  // --- Employment ---
  { pattern: /\b(non[- ]?farm payrolls?|non[- ]?farm employment change)\b/i, abbreviation: 'NFP', category: 'employment' },
  { pattern: /\b(average hourly earnings)\b/i, abbreviation: 'AHE', category: 'employment', extractPeriod: true },
  { pattern: /\b(initial jobless claims|jobless claims)\b/i, abbreviation: 'Jobless Claims', category: 'employment' },
  { pattern: /\b(continuing jobless claims)\b/i, abbreviation: 'Cont. Jobless Claims', category: 'employment' },
  { pattern: /\b(unemployment rate)\b/i, abbreviation: 'Unemployment Rate', category: 'employment' },
  { pattern: /\b(adp (?:nonfarm|national) employment)\b/i, abbreviation: 'ADP', category: 'employment' },
  { pattern: /\b(jolts job openings)\b/i, abbreviation: 'JOLTS', category: 'employment' },
  { pattern: /\b(claimant count change)\b/i, abbreviation: 'Claimant Count', category: 'employment' },
  { pattern: /\b(employment change)\b/i, abbreviation: 'Employment Change', category: 'employment' },
  { pattern: /\b(labor force participation rate)\b/i, abbreviation: 'Labor Participation', category: 'employment' },

  // --- Inflation ---
  { pattern: /\b(core consumer price index|core cpi)\b/i, abbreviation: 'Core CPI', category: 'inflation', extractPeriod: true },
  { pattern: /\b(consumer price index|cpi)\b/i, abbreviation: 'CPI', category: 'inflation', extractPeriod: true },
  { pattern: /\b(core producer price index|core ppi)\b/i, abbreviation: 'Core PPI', category: 'inflation', extractPeriod: true },
  { pattern: /\b(producer price index|ppi)\b/i, abbreviation: 'PPI', category: 'inflation', extractPeriod: true },
  { pattern: /\b(core pce price index|core pce)\b/i, abbreviation: 'Core PCE', category: 'inflation', extractPeriod: true },
  { pattern: /\b(personal consumption expenditures price index|pce price index|pce deflator)\b/i, abbreviation: 'PCE', category: 'inflation', extractPeriod: true },
  { pattern: /\b(harmonised index of consumer prices|hicp)\b/i, abbreviation: 'HICP', category: 'inflation', extractPeriod: true },
  { pattern: /\b(import price index|export price index)\b/i, abbreviation: 'Import/Export Prices', category: 'inflation' },

  // --- Central Banks & Policy Rates ---
  { pattern: /\b(federal funds rate decision|fed rate decision|fed interest rate decision)\b/i, abbreviation: 'Fed Rate Decision', category: 'central_bank' },
  { pattern: /\b(federal open market committee statement|fomc statement)\b/i, abbreviation: 'FOMC Statement', category: 'central_bank' },
  { pattern: /\b(fomc press conference)\b/i, abbreviation: 'FOMC Press Conf', category: 'central_bank' },
  { pattern: /\b(fomc (?:meeting )?minutes)\b/i, abbreviation: 'FOMC Minutes', category: 'central_bank' },
  { pattern: /\b(ecb (?:interest )?rate decision|ecb monetary policy statement)\b/i, abbreviation: 'ECB Rate Decision', category: 'central_bank' },
  { pattern: /\b(ecb press conference)\b/i, abbreviation: 'ECB Press Conf', category: 'central_bank' },
  { pattern: /\b(boe (?:official )?bank rate|boe interest rate decision)\b/i, abbreviation: 'BOE Rate Decision', category: 'central_bank' },
  { pattern: /\b(bank of japan policy rate|boj rate decision|boj interest rate)\b/i, abbreviation: 'BOJ Rate Decision', category: 'central_bank' },
  { pattern: /\b(rba (?:cash )?rate decision|rba interest rate)\b/i, abbreviation: 'RBA Rate Decision', category: 'central_bank' },
  { pattern: /\b(boc rate decision|boc interest rate)\b/i, abbreviation: 'BOC Rate Decision', category: 'central_bank' },
  { pattern: /\b(snb (?:policy )?rate decision|snb interest rate)\b/i, abbreviation: 'SNB Rate Decision', category: 'central_bank' },
  { pattern: /\b(rbnz (?:official cash )?rate decision|rbnz interest rate)\b/i, abbreviation: 'RBNZ Rate Decision', category: 'central_bank' },
  { pattern: /\b(pboc (?:loan prime rate|lpr))\b/i, abbreviation: 'PBOC LPR', category: 'central_bank' },
  { pattern: /\b(interest rate decision)\b/i, abbreviation: 'Rate Decision', category: 'central_bank' },

  // --- Economic Growth & Consumer ---
  { pattern: /\b(gross domestic product|gdp)\b/i, abbreviation: 'GDP', category: 'growth', extractPeriod: true },
  { pattern: /\b(core retail sales)\b/i, abbreviation: 'Core Retail Sales', category: 'consumer', extractPeriod: true },
  { pattern: /\b(retail sales)\b/i, abbreviation: 'Retail Sales', category: 'consumer', extractPeriod: true },
  { pattern: /\b(personal spending|personal income)\b/i, abbreviation: 'Personal Income/Spending', category: 'consumer', extractPeriod: true },
  { pattern: /\b(michigan consumer sentiment|uom consumer sentiment)\b/i, abbreviation: 'UoM Sentiment', category: 'consumer' },
  { pattern: /\b(cb consumer confidence|consumer confidence)\b/i, abbreviation: 'Consumer Confidence', category: 'consumer' },
  { pattern: /\b(durable goods orders|core durable goods)\b/i, abbreviation: 'Durable Goods', category: 'business', extractPeriod: true },
  { pattern: /\b(factory orders)\b/i, abbreviation: 'Factory Orders', category: 'business' },
  { pattern: /\b(trade balance|balance of trade)\b/i, abbreviation: 'Trade Balance', category: 'growth' },
  { pattern: /\b(current account)\b/i, abbreviation: 'Current Account', category: 'growth' },
  { pattern: /\b(industrial production)\b/i, abbreviation: 'Industrial Prod', category: 'business', extractPeriod: true },
  { pattern: /\b(manufacturing production)\b/i, abbreviation: 'Mfg Production', category: 'business', extractPeriod: true },
  { pattern: /\b(building permits)\b/i, abbreviation: 'Building Permits', category: 'growth' },
  { pattern: /\b(housing starts)\b/i, abbreviation: 'Housing Starts', category: 'growth' },
  { pattern: /\b(existing home sales|new home sales)\b/i, abbreviation: 'Home Sales', category: 'growth' },

  // --- Business Activity & PMIs ---
  { pattern: /\b(ism manufacturing pmi)\b/i, abbreviation: 'ISM Manufacturing PMI', category: 'business' },
  { pattern: /\b(ism services pmi|ism non[- ]manufacturing pmi)\b/i, abbreviation: 'ISM Services PMI', category: 'business' },
  { pattern: /\b(s&p global manufacturing pmi|manufacturing pmi)\b/i, abbreviation: 'Manufacturing PMI', category: 'business' },
  { pattern: /\b(s&p global services pmi|services pmi)\b/i, abbreviation: 'Services PMI', category: 'business' },
  { pattern: /\b(composite pmi)\b/i, abbreviation: 'Composite PMI', category: 'business' },
  { pattern: /\b(chicago pmi)\b/i, abbreviation: 'Chicago PMI', category: 'business' },
  { pattern: /\b(zew economic sentiment)\b/i, abbreviation: 'ZEW Sentiment', category: 'business' },
  { pattern: /\b(ifo business climate)\b/i, abbreviation: 'Ifo Business Climate', category: 'business' },
  { pattern: /\b(tankan large manufacturing index|tankan index)\b/i, abbreviation: 'Tankan Index', category: 'business' },

  // --- Holidays ---
  { pattern: /\b(bank holiday|market holiday|public holiday)\b/i, abbreviation: 'Market Holiday', category: 'holiday' },
];

/**
 * Extracts period tokens like MoM, YoY, QoQ, Prel, Final from titles.
 */
function extractPeriodSuffix(title: string): string {
  const match = title.match(/\b(MoM|YoY|QoQ|Annualized|Prelim(?:inary)?|Final|Flash)\b/i);
  return match ? match[1].toUpperCase() : '';
}

/**
 * Resolves standard abbreviation and clean presentation title for any event.
 */
export function resolveEventTitle(
  rawTitle: string,
  currency?: string
): { abbreviation: string; fullTitle: string; periodSuffix?: string } {
  const cleanTitle = (rawTitle || '').trim();
  if (!cleanTitle) {
    return { abbreviation: 'Economic Event', fullTitle: 'Economic Event' };
  }

  // Check currency prefix if central bank rate decision
  for (const rule of ABBREVIATION_RULES) {
    if (rule.pattern.test(cleanTitle)) {
      const suffix = rule.extractPeriod ? extractPeriodSuffix(cleanTitle) : '';
      let abbr = rule.abbreviation;

      // Specialize rate decision with currency if generic
      if (abbr === 'Rate Decision' && currency) {
        abbr = `${currency} Rate Decision`;
      }

      if (suffix && !abbr.includes(suffix)) {
        abbr = `${abbr} ${suffix}`;
      }

      return {
        abbreviation: abbr,
        fullTitle: cleanTitle,
        periodSuffix: suffix || undefined,
      };
    }
  }

  // If no predefined abbreviation, check if title is already concise (< 24 chars)
  if (cleanTitle.length <= 26) {
    return {
      abbreviation: cleanTitle,
      fullTitle: cleanTitle,
    };
  }

  // If title contains colon or dash, split to create sensible short label
  if (cleanTitle.includes(':')) {
    const parts = cleanTitle.split(':');
    return {
      abbreviation: parts[0].trim(),
      fullTitle: cleanTitle,
    };
  }

  if (cleanTitle.includes(' - ')) {
    const parts = cleanTitle.split(' - ');
    return {
      abbreviation: parts[0].trim(),
      fullTitle: cleanTitle,
    };
  }

  return {
    abbreviation: cleanTitle,
    fullTitle: cleanTitle,
  };
}

/**
 * Multi-keyword search matcher supporting abbreviations, full titles, currency, and synonyms.
 */
export function matchEventSearch(
  eventTitle: string,
  eventCurrency: string,
  searchQuery: string
): boolean {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return true;

  const { abbreviation, fullTitle } = resolveEventTitle(eventTitle, eventCurrency);

  // Direct matches on title, abbreviation, currency
  if (
    abbreviation.toLowerCase().includes(q) ||
    fullTitle.toLowerCase().includes(q) ||
    eventCurrency.toLowerCase().includes(q)
  ) {
    return true;
  }

  // Cross-reference common synonyms
  if (q === 'nfp' && /non[- ]?farm/i.test(fullTitle)) return true;
  if (q === 'cpi' && /consumer price/i.test(fullTitle)) return true;
  if (q === 'ppi' && /producer price/i.test(fullTitle)) return true;
  if (q === 'pce' && /personal consumption/i.test(fullTitle)) return true;
  if (q === 'fomc' && /federal (?:funds|open market)/i.test(fullTitle)) return true;
  if (q === 'gdp' && /gross domestic product/i.test(fullTitle)) return true;
  if (q === 'rates' || q === 'rate' || q === 'interest rate') {
    if (/rate decision|interest rate|funds rate|cash rate/i.test(fullTitle)) return true;
  }
  if (q === 'jobs' || q === 'employment') {
    if (/jobless|employment|payrolls|adp|unemployment/i.test(fullTitle)) return true;
  }
  if (q === 'inflation') {
    if (/cpi|ppi|pce|inflation|price index/i.test(fullTitle)) return true;
  }

  return false;
}
