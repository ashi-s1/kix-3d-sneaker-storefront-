// Read 3D model metadata, part-to-zone mappings, and colorway presets from the ProductModels CMS collection.
import { wixFetch } from "../sdk";

export interface ProductModelPart {
  node: string;
  zone: string;
  label?: string;
}

export interface ProductModelPreset {
  choiceId: string;
  color: string;
  zones: Record<string, string>;
}

export interface ProductModelData {
  productId: string;
  productSlug: string;
  productName: string;
  modelUrl: string;
  rotateYDegrees: number;
  madeFromColor: string | null;
  zones: string[];
  parts: ProductModelPart[];
  presets: ProductModelPreset[];
}

export interface ProductModelResult {
  model: ProductModelData | null;
  error: string | null;
}

const COLLECTION_ID = "ProductModels";

function normalizeModelItem(raw: Record<string, any> | undefined, fallbackProductId: string): ProductModelData | null {
  const modelUrl = typeof raw?.modelUrl === "string" ? raw.modelUrl.trim() : "";
  if (!modelUrl) return null;

  const parts: ProductModelPart[] = Array.isArray(raw?.parts)
    ? raw.parts
        .filter((p: any) => p && typeof p.node === "string" && typeof p.zone === "string")
        .map((p: any) => ({
          node: p.node,
          zone: p.zone,
          ...(typeof p.label === "string" ? { label: p.label } : {}),
        }))
    : [];

  const presets: ProductModelPreset[] = Array.isArray(raw?.presets)
    ? raw.presets
        .filter((p: any) => p && typeof p.choiceId === "string" && p.zones && typeof p.zones === "object")
        .map((p: any) => ({
          choiceId: p.choiceId,
          color: typeof p.color === "string" ? p.color : "",
          zones: p.zones as Record<string, string>,
        }))
    : [];

  return {
    productId: typeof raw?.productId === "string" ? raw.productId : fallbackProductId,
    productSlug: typeof raw?.productSlug === "string" ? raw.productSlug : "",
    productName: typeof raw?.productName === "string" ? raw.productName : "",
    modelUrl,
    rotateYDegrees: typeof raw?.rotateYDegrees === "number" && Number.isFinite(raw.rotateYDegrees)
      ? raw.rotateYDegrees
      : 0,
    madeFromColor: typeof raw?.madeFromColor === "string" ? raw.madeFromColor : null,
    zones: Array.isArray(raw?.zones) ? raw.zones.filter((z: unknown) => typeof z === "string") : [],
    parts,
    presets,
  };
}

/** Fetch one product's 3D model record by product ID from Wix CMS (`ProductModels`). */
export async function fetchProductModel(productId: string): Promise<ProductModelResult> {
  if (!productId) return { model: null, error: null };
  try {
    const res = await wixFetch(
      `/wix-data/v2/items/${encodeURIComponent(productId)}?dataCollectionId=${COLLECTION_ID}`,
      { method: "GET" },
    );
    if (res.status === 404) {
      return { model: null, error: null };
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        model: null,
        error: json?.message ?? `ProductModels fetch failed (${res.status})`,
      };
    }
    const model = normalizeModelItem(json?.dataItem?.data, productId);
    return { model, error: model ? null : "ProductModels record is missing modelUrl" };
  } catch (err) {
    return {
      model: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
