export interface BankAccountLike {
  id: string;
  label: string;
  bankName: string;
  accountNumber?: string | null;
  branchName?: string | null;
}

export function formatBankAccountOption(account: BankAccountLike): string {
  const tail = account.accountNumber
    ? ` · ${account.accountNumber.length > 4 ? `···${account.accountNumber.slice(-4)}` : account.accountNumber}`
    : '';
  const branch = account.branchName ? ` (${account.branchName})` : '';
  return `${account.label} — ${account.bankName}${branch}${tail}`;
}
