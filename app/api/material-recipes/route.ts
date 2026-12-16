import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { materialRecipeInclude } from '@/lib/material-recipe-query';
import { parseRecipeWriteInput } from '@/lib/material-recipes';

function recipeErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'code' in error && (error as { code: unknown }).code === 'P2002') {
    return 'A recipe with this code already exists';
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

async function assertRecipeMaterials(input: ReturnType<typeof parseRecipeWriteInput>, outputMaterialId?: string | null) {
  const materials = await db.material.findMany({
    where: { id: { in: input.items.map((item) => item.materialId) } },
  });
  if (materials.length !== input.items.length) {
    throw new Error('One or more raw materials no longer exist');
  }

  const outputCodeOwner = await db.material.findUnique({ where: { code: input.outputCode } });
  if (outputCodeOwner && outputCodeOwner.id !== outputMaterialId) {
    throw new Error(
      `Output code ${input.outputCode} is already a raw material. Choose a new code for the finished material.`
    );
  }

  for (const material of materials) {
    if (material.id === outputMaterialId || material.code === input.outputCode) {
      throw new Error(`${material.code} is the finished material and cannot also be an ingredient`);
    }
  }

  return { materials };
}

export async function GET() {
  try {
    const recipes = await db.materialRecipe.findMany({
      include: materialRecipeInclude,
      orderBy: { code: 'asc' },
    });
    return NextResponse.json({ success: true, recipes });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: recipeErrorMessage(error, 'Failed to load recipes') },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const input = parseRecipeWriteInput(await request.json().catch(() => ({})));
    await assertRecipeMaterials(input);

    const recipe = await db.materialRecipe.create({
      data: {
        code: input.code,
        name: input.name,
        notes: input.notes,
        labourCost: input.labourCost,
        outputCode: input.outputCode,
        outputName: input.outputName,
        outputCategory: input.outputCategory,
        outputUnit: input.outputUnit,
        outputQuantity: input.outputQuantity,
        items: {
          create: input.items.map((item) => ({
            materialId: item.materialId,
            quantity: item.quantity,
          })),
        },
      },
      include: materialRecipeInclude,
    });

    return NextResponse.json({ success: true, recipe }, { status: 201 });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: recipeErrorMessage(error, 'Failed to save recipe') },
      { status: 400 }
    );
  }
}
