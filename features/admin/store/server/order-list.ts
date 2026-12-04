import "server-only";

import { Prisma, type StoreOrderStatus } from "@/app/generated/prisma/client";
import prisma from "@/lib/prisma";
import { getStoreOrderOrderBy, type OrderListFilters, type OrderListRow } from "@/features/admin/store/model/order-list";
import { hasIssuedStoreInvoice } from "@/lib/store-invoice";

const pageSize = 25;

export async function getStoreOrderPage(filters: OrderListFilters, cursor: string | null): Promise<{ rows: OrderListRow[]; nextCursor: string | null }> {
  const where: Prisma.StoreOrderWhereInput = {
    ...(filters.status !== "all" ? { status: filters.status as StoreOrderStatus } : {}),
    ...(filters.q ? { OR: [
      { invoiceNumber: { contains: filters.q } },
      { productTitle: { contains: filters.q } },
      { courseShortCode: { contains: filters.q } },
      { user: { OR: [
        { phone: { contains: filters.q } },
        { firstName: { contains: filters.q } },
        { lastName: { contains: filters.q } },
      ] } },
    ] } : {}),
  };

  // A unique id at the end of every ordering makes equal sort values deterministic.
  // A database cursor keeps inserts ahead of the current position from shifting later pages.
  const records = await prisma.storeOrder.findMany({
    where,
    orderBy: getStoreOrderOrderBy(filters.sort),
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    take: pageSize + 1,
    select: {
      id: true, invoiceNumber: true, productTitle: true, courseShortCode: true,
      totalHalalas: true, status: true, createdAt: true, paidAt: true,
      user: { select: { firstName: true, lastName: true, phone: true } },
    },
  });
  const hasMore = records.length > pageSize;
  const page = records.slice(0, pageSize);
  return {
    rows: page.map((order) => ({
      id: order.id,
      invoiceNumber: order.invoiceNumber,
      studentName: [order.user.firstName, order.user.lastName].filter(Boolean).join(" ") || order.user.phone,
      studentPhone: order.user.phone,
      productTitle: order.productTitle,
      courseShortCode: order.courseShortCode,
      totalHalalas: order.totalHalalas,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      hasInvoice: hasIssuedStoreInvoice(order),
    })),
    nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
  };
}
