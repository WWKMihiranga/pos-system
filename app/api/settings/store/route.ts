import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getStoreSettings, STORE_SETTINGS_ID } from '@/lib/store-settings';

function parseDiscount(value: unknown): number | null {
  const discount = parseFloat(String(value));
  if (Number.isNaN(discount) || discount < 0 || discount > 100) {
    return null;
  }
  return discount;
}

function optionalString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed || null;
}

export async function GET() {
  try {
    const settings = await getStoreSettings();
    return NextResponse.json({ success: true, settings });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch store settings' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const data: Record<string, unknown> = {};

    if (body.defaultWholesaleDiscountPercent !== undefined) {
      const discount = parseDiscount(body.defaultWholesaleDiscountPercent);
      if (discount === null) {
        return NextResponse.json(
          { success: false, error: 'Default discount must be between 0 and 100' },
          { status: 400 }
        );
      }
      data.defaultWholesaleDiscountPercent = discount;
    }

    if (body.storeName !== undefined) data.storeName = optionalString(body.storeName);
    if (body.storePhone !== undefined) data.storePhone = optionalString(body.storePhone);
    if (body.storeAddress !== undefined) data.storeAddress = optionalString(body.storeAddress);
    if (body.storeTaxId !== undefined) data.storeTaxId = optionalString(body.storeTaxId);

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { success: false, error: 'No settings provided to update' },
        { status: 400 }
      );
    }

    const settings = await db.storeSettings.upsert({
      where: { id: STORE_SETTINGS_ID },
      update: data,
      create: {
        id: STORE_SETTINGS_ID,
        ...data,
      },
    });

    return NextResponse.json({ success: true, settings });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update store settings' },
      { status: 500 }
    );
  }
}
