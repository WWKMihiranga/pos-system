import type { Prisma } from '@prisma/client';

export const materialRecipeInclude = {
  items: {
    include: { material: true },
    orderBy: { id: 'asc' as const },
  },
  outputMaterial: true,
  runs: {
    orderBy: { createdAt: 'desc' as const },
    take: 8,
    include: {
      lines: { orderBy: { id: 'asc' as const } },
    },
  },
} satisfies Prisma.MaterialRecipeInclude;
