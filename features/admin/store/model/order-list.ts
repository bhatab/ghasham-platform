import type { Prisma, StoreOrderStatus } from "@/app/generated/prisma/client";

export const orderStatuses = ["PENDING_PAYMENT", "PAID", "FREE", "FAILED", "CANCELLED", "REFUNDED"] as const;
export const orderSorts = ["newest", "oldest", "student", "product", "status"] as const;
export type OrderSort = (typeof orderSorts)[number];
export type OrderListFilters = { q: string; status: string; sort: OrderSort };
export type OrderListRow = {
  id: string;
  invoiceNumber: string;
  studentName: string;
  studentPhone: string;
  productTitle: string;
  courseShortCode: string;
  totalHalalas: number;
  status: StoreOrderStatus;
  createdAt: string;
  hasInvoice: boolean;
};

export function normalizeOrderListFilters(input: { q?: unknown; status?: unknown; sort?: unknown }): OrderListFilters {
  const q = typeof input.q === "string" ? input.q : "";
  return {
    q: q.trim().slice(0, 100),
    status: typeof input.status === "string" && orderStatuses.includes(input.status as (typeof orderStatuses)[number]) ? input.status : "all",
    sort: typeof input.sort === "string" && orderSorts.includes(input.sort as OrderSort) ? input.sort as OrderSort : "newest",
  };
}

export function getStoreOrderOrderBy(sort: OrderSort): Prisma.StoreOrderOrderByWithRelationInput[] {
  switch (sort) {
    case "oldest": return [{ createdAt: "asc" }, { id: "asc" }];
    case "student": return [{ user: { firstName: "asc" } }, { user: { lastName: "asc" } }, { createdAt: "desc" }, { id: "desc" }];
    case "product": return [{ productTitle: "asc" }, { createdAt: "desc" }, { id: "desc" }];
    case "status": return [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }];
    default: return [{ createdAt: "desc" }, { id: "desc" }];
  }
}
