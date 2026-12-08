// Centralized PostHog product analytics wrapper with typed event catalog.
// Never sends personal data or shopper-typed text; failures never block UI or navigation.

export type ProductClickTrigger = "card_image" | "card_title" | "quick_bag";
export type ProductClickSection = "new_arrivals" | "popular" | "explore" | "recommendations";
export type PromotionPlacement = "hero_carousel" | "promo_banner";
export type ExploreFilterType = "price" | "color" | "search" | "clear_all";
export type Viewer3DTrigger = "stage_button" | "thumbnail";
export type Viewer3DFallbackReason =
  | "webgl_unavailable"
  | "load"
  | "chunk"
  | "timeout"
  | "context_lost"
  | "render";

export interface AnalyticsEventMap {
  product_clicked: {
    product_id: string;
    product_slug: string;
    product_name: string;
    price: string;
    section: ProductClickSection;
    position: number;
    trigger: ProductClickTrigger;
  };
  product_viewed: {
    product_id: string;
    product_slug: string;
    product_name: string;
    price: string;
    category_slug: string;
    colorway_count: number;
    size_count: number;
  };
  product_added_to_cart: {
    product_id: string;
    product_slug: string;
    product_name: string;
    variant_id: string;
    color_name: string;
    size_name: string;
    price: string;
    quantity: number;
    has_design_code: boolean;
    design_code?: string;
    viewed_3d: boolean;
  };
  promotion_clicked: {
    promotion_id: string;
    promotion_name: string;
    placement: PromotionPlacement;
    slide_index?: number;
    product_slug?: string;
    target_url: string;
  };
  category_clicked: {
    category_id: string;
    category_slug: string;
    category_name: string;
    position: number;
    placement: "home_categories";
  };
  explore_viewed: {
    category_slug: string;
    has_query: boolean;
    has_price_filter: boolean;
    has_color_filter: boolean;
    result_count: number;
  };
  explore_category_selected: {
    category_id: string;
    category_slug: string;
    category_name: string;
    product_count: number;
    surface: "sidebar" | "mobile_pills";
  };
  explore_filter_applied: {
    filter_type: ExploreFilterType;
    category_slug: string;
    min_price?: number;
    max_price?: number;
    color_label?: string;
    has_query: boolean;
    query_length: number;
  };
  product_3d_opened: {
    product_id: string;
    product_slug: string;
    product_name: string;
    trigger: Viewer3DTrigger;
    color_name: string;
    choice_id: string;
  };
  product_3d_loaded: {
    product_id: string;
    product_slug: string;
    load_ms: number;
    mesh_count: number;
    color_name: string;
  };
  product_3d_color_changed: {
    product_id: string;
    product_slug: string;
    color_name: string;
    choice_id: string;
  };
  product_3d_closed: {
    product_id: string;
    product_slug: string;
    trigger: Viewer3DTrigger;
  };
  product_3d_interacted: {
    product_id: string;
    product_slug: string;
    color_name: string;
    interaction: "orbit";
  };
  product_3d_fallback: {
    product_id: string;
    product_slug: string;
    reason: Viewer3DFallbackReason;
  };
  product_3d_customizer_opened: {
    product_id: string;
    product_slug: string;
    base_color_name: string;
  };
  product_3d_part_colored: {
    product_id: string;
    product_slug: string;
    part_zone: string;
    part_label: string;
    color_hex: string;
  };
  product_3d_design_reset: {
    product_id: string;
    product_slug: string;
    base_color_name: string;
  };
  product_3d_design_saved: {
    product_id: string;
    product_slug: string;
    design_id: string;
    part_count: number;
    unique_colors: number;
  };
  product_3d_design_loaded: {
    product_id: string;
    product_slug: string;
    design_id: string;
    source: "product_page" | "url_param";
  };
  product_3d_design_deleted: {
    product_id: string;
    product_slug: string;
    design_id: string;
    surface: "product_page" | "account";
  };
  cart_viewed: {
    item_count: number;
    line_count: number;
    has_custom_design: boolean;
    has_coupon: boolean;
  };
  cart_quantity_updated: {
    product_id: string;
    quantity: number;
  };
  cart_item_removed: {
    product_id: string;
  };
  cart_coupon_updated: {
    action: "applied" | "removed";
    success: boolean;
  };
  checkout_started: {
    source: "cart" | "product_page";
    item_count: number;
    has_custom_design: boolean;
    has_coupon: boolean;
  };
  thank_you_viewed: {
    has_order_id: boolean;
    order_found: boolean;
    item_count?: number;
    has_custom_design?: boolean;
  };
  account_orders_viewed: {
    order_count: number;
    page_index: number;
  };
}

interface PostHogWindow {
  posthog?: {
    capture?: (event: string, properties?: Record<string, unknown>) => void;
    captureException?: (error: unknown, additionalProperties?: Record<string, unknown>) => void;
  };
}

/** Capture a typed analytics event safely; never throws or blocks user actions. */
export function track<K extends keyof AnalyticsEventMap>(
  event: K,
  properties: AnalyticsEventMap[K],
): void {
  if (typeof window === "undefined") return;
  try {
    const ph = (window as unknown as PostHogWindow).posthog;
    ph?.capture?.(event, properties as unknown as Record<string, unknown>);
  } catch {
    /* analytics failures never block the UI */
  }
}

/** Report a caught error to PostHog Error Tracking safely; never throws or blocks UI. */
export function captureError(error: unknown, properties?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  try {
    const ph = (window as unknown as PostHogWindow).posthog;
    const normalized = error instanceof Error ? error : new Error(String(error));
    ph?.captureException?.(normalized, properties);
  } catch {
    /* error reporting failures never block the UI */
  }
}
