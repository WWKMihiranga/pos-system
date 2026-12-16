import type { StoreSettings } from '@prisma/client';
import { db } from '@/lib/db';

export const STORE_SETTINGS_ID = 'default';

export const DEFAULT_STORE_PROFILE = {
  storeName: 'Paradent Enterprises',
  storePhone: '0912292464',
  storeAddress: 'No. 03, Industrial Complex, Isuru Uyana, Indurupathwila, Baddegama',
  storeTaxId: null as string | null,
};

const profileCreateData = {
  storeName: DEFAULT_STORE_PROFILE.storeName,
  storePhone: DEFAULT_STORE_PROFILE.storePhone,
  storeAddress: DEFAULT_STORE_PROFILE.storeAddress,
  storeTaxId: DEFAULT_STORE_PROFILE.storeTaxId,
};

export async function getStoreSettings(): Promise<StoreSettings> {
  let row = await db.storeSettings.upsert({
    where: { id: STORE_SETTINGS_ID },
    update: {},
    create: {
      id: STORE_SETTINGS_ID,
      ...profileCreateData,
    },
  });

  if (!row.storeName?.trim()) {
    row = await db.storeSettings.update({
      where: { id: STORE_SETTINGS_ID },
      data: profileCreateData,
    });
  }

  return row;
}

export async function getDefaultWholesaleDiscountPercent() {
  const settings = await getStoreSettings();
  return settings.defaultWholesaleDiscountPercent;
}
