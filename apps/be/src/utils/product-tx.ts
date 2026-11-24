import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { databaseObject } from '../prisma/sql';
import { lockEvaluationCategory } from './evaluation-result';

export async function lockProductRow(
  tx: Prisma.TransactionClient,
  productId: string,
): Promise<void> {
  await tx.$queryRaw(
    Prisma.sql`SELECT "id" FROM ${databaseObject('products')} WHERE "id" = ${productId} FOR UPDATE`,
  );
}

export async function withLockedProductCategory<
  TInitial extends { readonly categoryId: string },
  TReloaded extends { readonly categoryId: string },
>(
  tx: Prisma.TransactionClient,
  options: {
    readonly productId: string;
    readonly loadInitial: () => Promise<TInitial | null>;
    readonly reloadAfterLock: () => Promise<TReloaded | null>;
    readonly onMissing?: 'return-null' | 'throw-not-found';
    readonly categoryChangedMessage: string;
  },
): Promise<{ readonly initial: TInitial; readonly product: TReloaded } | null> {
  const onMissing = options.onMissing ?? 'return-null';
  const missing = () => {
    if (onMissing === 'throw-not-found') {
      throw new NotFoundException('Product not found');
    }
    return null;
  };

  const initial = await options.loadInitial();
  if (!initial) return missing();

  // Always lock category before product row to keep lock ordering invariant across mutations.
  await lockEvaluationCategory(tx, initial.categoryId);
  await lockProductRow(tx, options.productId);

  const product = await options.reloadAfterLock();
  if (!product) return missing();

  if (product.categoryId !== initial.categoryId) {
    throw new ConflictException(options.categoryChangedMessage);
  }

  return { initial, product };
}

export async function recordProductResultHistory(
  tx: Prisma.TransactionClient,
  input: {
    readonly productId: string;
    readonly action: string;
    readonly finalScore: number | null;
    readonly starRating: number | null;
    readonly actorId: string;
    readonly reason?: string | null;
    readonly snapshot: Prisma.InputJsonValue;
  },
): Promise<void> {
  await tx.productResultHistory.updateMany({
    where: { productId: input.productId, isCurrent: true },
    data: { isCurrent: false },
  });
  await tx.productResultHistory.create({
    data: {
      productId: input.productId,
      action: input.action,
      finalScore: input.finalScore,
      starRating: input.starRating,
      isCurrent: true,
      actorId: input.actorId,
      ...(input.reason !== undefined ? { reason: input.reason } : {}),
      snapshot: input.snapshot,
    },
  });
}
