import type { StoreOrderStatus } from "@/app/generated/prisma/client";

export function hasIssuedStoreInvoice(order: { status: StoreOrderStatus; paidAt: Date | null }): boolean {
  return order.status === "FREE" || (order.status === "PAID" && order.paidAt !== null);
}
