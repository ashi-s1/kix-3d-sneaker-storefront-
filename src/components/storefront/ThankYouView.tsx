import React, { useEffect, useRef } from "react";
import { useCart } from "../../hooks/storefront/useCart";
import { track } from "../../scripts/analytics";
import {
  formatFulfillmentStatus,
  formatOrderDate,
  formatPaymentStatus,
  type OrderSummary,
} from "../../wix/storefront/orders-core";
import { isLightHex } from "../../wix/storefront/customizer";
import { Badge } from "../ui/react/Badge";
import { Button } from "../ui/react/Button";
import { Icon } from "../ui/react/Icon";

export interface ThankYouViewProps {
  order: OrderSummary | null;
  hasOrderIdParam: boolean;
  isSignedIn: boolean;
}

/** Post-checkout confirmation summary rendered on `/thank-you`. */
export function ThankYouView({ order, hasOrderIdParam, isSignedIn }: ThankYouViewProps) {
  const { refresh } = useCart();
  const trackedRef = useRef(false);

  // Sync the header bag badge back to 0 after Wix Hosted Checkout clears the cart.
  useEffect(() => {
    void refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    if (trackedRef.current) return;
    trackedRef.current = true;
    track("thank_you_viewed", {
      has_order_id: hasOrderIdParam,
      order_found: Boolean(order),
      ...(order
        ? {
            item_count: order.itemCount,
            has_custom_design: order.lines.some((l) => Boolean(l.designCode)),
          }
        : {}),
    });
  }, [hasOrderIdParam, order]);

  if (!order) {
    return (
      <div className="thankyou-shell">
        <div className="cart-card text-center py-12 px-6">
          <div className="mx-auto w-12 h-12 rounded-full bg-[#FAF8F5] border border-[#EDE8E1] flex items-center justify-center mb-4 text-[#111111]">
            <Icon name={hasOrderIdParam ? "alert-circle" : "check"} size={22} strokeWidth={1.8} />
          </div>
          <h1 className="m-0 kix-display-headline text-[36px] leading-9">
            {hasOrderIdParam ? "WE COULDN'T FIND THAT ORDER" : "THANK YOU FOR YOUR ORDER"}
          </h1>
          <p className="m-0 mt-2 text-[14px] text-[#6B7280] max-w-md mx-auto">
            {hasOrderIdParam
              ? "We couldn't find that order under your current session. If you signed in during checkout, view it from your account."
              : "Your checkout finished. Check your email confirmation or visit your account to view your orders."}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3 flex-wrap">
            {isSignedIn && (
              <Button variant="primary" href="/account" rightIcon="chevron-right" className="w-auto px-5">
                View Orders
              </Button>
            )}
            <Button
              variant={isSignedIn ? "secondary" : "primary"}
              href="/explore"
              rightIcon="chevron-right"
              className="w-auto px-5"
            >
              Continue Shopping
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const paymentBadge = formatPaymentStatus(order.paymentStatus);
  const fulfillmentBadge = formatFulfillmentStatus(order.fulfillmentStatus);
  const created = formatOrderDate(order.createdDate);

  return (
    <div className="thankyou-shell">
      <div className="cart-card">
        <div className="flex items-start justify-between gap-4 flex-wrap pb-5 border-b border-[#EDE8E1]">
          <div>
            <div className="inline-flex items-center gap-2 text-[#2F6B3A] mb-2">
              <span className="w-7 h-7 rounded-full bg-[#DCFCE7] inline-flex items-center justify-center">
                <Icon name="check" size={16} strokeWidth={2.2} />
              </span>
              <span className="text-[12px] font-bold uppercase tracking-[0.06em]">
                Order Confirmed
              </span>
            </div>
            <h1 className="m-0 kix-display-headline text-[38px] leading-10">
              THANK YOU — ORDER #{order.number || order.id.slice(0, 8)}
            </h1>
            {created && (
              <p className="m-0 mt-1 text-[13px] text-[#6B7280]">Placed on {created}</p>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant={paymentBadge.variant} size="sm">
              {paymentBadge.label}
            </Badge>
            <Badge variant={fulfillmentBadge.variant} size="sm">
              {fulfillmentBadge.label}
            </Badge>
          </div>
        </div>

        <div className="divide-y divide-[#EDE8E1]">
          {order.lines.map((line) => {
            const productHref = line.productSlug
              ? `/products/${encodeURIComponent(line.productSlug)}${
                  line.designCode ? `?design=${encodeURIComponent(line.designCode)}` : ""
                }`
              : undefined;

            return (
              <div key={line.lineItemId} className="py-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="account-order-thumb">
                    {line.imageUrl ? (
                      <img src={line.imageUrl} alt={line.productName} />
                    ) : (
                      <Icon name="package" size={20} strokeWidth={1.6} className="text-[#6B7280]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="m-0 text-[15px] font-bold uppercase text-[#111111]">
                      {productHref ? (
                        <a href={productHref} className="text-[#111111] no-underline hover:text-[#E10600]">
                          {line.productName}
                        </a>
                      ) : (
                        line.productName
                      )}
                    </h2>
                    <p className="m-0 mt-0.5 text-[13px] text-[#6B7280]">
                      Qty {line.quantity}
                      {line.descriptionLines.length > 0 ? ` · ${line.descriptionLines.join(" · ")}` : ""}
                    </p>
                    {line.designCode && (
                      <div className="mt-2 flex items-center gap-2 flex-wrap">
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

                <span className="text-[15px] font-bold text-[#111111] tabular-nums shrink-0">
                  {line.lineTotal}
                </span>
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-[#EDE8E1] flex flex-col gap-2">
          {order.subtotal && (
            <div className="cart-summary-row">
              <span className="text-[#6B7280]">Subtotal</span>
              <span className="font-semibold tabular-nums">{order.subtotal}</span>
            </div>
          )}
          {order.shipping && (
            <div className="cart-summary-row">
              <span className="text-[#6B7280]">Shipping</span>
              <span className="font-semibold tabular-nums">{order.shipping}</span>
            </div>
          )}
          {order.discount && (
            <div className="cart-summary-row text-[#2F6B3A]">
              <span>Discount{order.couponCode ? ` (${order.couponCode})` : ""}</span>
              <span className="font-semibold tabular-nums">-{order.discount}</span>
            </div>
          )}
          {order.tax && (
            <div className="cart-summary-row">
              <span className="text-[#6B7280]">Tax</span>
              <span className="font-semibold tabular-nums">{order.tax}</span>
            </div>
          )}
          <div className="cart-summary-row pt-2 border-t border-[#EDE8E1]">
            <span className="text-[16px] font-bold uppercase">Total</span>
            <span className="text-[18px] font-bold text-[#111111] tabular-nums">
              {order.total || order.subtotal}
            </span>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3 flex-wrap">
          {isSignedIn && (
            <Button variant="primary" href="/account" rightIcon="chevron-right" className="w-auto px-5">
              View Past Orders
            </Button>
          )}
          <Button
            variant={isSignedIn ? "secondary" : "primary"}
            href="/explore"
            rightIcon="chevron-right"
            className="w-auto px-5"
          >
            Continue Shopping
          </Button>
        </div>
      </div>
    </div>
  );
}
