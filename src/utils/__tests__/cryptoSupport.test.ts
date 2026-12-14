import QRCode from 'qrcode';
import {
  DONATION_CURRENCIES,
  DONATION_WALLET_ADDRESS,
  getDonationCurrency,
} from '../../config/donation';
import { generateQrCodeMatrix } from '../../components/support/WalletQrCode';
import { copyTextToClipboard } from '../clipboard';
import { en } from '../../i18n/locales/en';
import { fa } from '../../i18n/locales/fa';
import { ar } from '../../i18n/locales/ar';
import { fr } from '../../i18n/locales/fr';
import { zhCN } from '../../i18n/locales/zh-CN';

export async function runCryptoSupportTests() {
  console.log('\n======================================================');
  console.log('Crypto Support / Donation System Test Suite');
  console.log('======================================================');

  let passed = 0;
  let total = 0;
  let failed = 0;

  function assert(cond: boolean, msg: string, detail?: string) {
    total++;
    if (cond) {
      console.log(`  ✓ PASS: ${msg}`);
      passed++;
    } else {
      failed++;
      console.error(`  ✗ FAIL: ${msg}${detail ? ` (${detail})` : ''}`);
    }
  }

  // 1. Wallet & Currency Config Checks
  const expectedWallet = 'TDLRZy6pSZfj763Jm2EMH4XMoVtc72qNwD';
  assert(
    DONATION_WALLET_ADDRESS === expectedWallet,
    `Centralized wallet address matches exact TRON address ${expectedWallet}`
  );
  assert(
    DONATION_CURRENCIES.length === 2,
    'Only 2 currencies (USDT and TRX) are supported in v1'
  );

  const usdt = getDonationCurrency('usdt');
  const trx = getDonationCurrency('trx');
  assert(
    usdt.symbol === 'USDT' &&
      usdt.networkShort === 'TRC20 (TRON)' &&
      usdt.walletAddress === expectedWallet,
    'USDT option uses TRC20 (TRON) network and exact centralized wallet address'
  );
  assert(
    trx.symbol === 'TRX' &&
      trx.networkShort === 'TRON' &&
      trx.walletAddress === expectedWallet,
    'TRX option uses TRON network and exact centralized wallet address'
  );

  // 2. Real QR Code Generation & Payload Integrity Check
  const decodeSegments = (qr: any) =>
    qr.segments
      .map((seg: any) =>
        typeof seg.data === 'string' ? seg.data : Buffer.from(seg.data).toString('utf8')
      )
      .join('');

  const usdtQrRaw = QRCode.create(usdt.walletAddress, { errorCorrectionLevel: 'M' });
  const trxQrRaw = QRCode.create(trx.walletAddress, { errorCorrectionLevel: 'M' });
  const usdtSegmentData = decodeSegments(usdtQrRaw);
  const trxSegmentData = decodeSegments(trxQrRaw);

  assert(
    usdtSegmentData === expectedWallet,
    'USDT QR Code encodes exact unmodified wallet address without extra prefixes'
  );
  assert(
    trxSegmentData === expectedWallet,
    'TRX QR Code encodes exact unmodified wallet address without extra prefixes'
  );

  const usdtMatrix = generateQrCodeMatrix(usdt.walletAddress);
  const trxMatrix = generateQrCodeMatrix(trx.walletAddress);
  assert(
    usdtMatrix.size >= 25 &&
      usdtMatrix.modules.length === usdtMatrix.size * usdtMatrix.size &&
      usdtMatrix.modules.some(Boolean),
    `Valid dynamic QR matrix generated (${usdtMatrix.size}x${usdtMatrix.size})`
  );
  assert(
    JSON.stringify(usdtMatrix) === JSON.stringify(trxMatrix),
    'USDT and TRX produce identical valid QR matrices for the shared wallet address'
  );

  // 3. Clipboard Copy Tests (Navigator Clipboard API + Legacy Android/Windows Fallback)
  const originalNavigator = (globalThis as any).navigator;
  const originalDocument = (globalThis as any).document;

  try {
    // 3A. Modern navigator.clipboard path
    let clipboardWritten = '';
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          writeText: async (txt: string) => {
            clipboardWritten = txt;
          },
        },
      },
    });
    const okModern = await copyTextToClipboard(expectedWallet);
    assert(
      okModern && clipboardWritten === expectedWallet,
      'copyTextToClipboard copies exact address via navigator.clipboard'
    );

    // 3B. Fallback path when navigator.clipboard throws (e.g. Android WebView / non-HTTPS)
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          writeText: async () => {
            throw new Error('Clipboard API blocked');
          },
        },
      },
    });

    let appendedNode: any = null;
    let execCommandCalledWith = '';
    let selectedRange: [number, number] | null = null;
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        createElement: (_tag: string) => ({
          value: '',
          style: {},
          setAttribute: () => {},
          focus: () => {},
          select: () => {},
          setSelectionRange: (start: number, end: number) => {
            selectedRange = [start, end];
          },
        }),
        body: {
          appendChild: (node: any) => {
            appendedNode = node;
          },
          removeChild: () => {},
        },
        execCommand: (cmd: string) => {
          execCommandCalledWith = cmd;
          return true;
        },
      },
    });

    const okFallback = await copyTextToClipboard(expectedWallet);
    assert(
      okFallback &&
        execCommandCalledWith === 'copy' &&
        appendedNode?.value === expectedWallet &&
        selectedRange?.[0] === 0 &&
        selectedRange?.[1] === expectedWallet.length,
      'copyTextToClipboard falls back cleanly to textarea + setSelectionRange + execCommand("copy")'
    );
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: originalDocument,
    });
  }

  // 4. Multilingual Localization Completeness (en, fa, ar, fr, zh-CN)
  const locales = [
    { code: 'en', data: en },
    { code: 'fa', data: fa },
    { code: 'ar', data: ar },
    { code: 'fr', data: fr },
    { code: 'zh-CN', data: zhCN },
  ];

  const requiredSupportKeys = Object.keys(en.support) as Array<keyof typeof en.support>;
  for (const loc of locales) {
    const missing = requiredSupportKeys.filter((k) => {
      const val = (loc.data as any).support?.[k];
      return typeof val !== 'string' || val.trim().length === 0;
    });
    assert(
      missing.length === 0 && Boolean((loc.data as any).settings?.supportTitle),
      `Locale "${loc.code}" has all ${requiredSupportKeys.length} support keys and settings.supportTitle`,
      missing.length > 0 ? `Missing: ${missing.join(', ')}` : undefined
    );
  }

  assert(
    fa.settings.supportTitle === 'حمایت از توسعه پروژه' &&
      en.settings.supportTitle === 'Support TradeJournal' &&
      fa.support.chooseCurrencyCta === 'انتخاب ارز پرداختی' &&
      en.support.addressCopiedMessage === 'Address copied successfully' &&
      fa.support.addressCopiedMessage === 'آدرس کیف پول کپی شد.',
    'Exact required Persian and English titles, CTAs, and copy feedback strings match specification'
  );

  console.log('\n======================================================');
  console.log(`Crypto Support Summary: ${passed}/${total} passed (${failed} failed)`);
  console.log('======================================================\n');
  return { passed, total, failed };
}

if (process.argv[1]?.endsWith('cryptoSupport.test.ts')) {
  runCryptoSupportTests().then(({ failed }) => {
    if (failed > 0) process.exit(1);
  });
}
