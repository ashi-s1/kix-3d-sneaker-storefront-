import React, { useEffect, useMemo, useRef, useState } from "react";
import { useCart } from "../../hooks/storefront/useCart";
import { track } from "../../scripts/analytics";
import { fetchProductRefsByIds, type ProductRef } from "../../wix/storefront/product-refs";
import { splitDesignLines } from "../../wix/storefront/orders-core";
import { isLightHex } from "../../wix/storefront/customizer";
import type { ProductSummary } from "../../wix/storefront/types";
import { AlertBanner } from "../ui/react/AlertBanner";
import { Badge } from "../ui/react/Badge";
import { Button } from "../ui/react/Button";
import { Icon } from "../ui/react/Icon";
import { Input } from "../ui/react/Input";
import { ProductCard, type TileTone } from "../ui/react/ProductCard";
import { QuantityStepper } from "../ui/react/QuantityStepper";

const TILE_TONES: TileTone[] = ["stone", "mint", "peach", "blush"];

export interface CartViewProps {
  recommendations: ProductSummary[];
}

/** Interactive Cart workspace matching wix-cart.png, backed by Wix eCom Cart V2. */
export function CartView({ recommendations }: CartViewProps) {
  const {
    cart,
    busy,
    error,
    refresh,
    updateQuantity,
    removeLine,
    applyCoupon,
    removeCoupon,
    checkout,
  } = useCart();

  const [initialLoaded, setInitialLoaded] = useState(Boolean(cart));
  const [loadFailed, setLoadFailed] = useState(false);
  const [productRefs, setProductRefs] = useState<Record<string, ProductRef>>({});
  const [promoInput, setPromoInput] = useState("");
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoSubmitting, setPromoSubmitting] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const viewedTrackedRef = useRef(false);

  const loadCart = async () => {
    setLoadFailed(false);
    try {
      await refresh();
      setInitialLoaded(true);
    } catch {
      setLoadFailed(true);
      setInitialLoaded(true);
    }
  };

  useEffect(() => {
    let active = true;
    refresh()
      .then(() => {
        if (active) {
          setInitialLoaded(true);
          setLoadFailed(false);
        }
      })
      .catch(() => {
        if (active) {
          setInitialLoaded(true);
          setLoadFailed(true);
        }
      });
    return () => {
      active = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!cart || viewedTrackedRef.current) return;
    viewedTrackedRef.current = true;
    const hasCustomDesign = cart.lines.some((line) =>
      Boolean(splitDesignLines(line.descriptionLines).designCode),
    );
    track("cart_viewed", {
      item_count: cart.itemCount,
      line_count: cart.lines.length,
      has_custom_design: hasCustomDesign,
      has_coupon: Boolean(cart.coupon),
    });
  }, [cart]);

  // Batch-lookup product slugs for line links and "Edit design" links.
  const productIdsKey = useMemo(
    () => (cart?.lines.map((l) => l.productId).filter(Boolean).sort().join(",") ?? ""),
    [cart?.lines],
  );

  useEffect(() => {
    if (!productIdsKey) return;
    let cancelled = false;
    fetchProductRefsByIds(productIdsKey.split(",")).then((refs) => {
      if (!cancelled && Object.keys(refs).length > 0) {
        setProductRefs((prev) => ({ ...prev, ...refs }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [productIdsKey]);

  const lines = cart?.lines ?? [];
  const itemCount = cart?.itemCount ?? 0;
  const hasUnavailableLine = lines.some((l) => l.status && l.status !== "IN_STOCK");

  const visibleRecs = useMemo(() => {
    const inCartIds = new Set(lines.map((l) => l.productId).filter(Boolean));
    return recommendations.filter((p) => !inCartIds.has(p.id)).slice(0, 4);
  }, [recommendations, lines]);

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promoInput.trim();
    if (!trimmed) {
      setPromoError("Enter a promo code first.");
      return;
    }
    setPromoError(null);
    setPromoSubmitting(true);
    try {
      await applyCoupon(trimmed);
      setPromoInput("");
      track("cart_coupon_updated", { action: "applied", success: true });
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : "Could not apply that promo code.");
      track("cart_coupon_updated", { action: "applied", success: false });
    } finally {
      setPromoSubmitting(false);
    }
  };

  const handleRemovePromo = async () => {
    setPromoError(null);
    setPromoSubmitting(true);
    try {
      await removeCoupon();
      track("cart_coupon_updated", { action: "removed", success: true });
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : "Could not remove promo code.");
      track("cart_coupon_updated", { action: "removed", success: false });
    } finally {
      setPromoSubmitting(false);
    }
  };

  const handleCheckout = async () => {
    if (!cart || lines.length === 0 || hasUnavailableLine) return;
    setCheckoutError(null);
    setCheckoutBusy(true);
    const hasCustomDesign = lines.some((line) =>
      Boolean(splitDesignLines(line.descriptionLines).designCode),
    );
    track("checkout_started", {
      source: "cart",
      item_count: cart.itemCount,
      has_custom_design: hasCustomDesign,
      has_coupon: Boolean(cart.coupon),
    });
    try {
      await checkout();
    } catch (err) {
      setCheckoutBusy(false);
      setCheckoutError(err instanceof Error ? err.message : "Checkout couldn't start.");
    }
  };

  const renderRecommendations = () => {
    if (visibleRecs.length === 0) return null;
    return (
      <section className="cart-recs-section" aria-labelledby="cart-recs-heading">
        <div className="flex items-end justify-between gap-4">
          <h2 id="cart-recs-heading" className="m-0 kix-display-headline text-[30px] leading-8">
            YOU MIGHT ALSO LIKE
          </h2>
          <a
            href="/explore"
            className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.06em] text-[#111111] no-underline hover:text-[#E10600]"
          >
            <span>VIEW ALL</span>
            <Icon name="chevron-right" size={14} strokeWidth={2} />
          </a>
        </div>
        <div className="cart-recs-grid">
          {visibleRecs.map((product, index) => (
            <ProductCard
              key={product.id}
              title={product.name}
              price={product.price}
              originalPrice={product.compareAtPrice ?? undefined}
              imageSrc={product.imageUrl}
              imageAlt={product.name}
              imageSizes="(max-width: 767px) 46vw, 280px"
              href={`/products/${encodeURIComponent(product.slug)}`}
              tileTone={TILE_TONES[index % TILE_TONES.length]}
              badgeText={product.ribbon ?? undefined}
              badgeVariant={product.compareAtPrice ? "solid-sale" : "solid-primary"}
              analytics={{
                id: product.id,
                slug: product.slug,
                section: "recommendations",
                position: index + 1,
              }}
            />
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="cart-shell">
      <div className="cart-header-row">
        <div className="cart-title-group">
          <h1 className="m-0 kix-display-headline text-[42px] leading-10">YOUR CART</h1>
          <span className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
            {itemCount} {itemCount === 1 ? "ITEM" : "ITEMS"}
          </span>
        </div>
        <a
          href="/explore"
          className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.06em] text-[#111111] no-underline hover:text-[#E10600]"
        >
          <span>CONTINUE SHOPPING</span>
          <Icon name="chevron-right" size={14} strokeWidth={2} />
        </a>
      </div>

      {!initialLoaded ? (
        <div className="cart-grid" aria-busy="true">
          <div className="cart-lines-stack">
            <div className="h-40 rounded-[16px] bg-[#EDE3DB] animate-pulse" />
            <div className="h-40 rounded-[16px] bg-[#EDE3DB] animate-pulse" />
          </div>
          <div className="cart-summary-col">
            <div className="h-64 rounded-[16px] bg-[#EDE3DB] animate-pulse" />
            <div className="h-44 rounded-[16px] bg-[#EDE3DB] animate-pulse" />
          </div>
        </div>
      ) : loadFailed && !cart ? (
        <div className="cart-card">
          <AlertBanner
            variant="error"
            message={error ?? "Could not load your cart right now. Please try again."}
          />
          <div className="mt-4">
            <Button variant="primary" onClick={loadCart} className="w-auto px-5">
              Retry
            </Button>
          </div>
        </div>
      ) : lines.length === 0 ? (
        <>
          <div className="cart-card text-center py-14 px-6">
            <div className="mx-auto w-12 h-12 rounded-full bg-[#FAF8F5] border border-[#EDE8E1] flex items-center justify-center mb-4 text-[#111111]">
              <Icon name="bag" size={22} strokeWidth={1.6} />
            </div>
            <h2 className="m-0 kix-display-headline text-[28px] leading-8">YOUR BAG IS EMPTY</h2>
            <p className="m-0 mt-2 text-[14px] text-[#6B7280]">
              Browse our sneakers or customize a pair in interactive 3D to get started.
            </p>
            <div className="mt-6 flex justify-center">
              <Button variant="primary" href="/explore" rightIcon="chevron-right" className="w-auto px-6">
                Explore Sneakers
              </Button>
            </div>
          </div>
          {renderRecommendations()}
        </>
      ) : (
        <>
          {(error || checkoutError) && !promoError && (
            <div className="mb-5">
              <AlertBanner variant="error" message={checkoutError ?? error ?? "Cart error."} />
            </div>
          )}

          <div className="cart-grid">
            {/* Left column: Line items */}
            <div className="cart-lines-stack">
              {lines.map((line) => {
                const ref = line.productId ? productRefs[line.productId] : undefined;
                const baseHref = ref?.slug
                  ? `/products/${encodeURIComponent(ref.slug)}`
                  : line.productUrl || undefined;
                const { optionLines, designCode, changedColors } = splitDesignLines(
                  line.descriptionLines,
                );
                const editDesignHref =
                  designCode && ref?.slug
                    ? `/products/${encodeURIComponent(ref.slug)}?design=${encodeURIComponent(designCode)}`
                    : designCode && line.productUrl
                      ? `${line.productUrl}${line.productUrl.includes("?") ? "&" : "?"}design=${encodeURIComponent(designCode)}`
                      : undefined;
                const unavailable = Boolean(line.status && line.status !== "IN_STOCK");

                return (
                  <article key={line.lineItemId} className="cart-line-card">
                    <div className="cart-line-thumb">
                      {baseHref ? (
                        <a href={baseHref} className="block w-full h-full">
                          {line.imageUrl ? (
                            <img src={line.imageUrl} alt={line.productName} loading="lazy" />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] font-semibold text-[#6B7280]">
                              {line.productName}
                            </span>
                          )}
                        </a>
                      ) : line.imageUrl ? (
                        <img src={line.imageUrl} alt={line.productName} loading="lazy" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] font-semibold text-[#6B7280]">
                          {line.productName}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2 sm:gap-4 flex-wrap">
                        <div className="min-w-0 flex-1">
                          <h2 className="m-0 text-[15px] sm:text-[16px] font-bold uppercase tracking-[-0.01em] text-[#111111]">
                            {baseHref ? (
                              <a
                                href={baseHref}
                                className="text-[#111111] no-underline hover:text-[#E10600]"
                              >
                                {line.productName}
                              </a>
                            ) : (
                              line.productName
                            )}
                          </h2>
                          {optionLines.length > 0 && (
                            <p className="m-0 mt-1 text-[13px] text-[#6B7280]">
                              {optionLines.join(" · ")}
                            </p>
                          )}
                          {line.subscription && (
                            <p className="m-0 mt-1 text-[12px] font-medium text-[#2563EB]">
                              {line.subscription}
                            </p>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <span className="block text-[16px] font-bold text-[#111111] tabular-nums">
                            {line.linePrice || line.unitPrice}
                          </span>
                          {line.compareAtLinePrice && (
                            <span className="block text-[12px] text-[#9CA3AF] line-through tabular-nums">
                              {line.compareAtLinePrice}
                            </span>
                          )}
                        </div>
                      </div>

                      {designCode && (
                        <div className="cart-design-row">
                          <Badge variant="surface" size="sm">
                            Design code: {designCode}
                          </Badge>
                          {changedColors.length > 0 && (
                            <span
                              className="cart-color-dots"
                              aria-label={`Custom colors: ${changedColors.map((c) => c.name).join(", ")}`}
                              title={changedColors.map((c) => c.name).join(", ")}
                            >
                              {changedColors.map((c) => (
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
                          {editDesignHref && (
                            <a
                              href={editDesignHref}
                              className="text-[12px] font-semibold text-[#111111] underline hover:text-[#E10600]"
                            >
                              Edit design
                            </a>
                          )}
                        </div>
                      )}

                      {unavailable && (
                        <div className="mt-2">
                          <Badge variant="soft-sale" size="sm">
                            Unavailable — remove to checkout
                          </Badge>
                        </div>
                      )}

                      <div className="mt-4 flex items-center justify-between gap-4">
                        <div className={busy ? "opacity-60 pointer-events-none" : ""}>
                          <QuantityStepper
                            value={line.quantity}
                            min={1}
                            max={line.availableQuantity ?? 99}
                            onChange={(next) => {
                              if (busy || next === line.quantity) return;
                              void updateQuantity(line.lineItemId, next)
                                .then(() => {
                                  track("cart_quantity_updated", {
                                    product_id: line.productId,
                                    quantity: next,
                                  });
                                })
                                .catch(() => {});
                            }}
                          />
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            void removeLine(line.lineItemId)
                              .then(() => {
                                track("cart_item_removed", { product_id: line.productId });
                              })
                              .catch(() => {});
                          }}
                          className="inline-flex items-center gap-1.5 bg-transparent border-0 p-1 text-[13px] font-medium text-[#6B7280] hover:text-[#E10600] disabled:opacity-50"
                        >
                          <Icon name="trash" size={15} strokeWidth={1.7} />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Right column: Order Summary & Promo Code */}
            <aside className="cart-summary-col" aria-label="Order summary and promo code">
              <div className="cart-card">
                <h2 className="m-0 mb-5 kix-display-headline text-[24px] leading-7">
                  ORDER SUMMARY
                </h2>

                <div className="flex flex-col gap-3">
                  <div className="cart-summary-row">
                    <span className="text-[#6B7280]">
                      Subtotal ({itemCount} {itemCount === 1 ? "item" : "items"})
                    </span>
                    <span className="font-semibold text-[#111111] tabular-nums">
                      {cart?.subtotal || "$0.00"}
                    </span>
                  </div>

                  <div className="cart-summary-row">
                    <span className="text-[#6B7280]">Shipping</span>
                    <span className="font-medium text-[#6B7280]">Calculated at checkout</span>
                  </div>

                  {cart?.discounts && cart.discounts.length > 0 ? (
                    cart.discounts.map((d) => (
                      <div key={d.name} className="cart-summary-row text-[#2F6B3A]">
                        <span>{d.name || "Discount"}</span>
                        <span className="font-semibold tabular-nums">-{d.amount}</span>
                      </div>
                    ))
                  ) : cart?.discount ? (
                    <div className="cart-summary-row text-[#2F6B3A]">
                      <span>Discount</span>
                      <span className="font-semibold tabular-nums">-{cart.discount}</span>
                    </div>
                  ) : null}

                  {cart?.fees.map((fee) => (
                    <div key={fee.name} className="cart-summary-row">
                      <span className="text-[#6B7280]">{fee.name}</span>
                      <span className="font-semibold text-[#111111] tabular-nums">{fee.amount}</span>
                    </div>
                  ))}

                  {!cart?.pricesIncludeTax &&
                    cart?.taxes.map((tax) => (
                      <div key={tax.name} className="cart-summary-row">
                        <span className="text-[#6B7280]">{tax.name || "Tax"}</span>
                        <span className="font-semibold text-[#111111] tabular-nums">{tax.amount}</span>
                      </div>
                    ))}

                  <div className="mt-1 pt-3 border-t border-[#EDE8E1]">
                    <div className="cart-summary-row">
                      <span className="text-[16px] font-bold uppercase tracking-[0.02em] text-[#111111]">
                        Total
                      </span>
                      <span className="text-[20px] font-bold text-[#111111] tabular-nums">
                        {cart?.total || cart?.subtotal || "$0.00"}
                      </span>
                    </div>
                    {cart?.pricesIncludeTax && (
                      <p className="m-0 mt-1 text-[11px] text-[#6B7280]">Tax included in prices.</p>
                    )}
                  </div>
                </div>

                <div className="mt-5">
                  <Button
                    variant="primary"
                    display
                    centered
                    leftIcon="lock"
                    loading={checkoutBusy}
                    disabled={busy || checkoutBusy || hasUnavailableLine}
                    onClick={handleCheckout}
                    className="w-full"
                  >
                    CHECKOUT
                  </Button>
                  {hasUnavailableLine && (
                    <p className="m-0 mt-2 text-[12px] text-[#E10600]">
                      Remove unavailable items above before checking out.
                    </p>
                  )}
                </div>
              </div>

              <div className="cart-card">
                <div className="flex items-center gap-2 mb-3">
                  <Icon name="tag" size={16} strokeWidth={1.7} className="text-[#111111]" />
                  <h2 className="m-0 text-[12px] font-bold uppercase tracking-[0.06em] text-[#111111]">
                    PROMO CODE
                  </h2>
                </div>

                <form onSubmit={handleApplyPromo} className="flex items-start gap-2">
                  <Input
                    variant="text"
                    value={promoInput}
                    onChange={(val) => {
                      setPromoInput(val);
                      if (promoError) setPromoError(null);
                    }}
                    placeholder="Enter promo code"
                    ariaLabel="Promo code"
                    disabled={busy || promoSubmitting}
                    className="flex-1 min-w-0"
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    loading={promoSubmitting}
                    disabled={busy || promoSubmitting}
                    className="w-auto px-4 shrink-0"
                  >
                    APPLY
                  </Button>
                </form>

                {promoError && (
                  <p className="m-0 mt-2 text-[12px] font-medium text-[#E10600]" role="alert">
                    {promoError}
                  </p>
                )}

                {cart?.coupon && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-[8px] bg-[#DCFCE7] px-3 py-2 text-[12px] font-semibold text-[#2F6B3A]">
                    <span className="truncate">
                      Applied: {cart.coupon.code}
                    </span>
                    <button
                      type="button"
                      disabled={busy || promoSubmitting}
                      aria-label={`Remove promo code ${cart.coupon.code}`}
                      onClick={handleRemovePromo}
                      className="bg-transparent border-0 p-0.5 text-[#2F6B3A] hover:text-[#111111]"
                    >
                      <Icon name="close" size={14} strokeWidth={2} />
                    </button>
                  </div>
                )}

                <div className="cart-perks-list">
                  <div className="cart-perk-row">
                    <Icon name="shield" size={16} strokeWidth={1.6} className="shrink-0 mt-0.5 text-[#111111]" />
                    <span>
                      <strong className="text-[#111111]">Secure Wix Checkout</strong> — Shipping, tax, and payment finalize securely with Wix.
                    </span>
                  </div>
                  <div className="cart-perk-row">
                    <Icon name="package" size={16} strokeWidth={1.6} className="shrink-0 mt-0.5 text-[#111111]" />
                    <span>
                      <strong className="text-[#111111]">Custom Design Codes</strong> — Every 3D customization code stays attached to your order.
                    </span>
                  </div>
                </div>
              </div>
            </aside>
          </div>

          {renderRecommendations()}

          {/* Sticky mobile checkout bar (<= 767px) */}
          <div className="cart-mobile-checkout-bar">
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280]">
                Total ({itemCount})
              </span>
              <span className="block text-[18px] font-bold text-[#111111] tabular-nums truncate">
                {cart?.total || cart?.subtotal || "$0.00"}
              </span>
            </div>
            <Button
              variant="primary"
              display
              centered
              leftIcon="lock"
              loading={checkoutBusy}
              disabled={busy || checkoutBusy || hasUnavailableLine}
              onClick={handleCheckout}
              className="w-auto px-6 h-11 shrink-0"
            >
              CHECKOUT
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
