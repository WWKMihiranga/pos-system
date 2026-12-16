import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET() {
  try {
    const types = await db.materialType.findMany({
      orderBy: { code: 'asc' },
    });

    return NextResponse.json({ success: true, materialTypes: types });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch material types' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { code, name, description, defaultUnit } = body;

    if (!code || !name) {
      return NextResponse.json(
        { success: false, error: 'Type code and name are required' },
        { status: 400 }
      );
    }

    const cleanCode = code.toUpperCase().trim().replace(/\s+/g, '_');

    const materialType = await db.materialType.upsert({
      where: { code: cleanCode },
      update: {
        name: name.trim(),
        description: description ? description.trim() : null,
        defaultUnit: defaultUnit || 'PCS',
      },
      create: {
        code: cleanCode,
        name: name.trim(),
        description: description ? description.trim() : null,
        defaultUnit: defaultUnit || 'PCS',
      },
    });

    return NextResponse.json({ success: true, materialType }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create material type' },
      { status: 500 }
    );
  }
}
