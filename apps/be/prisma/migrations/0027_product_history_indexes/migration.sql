CREATE INDEX "product_result_history_productId_createdAt_id_idx" ON "product_result_history"("productId", "createdAt", "id");
CREATE INDEX "product_result_history_productId_isCurrent_action_idx" ON "product_result_history"("productId", "isCurrent", "action");
DROP INDEX "product_result_history_productId_createdAt_idx";
