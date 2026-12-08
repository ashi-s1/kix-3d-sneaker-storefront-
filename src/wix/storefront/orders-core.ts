// Transport-agnostic non-PII Order DTOs and description/design-code helpers.
import type { PaletteColor } from "./customizer";
import { changedColorsFromCode, isDesignCodeString } from "./customizer";
import type { ProductRef } from "./product-refs";

type Raw = Record<string, any>;

export interface OrderLineSummary {
  lineItemId: string;
  productId: string;
  productSlug: string;
  productName: string;
  quantity: number;
  lineTotal: string;
  imageUrl: string;
  descriptionLines: string[];
  designCode: string | null;
  changedColors: PaletteColor[];
}

export interface OrderSummary {
  id: string;
  number: string;
  createdDate: string;
  status: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  currency: string;
  subtotal: string;
  shipping: string;
  discount: string;
  tax: string;
  total: string;
  couponCode: string | null;
  itemCount: number;
  lines: OrderLineSummary[];
}

const translated = (t: Raw | string | null | undefined): string =>
  typeof t === "string" ? t : t?.translated ?? t?.original ?? "";

/** Extract a clean design code (e.g. `KX1-0KY000`) from formatted description lines or customTextFields. */
export function extractDesignCode(
  descriptionLines: string[],
  customTextFields?: Record<string, unknown> | null,
): string | null {
  if (customTextFields && typeof customTextFields === "object") {
    for (const [k, v] of Object.entries(customTextFields)) {
      if (k.toLowerCase().includes("design") && typeof v === "string" && v.trim()) {
        return v.trim();
      }
    }
  }
  for (const line of descriptionLines) {
    const colon = line.indexOf(":");
    if (colon !== -1) {
      const label = line.slice(0, colon).trim().toLowerCase();
      const val = line.slice(colon + 1).trim();
      if (label.includes("design") && val) return val;
    }
    const trimmed = line.trim();
    if (isDesignCodeString(trimmed)) return trimmed;
  }
  return null;
}

/** Remove the `Design code: ...` line from general variant lines so it can render as its own chip. */
export function splitDesignLines(
  descriptionLines: string[],
  customTextFields?: Record<string, unknown> | null,
): { optionLines: string[]; designCode: string | null; changedColors: PaletteColor[] } {
  const designCode = extractDesignCode(descriptionLines, customTextFields);
  const optionLines = descriptionLines.filter((line) => {
    const colon = line.indexOf(":");
    if (colon !== -1) {
      const label = line.slice(0, colon).trim().toLowerCase();
      if (label.includes("design")) return false;
    }
    return !isDesignCodeString(line);
  });
  const changedColors = designCode ? changedColorsFromCode(designCode) : [];
  return { optionLines, designCode, changedColors };
}

function formatPriceObj(price: Raw | undefined | null, currency: string): string {
  if (!price) return "";
  if (typeof price.formattedAmount === "string" && price.formattedAmount.trim()) {
    return price.formattedAmount.trim();
  }
  const n = Number(price.amount);
  if (!Number.isFinite(n)) return "";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "USD" }).format(n);
  } catch {
    return `${n} ${currency || "USD"}`;
  }
}

function positiveFormattedPrice(price: Raw | undefined | null, currency: string): string {
  const n = Number(price?.amount);
  if (!Number.isFinite(n) || n <= 0) return "";
  return formatPriceObj(price, currency);
}

