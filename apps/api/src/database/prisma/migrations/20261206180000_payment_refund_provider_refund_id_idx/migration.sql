-- Lookup refunds by provider identity + provider refund id during webhook correlation.
CREATE INDEX "PaymentRefund_provider_providerRefundId_idx" ON "PaymentRefund"("provider", "providerRefundId");
