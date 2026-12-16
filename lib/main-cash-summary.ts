import { db } from '@/lib/db';
import type { CashDrawerData, MainCashSummary } from '@/lib/cash-drawer-types';
import { getDrawerTotal } from '@/lib/cash-drawer-types';

/** Incoming cheques physically held (not yet deposited to bank in Main Cash). */
export async function getChequesInRegisterTotal(): Promise<number> {
  const agg = await db.cheque.aggregate({
    where: {
      direction: 'INCOMING',
      status: 'IN_HAND',
    },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

export async function buildMainCashSummary(mainTray: CashDrawerData): Promise<MainCashSummary> {
  const cash = getDrawerTotal(mainTray);
  const chequesInRegister = await getChequesInRegisterTotal();
  return {
    cash,
    chequesInRegister,
    total: cash + chequesInRegister,
  };
}