/** Map a raw `@wix/ecom` Order into a non-PII `OrderSummary`. */
export function toOrderSummary(
  raw: Raw,
  imgSrc: (media: unknown, w?: number, h?: number) => string,
  productRefs: Record<string, ProductRef> = {},
): OrderSummary {
  const id = String(raw._id ?? raw.id ?? "");
  const currency = String(raw.currency ?? "USD");
  const ps: Raw = raw.priceSummary ?? {};

  const lines: OrderLineSummary[] = ((raw.lineItems ?? []) as Raw[]).map((item) => {
    const productId = String(item.catalogReference?.catalogItemId ?? "");
    const ref = productId ? productRefs[productId] : undefined;
    const rawDesc = ((item.descriptionLines ?? []) as Raw[])
      .map((d) => {
        const label = translated(d.name);
        const value = translated(d.plainText) || translated(d.colorInfo);
        return label && value ? `${label}: ${value}` : value || label;
      })
      .filter(Boolean);

    const customTextFields = item.catalogReference?.options?.customTextFields as
      | Record<string, unknown>
      | undefined;

    if (customTextFields) {
      for (const [k, v] of Object.entries(customTextFields)) {
        if (typeof v === "string" && v.trim()) {
          const entry = `${k}: ${v.trim()}`;
          if (!rawDesc.some((l) => l.toLowerCase() === entry.toLowerCase())) {
            rawDesc.push(entry);
          }
        }
      }
    }

    const { optionLines, designCode, changedColors } = splitDesignLines(rawDesc, customTextFields);
    const quantity = Number(item.quantity ?? 1) || 1;
    const lineTotal =
      formatPriceObj(item.totalPriceAfterTax, currency) ||
      formatPriceObj(item.totalPriceBeforeTax, currency) ||
      formatPriceObj(item.price, currency);

    const resolvedImg =
      (typeof item.image === "string" ? imgSrc(item.image, 200, 200) : imgSrc(item.image, 200, 200)) ||
      ref?.imageUrl ||
      "";

    return {
      lineItemId: String(item._id ?? item.id ?? ""),
      productId,
      productSlug: ref?.slug ?? "",
      productName: translated(item.productName) || ref?.name || "Sneaker",
      quantity,
      lineTotal,
      imageUrl: resolvedImg,
      descriptionLines: optionLines,
      designCode,
      changedColors,
    };
  });

  const firstCoupon = ((raw.appliedDiscounts ?? []) as Raw[]).find((d) => d?.coupon?.code);
  const couponCode = firstCoupon?.coupon?.code ? String(firstCoupon.coupon.code) : null;

  return {
    id,
    number: String(raw.number ?? ""),
    createdDate: raw._createdDate ? new Date(raw._createdDate).toISOString() : "",
    status: String(raw.status ?? "APPROVED"),
    paymentStatus: String(raw.paymentStatus ?? "NOT_PAID"),
    fulfillmentStatus: String(raw.fulfillmentStatus ?? "NOT_FULFILLED"),
    currency,
    subtotal: formatPriceObj(ps.subtotal, currency),
    shipping: formatPriceObj(ps.shipping, currency),
    discount: positiveFormattedPrice(ps.discount, currency),
    tax: positiveFormattedPrice(ps.tax, currency),
    total: formatPriceObj(ps.total, currency),
    couponCode,
    itemCount: lines.reduce((sum, l) => sum + l.quantity, 0),
    lines,
  };
}

export function formatOrderDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatPaymentStatus(status: string): {
  label: string;
  variant: "success" | "info" | "muted" | "soft-sale";
} {
  switch (status) {
    case "PAID":
      return { label: "Paid", variant: "success" };
    case "PARTIALLY_PAID":
      return { label: "Partially Paid", variant: "info" };
    case "PENDING":
      return { label: "Payment Pending", variant: "info" };
    case "AUTHORIZED":
      return { label: "Authorized", variant: "info" };
    case "REFUNDED":
    case "PARTIALLY_REFUNDED":
      return { label: status === "REFUNDED" ? "Refunded" : "Partially Refunded", variant: "muted" };
    case "DECLINED":
    case "CANCELED":
      return { label: status === "DECLINED" ? "Declined" : "Canceled", variant: "soft-sale" };
    default:
      return { label: "Unpaid", variant: "muted" };
  }
}

export function formatFulfillmentStatus(status: string): {
  label: string;
  variant: "success" | "info" | "muted";
} {
  switch (status) {
    case "FULFILLED":
      return { label: "Fulfilled", variant: "success" };
    case "PARTIALLY_FULFILLED":
      return { label: "Partially Fulfilled", variant: "info" };
    default:
      return { label: "Processing", variant: "muted" };
  }
}
