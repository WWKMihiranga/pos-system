import { NextResponse } from 'next/server';
import { deductMainCashInTx } from '@/lib/cash-drawer-server';
import { db } from '@/lib/db';
import { materialRecipeInclude } from '@/lib/material-recipe-query';
import { parseBatchCount, parseRecipeRunOverride, previewRecipeCost } from '@/lib/material-recipes';

export const maxDuration = 60;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const override = parseRecipeRunOverride(body);
    const batches = override ? 1 : parseBatchCount((body as { batches?: unknown }).batches);

    const recipe = await db.materialRecipe.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!recipe) {
      return NextResponse.json({ success: false, error: 'Recipe not found' }, { status: 404 });
    }
    if (!override && recipe.items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'This recipe has no raw materials' },
        { status: 400 }
      );
    }

    const runItems = override
      ? override.items
      : recipe.items.map((item) => ({ materialId: item.materialId, quantity: item.quantity }));
    const runLabour = override ? override.labourCost : recipe.labourCost;
    const runOutputQuantity = override ? override.outputQuantity : recipe.outputQuantity;

    const result = await db.$transaction(async (tx) => {
      const materials = await tx.material.findMany({
        where: { id: { in: runItems.map((item) => item.materialId) } },
      });
      const byId = new Map(materials.map((material) => [material.id, material]));
      const qtyById = new Map(runItems.map((item) => [item.materialId, item.quantity]));

      for (const item of runItems) {
        if (!byId.has(item.materialId)) {
          throw new Error('One or more raw materials no longer exist');
        }
      }

      const preview = previewRecipeCost(
        runItems.map((item) => {
          const material = byId.get(item.materialId)!;
          return {
            materialId: material.id,
            code: material.code,
            name: material.name,
            unit: material.unit,
            quantity: qtyById.get(item.materialId) || 0,
            unitCost: material.unitCost,
            stockQuantity: material.stockQuantity,
          };
        }),
        runLabour,
        runOutputQuantity,
        batches
      );

      for (const line of preview.lines) {
        const available = line.stockQuantity ?? 0;
        if (available + 1e-9 < line.quantity) {
          throw new Error(
            `Not enough ${line.code} — need ${line.quantity} ${line.unit}, have ${available} ${line.unit}`
          );
        }
        if (line.materialId === recipe.outputMaterialId || line.code === recipe.outputCode) {
          throw new Error(`${line.code} is the finished material and cannot also be consumed`);
        }
      }

      if (preview.labourCost > 0) {
        await deductMainCashInTx(
          tx,
          preview.labourCost,
          `Recipe labour · ${recipe.code} ${recipe.name}`
        );
      }

      for (const line of preview.lines) {
        const consumed = await tx.material.updateMany({
          where: {
            id: line.materialId,
            stockQuantity: { gte: line.quantity },
          },
          data: { stockQuantity: { decrement: line.quantity } },
        });
        if (consumed.count !== 1) {
          throw new Error(`Not enough ${line.code} to produce this batch`);
        }
      }

      const linked = recipe.outputMaterialId
        ? await tx.material.findUnique({ where: { id: recipe.outputMaterialId } })
        : null;
      const existingOutput =
        linked ?? (await tx.material.findUnique({ where: { code: recipe.outputCode } }));

      if (existingOutput && preview.lines.some((line) => line.materialId === existingOutput.id)) {
        throw new Error(`${existingOutput.code} is both an ingredient and the finished material`);
      }
      if (existingOutput && !recipe.outputMaterialId && existingOutput.code === recipe.outputCode) {
        throw new Error(
          `Output code ${recipe.outputCode} is already a raw material. Edit the recipe and choose a new code.`
        );
      }

      let outputMaterial;
      if (existingOutput && recipe.outputMaterialId) {
        const newStock = existingOutput.stockQuantity + preview.outputQuantity;
        const newUnitCost =
          newStock > 0
            ? (existingOutput.stockQuantity * existingOutput.unitCost + preview.totalCost) / newStock
            : preview.unitCost;
        outputMaterial = await tx.material.update({
          where: { id: existingOutput.id },
          data: {
            stockQuantity: { increment: preview.outputQuantity },
            unitCost: newUnitCost,
          },
        });
      } else {
        outputMaterial = await tx.material.create({
          data: {
            code: recipe.outputCode,
            name: recipe.outputName,
            category: recipe.outputCategory || 'FINISHED',
            unit: recipe.outputUnit,
            stockQuantity: preview.outputQuantity,
            reorderPoint: 0,
            unitCost: preview.unitCost,
            notes: `Produced from recipe ${recipe.name} (${recipe.code})`,
          },
        });
      }

      await tx.materialRecipeRun.create({
        data: {
          recipeId: recipe.id,
          batches,
          outputQuantity: preview.outputQuantity,
          materialCost: preview.materialCost,
          labourCost: preview.labourCost,
          totalCost: preview.totalCost,
          unitCost: preview.unitCost,
          outputMaterialId: outputMaterial.id,
          outputCode: outputMaterial.code,
          outputName: outputMaterial.name,
          lines: {
            create: preview.lines.map((line) => ({
              materialId: line.materialId,
              materialCode: line.code,
              materialName: line.name,
              unit: line.unit,
              quantity: line.quantity,
              unitCost: line.unitCost,
              totalCost: line.lineCost,
            })),
          },
        },
      });

      const updatedRecipe = await tx.materialRecipe.update({
        where: { id: recipe.id },
        data: { outputMaterialId: outputMaterial.id },
        include: materialRecipeInclude,
      });

      const touched = await tx.material.findMany({
        where: {
          id: { in: [...preview.lines.map((line) => line.materialId), outputMaterial.id] },
        },
      });

      return { recipe: updatedRecipe, outputMaterial, materials: touched, preview };
    }, { maxWait: 10_000, timeout: 30_000 });

    return NextResponse.json({ success: true, ...result });
  } catch (error: unknown) {
    const code =
      error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : '';
    const message =
      code === 'P2002'
        ? 'Output code is already used. Edit the recipe and choose a new code.'
        : error instanceof Error
          ? error.message
          : 'Failed to produce from recipe';
    const status = message === 'Recipe not found' ? 404 : 400;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
