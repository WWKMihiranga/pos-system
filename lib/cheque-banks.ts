/** Common Sri Lankan banks for cheque / transfer pickers. */
export const CHEQUE_BANK_OPTIONS = [
  'Bank of Ceylon',
  'People\'s Bank',
  'Commercial Bank',
  'Sampath Bank',
  'Hatton National Bank',
  'Nations Trust Bank',
  'DFCC Bank',
  'Pan Asia Bank',
  'Union Bank',
  'Seylan Bank',
  'National Development Bank',
  'Cargills Bank',
  'Standard Chartered',
  'HSBC',
  'ICICI Bank',
] as const;

export const CHEQUE_BANK_OTHER = '__other__';

export function resolveChequeBankName(
  selectedBank: string,
  customBankName: string
): string {
  if (selectedBank === CHEQUE_BANK_OTHER) {
    return customBankName.trim();
  }
  return selectedBank.trim();
}
