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

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await db.materialRecipe.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Recipe not found' }, { status: 404 });
    }

    const input = parseRecipeWriteInput(await request.json().catch(() => ({})));
    const outputCode = existing.outputMaterialId ? existing.outputCode : input.outputCode;
    const outputCategory = existing.outputCategory || 'FINISHED';

    const materials = await db.material.findMany({
      where: { id: { in: input.items.map((item) => item.materialId) } },
    });
    if (materials.length !== input.items.length) {
      return NextResponse.json(
        { success: false, error: 'One or more raw materials no longer exist' },
        { status: 400 }
      );
    }

    if (!existing.outputMaterialId) {
      const outputCodeOwner = await db.material.findUnique({ where: { code: outputCode } });
      if (outputCodeOwner) {
        return NextResponse.json(
          {
            success: false,
            error: `Output code ${outputCode} is already a raw material. Choose a new code for the finished material.`,
          },
          { status: 400 }
        );
      }
    }

    for (const material of materials) {
      if (material.id === existing.outputMaterialId || material.code === outputCode) {
        return NextResponse.json(
          {
            success: false,
            error: `${material.code} is the finished material and cannot also be an ingredient`,
          },
          { status: 400 }
        );
      }
    }

    const recipe = await db.$transaction(async (tx) => {
      if (existing.outputMaterialId) {
        const linked = await tx.material.findUnique({ where: { id: existing.outputMaterialId } });
        if (linked) {
          await tx.material.update({
            where: { id: linked.id },
            data: {
              name: input.outputName,
            },
          });
        }
      }
      await tx.materialRecipeItem.deleteMany({ where: { recipeId: id } });
      return tx.materialRecipe.update({
        where: { id },
        data: {
          code: input.code,
          name: input.name,
          notes: input.notes,
          labourCost: input.labourCost,
          outputCode,
          outputName: input.outputName,
          outputCategory,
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
    });

    return NextResponse.json({ success: true, recipe });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: recipeErrorMessage(error, 'Failed to update recipe') },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await db.materialRecipe.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Recipe not found' }, { status: 404 });
    }

    await db.materialRecipe.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: recipeErrorMessage(error, 'Failed to delete recipe') },
      { status: 400 }
    );
  }
}
