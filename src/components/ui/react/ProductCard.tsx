import React from "react";
import { Badge, type BadgeVariant } from "./Badge";
import { IconButton } from "./IconButton";
import { Icon } from "./Icon";
import { imgAttrs } from "../../../wix/media";

export type TileTone = "stone" | "mint" | "peach" | "blush" | "lavender";

export interface ProductCardAnalytics {
  id: string;
  slug: string;
  section: "new_arrivals" | "popular" | "explore" | "recommendations";
  position: number;
}

export interface ProductCardProps {
  title: string;
  price: string;
  originalPrice?: string;
  imageSrc: string;
  imageAlt: string;
  imageSizes?: string;
  href?: string;
  quickAddHref?: string;
  tileTone?: TileTone;
  fullBleed?: boolean;
  badgeText?: string;
  badgeVariant?: BadgeVariant;
  rating?: number;
  analytics?: ProductCardAnalytics;
  className?: string;
  onQuickAdd?: () => void;
}

/** Product card primitive with pastel tile, optional badge, quick-add button, price, and optional rating preview. */
export function ProductCard({
  title,
  price,
  originalPrice,
  imageSrc,
  imageAlt,
  imageSizes,
  href,
  quickAddHref,
  tileTone = "stone",
  fullBleed = false,
  badgeText,
  badgeVariant = "solid-primary",
  rating,
  analytics,
  className = "",
  onQuickAdd,
}: ProductCardProps) {
  const showRating = typeof rating === "number";
  const fullStars = showRating ? Math.floor(rating) : 0;
  const hasHalf = showRating ? rating - fullStars >= 0.5 : false;

  const tileClasses = [
    "kix-product-tile",
    `kix-product-tile--${tileTone}`,
    fullBleed ? "kix-product-tile--bleed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const mediaProps =
    imageSrc && imageSizes
      ? imgAttrs(imageSrc, imageSizes)
      : imageSrc
        ? { src: imageSrc, loading: "lazy" as const }
        : null;

  const imageEl =
    mediaProps && "src" in mediaProps ? (
      <img {...mediaProps} alt={imageAlt} />
    ) : (
      <div className="w-full h-full flex items-center justify-center text-xs text-[#6B7280]" aria-hidden="true">
        {title}
      </div>
    );

  const dataAttrs = (trigger: "card_image" | "card_title" | "quick_bag") =>
    analytics
      ? {
          "data-analytics-product": "true",
          "data-product-id": analytics.id,
          "data-product-slug": analytics.slug,
          "data-product-name": title,
          "data-product-price": price,
          "data-product-section": analytics.section,
          "data-product-pos": String(analytics.position),
          "data-product-trigger": trigger,
        }
      : {};

  return (
    <article className={`kix-product-card ${className}`.trim()}>
      <div className={tileClasses}>
        {badgeText && (
          <div className="kix-product-badge-pos">
            <Badge variant={badgeVariant} size="sm">
              {badgeText}
            </Badge>
          </div>
        )}
        {href ? (
          <a href={href} className="block w-full h-full" {...dataAttrs("card_image")}>
            {imageEl}
          </a>
        ) : (
          imageEl
        )}
        <div className="kix-product-action-pos">
          {quickAddHref ? (
            <a
              href={quickAddHref}
              aria-label={`View ${title}`}
              className="kix-icon-btn kix-icon-btn--tile no-underline"
              {...dataAttrs("quick_bag")}
            >
              <Icon name="bag" size={15} strokeWidth={1.7} />
            </a>
          ) : (
            <IconButton
              icon="bag"
              variant="tile"
              label={`Quick add ${title}`}
              onClick={onQuickAdd}
              {...dataAttrs("quick_bag")}
            />
          )}
        </div>
      </div>

      {href ? (
        <a href={href} className="no-underline text-inherit block" {...dataAttrs("card_title")}>
          <h3 className="kix-product-title">{title}</h3>
          <div className="kix-product-price-row mt-1">
            <span className={originalPrice ? "kix-product-price--sale" : ""}>{price}</span>
            {originalPrice && (
              <span className="kix-product-price--original">{originalPrice}</span>
            )}
          </div>
        </a>
      ) : (
        <>
          <h3 className="kix-product-title">{title}</h3>
          <div className="kix-product-price-row">
            <span className={originalPrice ? "kix-product-price--sale" : ""}>{price}</span>
            {originalPrice && (
              <span className="kix-product-price--original">{originalPrice}</span>
            )}
          </div>
        </>
      )}

      {showRating && (
        <div className="flex items-center gap-0.5" aria-label={`Rated ${rating} out of 5`}>
          {[0, 1, 2, 3, 4].map((idx) => {
            const filled = idx < fullStars;
            const partial = idx === fullStars && hasHalf;
            return (
              <Icon
                key={idx}
                name="star"
                size={11}
                strokeWidth={1.6}
                fill={filled || partial ? "#111111" : "none"}
                className={filled || partial ? "text-[#111111]" : "text-[#D1D5DB]"}
              />
            );
          })}
        </div>
      )}
    </article>
  );
}
