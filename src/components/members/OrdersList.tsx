import React, { useCallback, useEffect, useState } from "react";
import { track } from "../../scripts/analytics";
import {
  fetchMemberOrders,
  formatFulfillmentStatus,
  formatOrderDate,
  formatPaymentStatus,
  type OrderSummary,
} from "../../wix/storefront/orders";
import { isLightHex } from "../../wix/storefront/customizer";
import { AlertBanner } from "../ui/react/AlertBanner";
import { Badge } from "../ui/react/Badge";
import { Button } from "../ui/react/Button";
import { Icon } from "../ui/react/Icon";

export interface OrdersListProps {
  memberId: string;
}

const PAGE_SIZE = 10;

/** Paginated member order history card rendered inside /account (10 orders per page). */
export function OrdersList({ memberId }: OrdersListProps) {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [cursorStack, setCursorStack] = useState<(string | null)[]>([null]);
  const [pageIndex, setPageIndex] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(
    async (cursor: string | null, nextIdx: number) => {
      if (!memberId) {
        setOrders([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await fetchMemberOrders({
          memberId,
          cursor,
          limit: PAGE_SIZE,
        });
        setOrders(res.orders);
        setNextCursor(res.nextCursor);
        setHasNext(res.hasNext);
        setPageIndex(nextIdx);
        track("account_orders_viewed", {
          order_count: res.orders.length,
          page_index: nextIdx + 1,
        });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not load your past orders right now.",
        );
      } finally {
        setLoading(false);
      }
    },
    [memberId],
  );

  useEffect(() => {
    setCursorStack([null]);
    setPageIndex(0);
    void loadPage(null, 0);
  }, [loadPage]);

  const handleNextPage = () => {
    if (!hasNext || !nextCursor || loading) return;
    const nextIdx = pageIndex + 1;
    setCursorStack((prev) => {
      const updated = prev.slice(0, nextIdx);
      updated[nextIdx] = nextCursor;
      return updated;
    });
    void loadPage(nextCursor, nextIdx);
  };

  const handlePrevPage = () => {
    if (pageIndex <= 0 || loading) return;
    const prevIdx = pageIndex - 1;
    const prevCursor = cursorStack[prevIdx] ?? null;
    void loadPage(prevCursor, prevIdx);
  };

  return (
    <section className="account-card" aria-labelledby="account-orders-heading">
      <div className="flex items-start justify-between gap-4 flex-wrap pb-5 mb-5 border-b border-[#EDE8E1]">
        <div>
          <h3 id="account-orders-heading" className="m-0 text-[18px] font-bold text-[#111111]">
            Past Orders
          </h3>
          <p className="m-0 mt-1 text-[13px] text-[#6B7280]">
            Track orders placed under your Kix account, including custom 3D design codes.
          </p>
        </div>
        {!loading && orders.length > 0 && (
          <Badge variant="surface">
            Page {pageIndex + 1} · {orders.length} {orders.length === 1 ? "order" : "orders"}
          </Badge>
        )}
      </div>

      {error && (
        <div className="mb-4 flex flex-col gap-3">
          <AlertBanner variant="error" message={error} />
          <div>
            <Button
              variant="secondary"
              onClick={() => void loadPage(cursorStack[pageIndex] ?? null, pageIndex)}
              className="w-auto h-8 px-3 text-[12px]"
            >
              Retry
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="account-orders-list" aria-busy="true">
          <div className="h-28 rounded-[12px] bg-[#EDE3DB] animate-pulse" />
          <div className="h-28 rounded-[12px] bg-[#EDE3DB] animate-pulse" />
        </div>
      ) : orders.length === 0 && !error ? (
        <div className="rounded-[12px] border border-[#EDE8E1] bg-[#FAF8F5] px-5 py-6 text-center">
          <p className="m-0 text-[13px] text-[#6B7280]">
            No past orders yet. Once you complete a checkout while signed in, your orders appear here.
          </p>
          <div className="mt-4 flex justify-center">
            <Button variant="primary" href="/explore" className="w-auto px-5 h-9 text-[12px]">
              Explore Sneakers
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="account-orders-list">
            {orders.map((order) => {
              const payment = formatPaymentStatus(order.paymentStatus);
              const fulfillment = formatFulfillmentStatus(order.fulfillmentStatus);
              const placed = formatOrderDate(order.createdDate);

              return (
                <article key={order.id} className="account-order-card">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="m-0 text-[15px] font-bold text-[#111111]">
                          Order #{order.number || order.id.slice(0, 8)}
                        </h4>
                        <Badge variant={payment.variant} size="sm">
                          {payment.label}
                        </Badge>
                        <Badge variant={fulfillment.variant} size="sm">
                          {fulfillment.label}
                        </Badge>
                      </div>
                      {placed && (
                        <p className="m-0 mt-1 text-[12px] text-[#6B7280]">Placed {placed}</p>
                      )}
                    </div>

                    <div className="text-right">
                      <span className="block text-[15px] font-bold text-[#111111] tabular-nums">
                        {order.total || order.subtotal}
                      </span>
                      <span className="block text-[11px] text-[#6B7280]">
                        {order.itemCount} {order.itemCount === 1 ? "item" : "items"}
                      </span>
                    </div>
                  </div>

                  {order.lines.map((line) => {
                    const lineHref = line.productSlug
                      ? `/products/${encodeURIComponent(line.productSlug)}${
                          line.designCode ? `?design=${encodeURIComponent(line.designCode)}` : ""
                        }`
                      : undefined;

                    return (
                      <div key={line.lineItemId} className="account-order-line">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="account-order-thumb">
                            {line.imageUrl ? (
                              <img src={line.imageUrl} alt={line.productName} loading="lazy" />
                            ) : (
                              <Icon name="package" size={18} strokeWidth={1.6} className="text-[#6B7280]" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="m-0 text-[13px] font-bold text-[#111111] truncate">
                              {lineHref ? (
                                <a
                                  href={lineHref}
                                  className="text-[#111111] no-underline hover:text-[#E10600]"
                                >
                                  {line.productName}
                                </a>
                              ) : (
                                line.productName
                              )}
                            </p>
                            <p className="m-0 mt-0.5 text-[12px] text-[#6B7280] truncate">
                              Qty {line.quantity}
                              {line.descriptionLines.length > 0
                                ? ` · ${line.descriptionLines.join(" · ")}`
                                : ""}
                            </p>
                            {line.designCode && (
                              <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                                <Badge variant="surface" size="sm">
                                  Design code: {line.designCode}
                                </Badge>
                                {line.changedColors.length > 0 && (
                                  <span
                                    className="cart-color-dots"
                                    title={line.changedColors.map((c) => c.name).join(", ")}
                                  >
                                    {line.changedColors.map((c) => (
                                      <span
                                        key={c.key}
                                        className="cart-color-dot"
                                        style={{
                                          backgroundColor: c.hex,
                                          border: isLightHex(c.hex)
                                            ? "1px solid rgba(17,17,17,0.22)"
                                            : "1px solid transparent",
                                        }}
                                      />
                                    ))}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {line.lineTotal && (
                          <span className="text-[13px] font-semibold text-[#111111] tabular-nums shrink-0">
                            {line.lineTotal}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </article>
              );
            })}
          </div>

          {(pageIndex > 0 || hasNext) && (
            <div className="mt-5 flex items-center justify-between gap-3 pt-4 border-t border-[#EDE8E1]">
              <Button
                variant="secondary"
                disabled={pageIndex === 0 || loading}
                onClick={handlePrevPage}
                className="w-auto h-9 px-4 text-[12px]"
              >
                Previous
              </Button>
              <span className="text-[12px] text-[#6B7280]">Page {pageIndex + 1}</span>
              <Button
                variant="secondary"
                disabled={!hasNext || loading}
                onClick={handleNextPage}
                rightIcon="chevron-right"
                className="w-auto h-9 px-4 text-[12px]"
              >
                Next 10
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
