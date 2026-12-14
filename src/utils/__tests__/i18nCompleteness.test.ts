import { en } from '../../i18n/locales/en';
import { fa } from '../../i18n/locales/fa';
import { zhCN } from '../../i18n/locales/zh-CN';
import { ar } from '../../i18n/locales/ar';

import { resolveDateLocale } from '../../i18n/staticTranslate';
import { TIMEZONE_OPTIONS } from '../timezoneUtils';

function getAllKeys(obj: Record<string, any>, prefix = ''): string[] {
  let keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys = keys.concat(getAllKeys(value, fullPath));
    } else {
      keys.push(fullPath);
    }
  }
  return keys;
}

function getByPath(obj: Record<string, any>, dotPath: string): unknown {
  return dotPath.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object') return (acc as Record<string, unknown>)[part];
    return undefined;
  }, obj);
}

export function runI18nCompletenessTests(): { passed: number; total: number; failed: number } {
  console.log('\n======================================================');
  console.log('TradeJournal 4-Language Completeness Verification Suite');
  console.log('======================================================\n');

  let passed = 0;
  let failed = 0;
  let total = 0;

  function assert(condition: boolean, msg: string, detail?: string) {
    total++;
    if (condition) {
      passed++;
      console.log(`  ✓ PASS: ${msg}`);
    } else {
      failed++;
      console.error(`  ✗ FAIL: ${msg} ${detail ? `(${detail})` : ''}`);
    }
  }

  const masterKeys = getAllKeys(en);
  assert(masterKeys.length > 200, `English master dictionary has comprehensive key count (${masterKeys.length} keys)`);

  const dictionaries = [
    { code: 'fa', name: 'Persian (fa)', dict: fa, isRtl: true },
    { code: 'zh-CN', name: 'Simplified Chinese (zh-CN)', dict: zhCN, isRtl: false },
    { code: 'ar', name: 'Arabic (ar)', dict: ar, isRtl: true },
  ];

  for (const target of dictionaries) {
    console.log(`\n--- Validating ${target.name} ---`);
    const targetKeys = getAllKeys(target.dict);
    const missingKeys = masterKeys.filter((k) => !targetKeys.includes(k));
    const extraKeys = targetKeys.filter((k) => !masterKeys.includes(k));

    assert(
      missingKeys.length === 0,
      `${target.name} contains all ${masterKeys.length} master keys`,
      missingKeys.length > 0 ? `Missing: ${missingKeys.slice(0, 5).join(', ')}...` : undefined
    );

    assert(
      extraKeys.length === 0,
      `${target.name} has zero extra orphaned keys`,
      extraKeys.length > 0 ? `Extra: ${extraKeys.slice(0, 5).join(', ')}...` : undefined
    );

    let emptyValuesCount = 0;
    for (const key of masterKeys) {
      const val = getByPath(target.dict, key);
      if (typeof val !== 'string' || val.trim().length === 0) {
        emptyValuesCount++;
      }
    }

    assert(
      emptyValuesCount === 0,
      `${target.name} has zero empty translation values (0 empty found)`
    );
  }

  console.log('\n--- Arabic (ar) Quality, Orthography & Locale Hygiene ---');

  const persianOnlyCharRegex = /[\u067E\u0686\u0698\u06AF\u06A9\u06CC\u200C]/;
  const persianHits: string[] = [];
  const placeholderMismatches: string[] = [];

  for (const key of masterKeys) {
    const enVal = String(getByPath(en, key) ?? '');
    const arVal = String(getByPath(ar, key) ?? '');

    if (persianOnlyCharRegex.test(arVal)) {
      persianHits.push(key);
    }

    const enPh = (enVal.match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
    const arPh = (arVal.match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
    if (enPh !== arPh) {
      placeholderMismatches.push(`${key} (${enPh} != ${arPh})`);
    }
  }

  assert(
    persianHits.length === 0,
    'Arabic dictionary contains zero Persian-specific characters (پ چ ژ گ ک ی ZWNJ)',
    persianHits.length > 0 ? `Found in: ${persianHits.join(', ')}` : undefined
  );

  assert(
    placeholderMismatches.length === 0,
    'Arabic dictionary matches all interpolation placeholders from English master',
    placeholderMismatches.length > 0 ? placeholderMismatches.slice(0, 5).join('; ') : undefined
  );

  assert(
    resolveDateLocale('ar') === 'ar-EG',
    'Arabic date formatting resolves to Gregorian ar-EG locale (never Hijri ar-SA)'
  );

  assert(
    TIMEZONE_OPTIONS.every(
      (opt) =>
        Boolean(opt.labelKey) &&
        typeof ar.economicCalendar.tzLabels[opt.labelKey!] === 'string' &&
        ar.economicCalendar.tzLabels[opt.labelKey!].trim().length > 0
    ),
    'All timezone selector options have non-empty Arabic labels'
  );

  assert(
    ar.common.long === 'شراء' &&
      ar.common.short === 'بيع' &&
      ar.trades.stopLoss === 'وقف الخسارة' &&
      ar.trades.takeProfit === 'جني الأرباح' &&
      ar.trades.incompleteBadge === 'غير مكتملة' &&
      ar.replay.entryMarkerLabel === 'الدخول' &&
      ar.replay.exitMarkerLabel === 'الخروج' &&
      ar.support.chooseCurrencyCta === 'اختر عملة الدفع',
    'Core Arabic MSA trading terminology is accurate and consistent'
  );

  console.log(`\nI18n Tests Summary: ${passed}/${total} passed (${failed} failed).\n`);
  return { passed, total, failed };
}

// Auto-run if executed directly via tsx
if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('i18nCompleteness')) {
  const result = runI18nCompletenessTests();
  if (result.failed > 0) {
    process.exit(1);
  }
}
