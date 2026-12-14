export type DonationCurrencyId = 'usdt' | 'trx';

export interface DonationCurrencyOption {
  id: DonationCurrencyId;
  symbol: 'USDT' | 'TRX';
  displayNameKey: string;
  networkLabelKey: string;
  networkShort: string;
  walletAddress: string;
}

/**
 * Centralized wallet address for voluntary TradeJournal development support.
 * Defined in a single source of truth so future updates require changing only this constant.
 */
export const DONATION_WALLET_ADDRESS = 'TDLRZy6pSZfj763Jm2EMH4XMoVtc72qNwD' as const;

export const DONATION_CURRENCIES: readonly DonationCurrencyOption[] = [
  {
    id: 'usdt',
    symbol: 'USDT',
    displayNameKey: 'support.currencyUsdtName',
    networkLabelKey: 'support.networkTrc20',
    networkShort: 'TRC20 (TRON)',
    walletAddress: DONATION_WALLET_ADDRESS,
  },
  {
    id: 'trx',
    symbol: 'TRX',
    displayNameKey: 'support.currencyTrxName',
    networkLabelKey: 'support.networkTron',
    networkShort: 'TRON',
    walletAddress: DONATION_WALLET_ADDRESS,
  },
] as const;

export function getDonationCurrency(id: DonationCurrencyId): DonationCurrencyOption {
  return DONATION_CURRENCIES.find((c) => c.id === id) ?? DONATION_CURRENCIES[0];
}
