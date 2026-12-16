import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET() {
  try {
    const accounts = await db.bankAccount.findMany({
      where: { isActive: true },
      orderBy: [{ bankName: 'asc' }, { label: 'asc' }],
    });

    return NextResponse.json({ success: true, accounts });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch bank accounts' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { label, bankName, accountNumber, branchName } = body;

    if (!label?.trim()) {
      return NextResponse.json({ success: false, error: 'Account label is required' }, { status: 400 });
    }
    if (!bankName?.trim()) {
      return NextResponse.json({ success: false, error: 'Bank name is required' }, { status: 400 });
    }

    const account = await db.bankAccount.create({
      data: {
        label: label.trim(),
        bankName: bankName.trim(),
        accountNumber: accountNumber?.trim() || null,
        branchName: branchName?.trim() || null,
      },
    });

    return NextResponse.json({ success: true, account }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create bank account' },
      { status: 500 }
    );
  }
}
