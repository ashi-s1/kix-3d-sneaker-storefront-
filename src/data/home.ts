import type { ProductSummary } from "../wix/storefront/types";

export interface HeroSlide {
  id: string;
  productSlug: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  imageUrl: string;
  imageAlt: string;
}

export interface PromoBannerData {
  id: string;
  productSlug: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  imageUrl: string;
  imageAlt: string;
}

interface HeroSlideSpec {
  id: string;
  productSlug: string;
  eyebrow: string;
  fallbackHeadline: string;
  subtitle: string;
  ctaLabel: string;
}

export const HERO_SLIDE_SPECS: HeroSlideSpec[] = [
  {
    id: "slide-kix-court-1-retro",
    productSlug: "kix-court-1-retro",
    eyebrow: "NEW RELEASE",
    fallbackHeadline: "KIX COURT 1 RETRO",
    subtitle: "Timeless style. Reimagined for today.",
    ctaLabel: "Shop Now",
  },
  {
    id: "slide-kix-pacer-2",
    productSlug: "kix-pacer-2",
    eyebrow: "RUNNING STUDIO",
    fallbackHeadline: "KIX PACER 2",
    subtitle: "Featherlight knit built to move faster.",
    ctaLabel: "Shop Now",
  },
  {
    id: "slide-kix-strap-high-lx",
    productSlug: "kix-strap-high-lx",
    eyebrow: "CUSTOMIZE IN 3D",
    fallbackHeadline: "KIX STRAP HIGH LX",
    subtitle: "Spin every angle and dial in your colorway.",
    ctaLabel: "Shop Now",
  },
  {
    id: "slide-kix-summit-high",
    productSlug: "kix-summit-high",
    eyebrow: "COURT DROP",
    fallbackHeadline: "KIX SUMMIT HIGH",
    subtitle: "Classic high-top poise with custom zone control.",
    ctaLabel: "Shop Now",
  },
];

export const PROMO_BANNER_SPEC = {
  id: "limited-collection",
  productSlug: "kix-nightshift-high",
  eyebrow: "LIMITED COLLECTION",
  headline: "BUILT FOR WHAT'S NEXT",
  subtitle: "Icons, reimagined.",
  ctaLabel: "Explore",
  ctaHref: "/explore",
} as const;

export const HOME_MEMBER_PERKS = [
  {
    icon: "refresh" as const,
    title: "3D Studio Customizer",
    description: "Spin any pair and recolor every zone before you buy.",
  },
  {
    icon: "bookmark" as const,
    title: "Saved Designs",
    description: "Keep custom colorways in your profile with a design code.",
  },
  {
    icon: "lock" as const,
    title: "Member Drops",
    description: "First look at seasonal silhouettes and studio releases.",
  },
];

/** Pair live Wix Stores products with home editorial slide copy. */
export function buildHeroSlides(productsBySlug: Map<string, ProductSummary>): HeroSlide[] {
  return HERO_SLIDE_SPECS.map((spec) => {
    const product = productsBySlug.get(spec.productSlug);
    const headline = product ? product.name.toUpperCase() : spec.fallbackHeadline;
    return {
      id: spec.id,
      productSlug: spec.productSlug,
      eyebrow: spec.eyebrow,
      headline,
      subtitle: spec.subtitle,
      ctaLabel: spec.ctaLabel,
      ctaHref: `/products/${encodeURIComponent(spec.productSlug)}`,
      imageUrl: product?.imageUrl ?? "",
      imageAlt: product ? `${product.name} sneaker` : spec.fallbackHeadline,
    };
  });
}

/** Pair live Wix Stores featured sneaker image with the mid-page promo banner copy. */
export function buildPromoBanner(productsBySlug: Map<string, ProductSummary>): PromoBannerData {
  const product = productsBySlug.get(PROMO_BANNER_SPEC.productSlug);
  return {
    id: PROMO_BANNER_SPEC.id,
    productSlug: PROMO_BANNER_SPEC.productSlug,
    eyebrow: PROMO_BANNER_SPEC.eyebrow,
    headline: PROMO_BANNER_SPEC.headline,
    subtitle: PROMO_BANNER_SPEC.subtitle,
    ctaLabel: PROMO_BANNER_SPEC.ctaLabel,
    ctaHref: PROMO_BANNER_SPEC.ctaHref,
    imageUrl: product?.imageUrl ?? "",
    imageAlt: product ? `${product.name} sneaker` : "Kix Limited Collection sneaker",
  };
}
