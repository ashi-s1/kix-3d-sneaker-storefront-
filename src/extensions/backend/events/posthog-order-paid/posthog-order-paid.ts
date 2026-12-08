import { orders } from "@wix/ecom";
import { extractDesignCode } from "../../../../wix/storefront/orders-core";

type Raw = Record<string, any>;

const translated = (t: Raw | string | null | undefined): string =>
  typeof t === "string" ? t : t?.translated ?? t?.original ?? "";

function toAmount(raw: Raw | undefined | null): number {
  const n = Number(raw?.amount);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Send one non-PII `order_paid` revenue event to PostHog whenever an order transitions to `PAID`.
 * Deduplicates repeat webhook deliveries using PostHog's `$insert_id`.
 */
export default orders.onOrderPaymentStatusUpdated(async (event) => {
  try {
    const order = event.data?.order as Raw | undefined;
    const previousStatus = event.data?.previousPaymentStatus;

    if (!order || order.paymentStatus !== "PAID" || previousStatus === "PAID") {
      return;
    }

    const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
      ?.env;
    const token =
      (env?.POSTHOG_PROJECT_TOKEN || env?.PUBLIC_POSTHOG_PROJECT_TOKEN || "").trim();
    if (!token) {
      console.warn("posthog-order-paid: POSTHOG_PROJECT_TOKEN is not set; skipping.");
      return;
    }

    const host = (env?.POSTHOG_HOST || env?.PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com")
      .trim()
      .replace(/\/+$/, "");
    const orderId = String(order._id ?? order.id ?? event.metadata?.entityId ?? "");
    if (!orderId) return;

    const lineItems = (order.lineItems ?? []) as Raw[];
    let itemCount = 0;
    let designCodesCount = 0;

    for (const line of lineItems) {
      const qty = Number(line.quantity ?? 1) || 1;
      itemCount += qty;

      const rawDesc = ((line.descriptionLines ?? []) as Raw[])
        .map((d) => {
          const label = translated(d.name);
          const val = translated(d.plainText) || translated(d.colorInfo);
          return label && val ? `${label}: ${val}` : val || label;
        })
        .filter(Boolean);

      const code = extractDesignCode(
        rawDesc,
        line.catalogReference?.options?.customTextFields as Record<string, unknown> | undefined,
      );
      if (code) designCodesCount += qty;
    }

    const ps = (order.priceSummary ?? {}) as Raw;
    const revenue = toAmount(ps.total);
    const currency = String(order.currency || "USD");
    const distinctId = String(
      order.buyerInfo?.memberId || order.buyerInfo?.visitorId || orderId,
    );

    const payload = {
      api_key: token,
      event: "order_paid",
      distinct_id: distinctId,
      ...(event.metadata?.eventTime
        ? { timestamp: new Date(event.metadata.eventTime).toISOString() }
        : {}),
      properties: {
        $insert_id: `wix-order-paid-${orderId}`,
        order_id: orderId,
        order_number: String(order.number ?? ""),
        currency,
        revenue,
        value: revenue,
        revenue_cents: Math.round(revenue * 100),
        subtotal: toAmount(ps.subtotal),
        discount: toAmount(ps.discount),
        shipping: toAmount(ps.shipping),
        tax: toAmount(ps.tax),
        item_count: itemCount,
        line_count: lineItems.length,
        has_custom_design: designCodesCount > 0,
        design_codes_count: designCodesCount,
        channel: String(order.channelInfo?.type ?? "WEB"),
      },
    };

    const res = await fetch(`${host}/i/v0/e/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      console.error(`posthog-order-paid: PostHog ingest failed (${res.status})`);
    }
  } catch (err) {
    console.error("posthog-order-paid: handler failed", err);
  }
});
