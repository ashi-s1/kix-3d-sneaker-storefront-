// Customer order reads over @wix/ecom using the shopper/member's own session (no elevated calls).
import { orders } from "@wix/ecom";
import { wixModule } from "../sdk";
import { imgSrc } from "../media";
import { fetchProductRefsByIds } from "./product-refs";
import { toOrderSummary, type OrderSummary } from "./orders-core";

export type { OrderLineSummary, OrderSummary } from "./orders-core";
export {
  extractDesignCode,
  formatFulfillmentStatus,
  formatOrderDate,
  formatPaymentStatus,
  splitDesignLines,
} from "./orders-core";

type Raw = Record<string, any>;

const ordersApi = wixModule(orders);

export interface OrdersPage {
  orders: OrderSummary[];
  nextCursor: string | null;
  hasNext: boolean;
}

function collectProductIds(rawOrders: Raw[]): string[] {
  const ids: string[] = [];
  for (const o of rawOrders) {
    for (const line of (o.lineItems ?? []) as Raw[]) {
      const pid = line?.catalogReference?.catalogItemId;
      if (typeof pid === "string" && pid) ids.push(pid);
    }
  }
  return ids;
}

/**
 * Fetch one page of orders placed by the signed-in member (`10` per page default) using
 * their own session token. When a `cursor` is provided, Wix continues from that page and
 * ignores filter/sort per Search Orders semantics.
 */
export async function fetchMemberOrders({
  memberId,
  cursor,
  limit = 10,
}: {
  memberId: string;
  cursor?: string | null;
  limit?: number;
}): Promise<OrdersPage> {
  if (!memberId) {
    return { orders: [], nextCursor: null, hasNext: false };
  }

  const res = (await ordersApi.searchOrders(
    cursor
      ? { cursorPaging: { limit, cursor } }
      : {
          filter: { "buyerInfo.memberId": memberId },
          sort: [{ fieldName: "_createdDate" as any, order: "DESC" }],
          cursorPaging: { limit },
        },
  )) as Raw;

  const rawOrders = (res.orders ?? []) as Raw[];
  const refs = await fetchProductRefsByIds(collectProductIds(rawOrders));
  const nextCursor =
    typeof res.metadata?.cursors?.next === "string" && res.metadata.cursors.next
      ? res.metadata.cursors.next
      : null;

  const resolveOrderImage = (media: unknown, w?: number, h?: number): string =>
    imgSrc(media as Parameters<typeof imgSrc>[0], w, h);

  return {
    orders: rawOrders.map((o) => toOrderSummary(o, resolveOrderImage, refs)),
    nextCursor,
    hasNext: Boolean(res.metadata?.hasNext && nextCursor),
  };
}

/**
 * Fetch a single order by ID using the current visitor/member session (returns null when not
 * found or inaccessible to this session).
 */
export async function fetchOrderById(orderId: string): Promise<OrderSummary | null> {
  const cleanId = orderId.trim();
  if (!cleanId) return null;
  try {
    const raw = (await ordersApi.getOrder(cleanId)) as Raw | null;
    if (!raw || (!raw._id && !raw.id && !raw.number)) return null;
    const refs = await fetchProductRefsByIds(collectProductIds([raw]));
    return toOrderSummary(
      raw,
      (media: unknown, w?: number, h?: number) => imgSrc(media as Parameters<typeof imgSrc>[0], w, h),
      refs,
    );
  } catch {
    return null;
  }
}
