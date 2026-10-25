import { en } from '../../i18n/locales/en';
import { fa } from '../../i18n/locales/fa';
import { zhCN } from '../../i18n/locales/zh-CN';
import { fr } from '../../i18n/locales/fr';
import { ar } from '../../i18n/locales/ar';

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

export function runI18nCompletenessTests(): { passed: number; total: number; failed: number } {
  console.log('\n======================================================');
  console.log('TradeJournal 5-Language Completeness Verification Suite');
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
    { code: 'fr', name: 'French (fr)', dict: fr, isRtl: false },
    { code: 'ar', name: 'Arabic (ar)', dict: ar, isRtl: true },
  ];

  for (const target of dictionaries) {
    console.log(`\n--- Validating ${target.name} ---`);
    const targetKeys = getAllKeys(target.dict);
    const missingKeys = masterKeys.filter((k) => !targetKeys.includes(k));

    assert(
      missingKeys.length === 0,
      `${target.name} contains all ${masterKeys.length} master keys`,
      missingKeys.length > 0 ? `Missing: ${missingKeys.slice(0, 5).join(', ')}...` : undefined
    );

    let emptyValuesCount = 0;
    for (const key of masterKeys) {
      const parts = key.split('.');
      let val: any = target.dict;
      for (const p of parts) {
        val = val?.[p];
      }
      if (typeof val !== 'string' || val.trim().length === 0) {
        emptyValuesCount++;
      }
    }

    assert(
      emptyValuesCount === 0,
      `${target.name} has zero empty translation values (0 empty found)`
    );
  }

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
