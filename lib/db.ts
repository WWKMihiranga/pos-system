import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaSchemaGeneration?: number;
};

/** Bump when the Prisma schema or client options change so dev HMR does not keep a stale client. */
const PRISMA_SCHEMA_GENERATION = 5;

/** Drop cached client after schema changes (dev hot reload keeps old Prisma delegates). */
function isCachedPrismaClient(client: PrismaClient | undefined): client is PrismaClient {
  if (globalForPrisma.prismaSchemaGeneration !== PRISMA_SCHEMA_GENERATION) {
    return false;
  }
  const delegates = client as Record<string, unknown> | undefined;
  return Boolean(
    delegates?.cheque &&
      delegates?.bankAccount &&
      delegates?.wholesalePayment &&
      delegates?.productionLineOutput &&
      delegates?.materialRecipe
  );
}

export const db = isCachedPrismaClient(globalForPrisma.prisma)
  ? globalForPrisma.prisma
  : new PrismaClient({
      // Interactive transactions default to 5s. On Vercel that expires while a
      // remote Postgres query is still in flight, and the next statement fails
      // with "Transaction not found".
      transactionOptions: {
        maxWait: 10_000,
        timeout: 20_000,
      },
    });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = db;
  globalForPrisma.prismaSchemaGeneration = PRISMA_SCHEMA_GENERATION;
}
