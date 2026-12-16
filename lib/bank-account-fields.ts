import type { Prisma } from '@prisma/client';

type DbClient = {
  bankAccount: {
    findFirst: (args: {
      where: { id: string; isActive?: boolean };
    }) => Promise<{
      id: string;
      bankName: string;
      branchName: string | null;
      label: string;
    } | null>;
  };
};

export async function resolveChequeBankFields(
  db: DbClient,
  input: {
    bankAccountId?: string | null;
    bankName?: string | null;
    branchName?: string | null;
    requireAccount?: boolean;
  }
): Promise<{
  bankAccountId: string | null;
  bankName: string | null;
  branchName: string | null;
}> {
  const { bankAccountId, bankName, branchName, requireAccount = false } = input;

  if (bankAccountId) {
    const account = await db.bankAccount.findFirst({
      where: { id: bankAccountId, isActive: true },
    });
    if (!account) {
      throw new Error('Selected bank account was not found');
    }
    return {
      bankAccountId: account.id,
      bankName: account.bankName,
      branchName: account.branchName || branchName?.trim() || null,
    };
  }

  if (requireAccount) {
    throw new Error('Select a bank account to deposit this cheque into');
  }

  if (!bankName?.trim()) {
    throw new Error('Bank name is required');
  }

  return {
    bankAccountId: null,
    bankName: bankName.trim(),
    branchName: branchName?.trim() || null,
  };
}
