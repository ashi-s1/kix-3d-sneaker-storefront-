// Member-owned 3D customizer designs stored in the SavedDesigns Wix CMS collection.
// Runs in the browser as the signed-in member via wixFetch (no auth.elevate).
import { wixFetch } from "../sdk";
import type { DesignColorSlice } from "./customizer";

const COLLECTION_ID = "SavedDesigns";

export interface SavedDesign {
  id: string;
  designCode: string;
  name: string;
  productId: string;
  productSlug: string;
  productName: string;
  baseChoiceId: string;
  baseColorName: string;
  partColors: Record<string, string>;
  swatches: DesignColorSlice[];
  createdDate: string;
}

export interface CreateSavedDesignInput {
  designCode: string;
  name: string;
  productId: string;
  productSlug: string;
  productName: string;
  baseChoiceId: string;
  baseColorName: string;
  partColors: Record<string, string>;
  swatches: DesignColorSlice[];
}

function parseDateIso(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object" && "$date" in raw && typeof (raw as any).$date === "string") {
    return (raw as any).$date;
  }
  return "";
}

function toSavedDesign(rawItem: any): SavedDesign | null {
  const data = rawItem?.data ?? rawItem;
  const id = String(rawItem?.id ?? data?._id ?? "").trim();
  const productId = typeof data?.productId === "string" ? data.productId : "";
  if (!id || !productId) return null;

  const rawPartColors =
    data?.partColors && typeof data.partColors === "object" ? data.partColors : {};
  const partColors: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawPartColors)) {
    if (typeof v === "string") partColors[k] = v;
  }

  const swatches: DesignColorSlice[] = Array.isArray(data?.swatches)
    ? data.swatches
        .filter((s: any) => s && typeof s.color === "string" && typeof s.ratio === "number")
        .map((s: any) => ({ color: s.color, ratio: s.ratio }))
    : [];

  return {
    id,
    designCode: typeof data?.designCode === "string" ? data.designCode : "",
    name: typeof data?.name === "string" ? data.name : "Custom Design",
    productId,
    productSlug: typeof data?.productSlug === "string" ? data.productSlug : "",
    productName: typeof data?.productName === "string" ? data.productName : "",
    baseChoiceId: typeof data?.baseChoiceId === "string" ? data.baseChoiceId : "",
    baseColorName: typeof data?.baseColorName === "string" ? data.baseColorName : "",
    partColors,
    swatches,
    createdDate: parseDateIso(data?._createdDate),
  };
}

function errorMessage(json: any, fallback: string): string {
  if (typeof json?.message === "string" && json.message) return json.message;
  if (typeof json?.error === "string" && json.error) return json.error;
  return fallback;
}

/** Query the signed-in member's saved designs, optionally filtered to one product. */
export async function listSavedDesigns(
  memberId: string,
  productId?: string,
): Promise<SavedDesign[]> {
  if (!memberId) return [];
  const filter: Record<string, unknown> = productId
    ? { _owner: memberId, productId }
    : { _owner: memberId };

  const res = await wixFetch("/wix-data/v2/items/query", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      dataCollectionId: COLLECTION_ID,
      query: {
        filter,
        sort: [{ fieldName: "_createdDate", order: "DESC" }],
        paging: { limit: 50, offset: 0 },
      },
    }),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(errorMessage(json, `Could not load saved designs (${res.status}).`));
  }

  const items = Array.isArray(json?.dataItems) ? json.dataItems : [];
  return items.map(toSavedDesign).filter((d: SavedDesign | null): d is SavedDesign => d !== null);
}

/** Fetch one saved design by ID as the signed-in author; returns null when not found or unauthorized. */
export async function getSavedDesignById(designId: string): Promise<SavedDesign | null> {
  if (!designId) return null;
  const res = await wixFetch(
    `/wix-data/v2/items/${encodeURIComponent(designId)}?dataCollectionId=${COLLECTION_ID}`,
    {
      method: "GET",
      headers: { Accept: "application/json" },
    },
  );
  if (res.status === 404 || res.status === 403 || res.status === 401) {
    return null;
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(errorMessage(json, `Could not load saved design (${res.status}).`));
  }
  return toSavedDesign(json?.dataItem);
}

/** Insert a new saved design into SavedDesigns (Wix stamps _owner from the member token). */
export async function createSavedDesign(input: CreateSavedDesignInput): Promise<SavedDesign> {
  const res = await wixFetch("/wix-data/v2/items", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      dataCollectionId: COLLECTION_ID,
      dataItem: {
        data: {
          designCode: input.designCode,
          name: input.name.trim(),
          productId: input.productId,
          productSlug: input.productSlug,
          productName: input.productName,
          baseChoiceId: input.baseChoiceId,
          baseColorName: input.baseColorName,
          partColors: input.partColors,
          swatches: input.swatches,
        },
      },
    }),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(errorMessage(json, `Could not save your design (${res.status}).`));
  }
  const saved = toSavedDesign(json?.dataItem);
  if (!saved) {
    throw new Error("Design was saved, but the returned record was incomplete.");
  }
  return saved;
}

/** Delete one saved design authored by the signed-in member. */
export async function deleteSavedDesign(designId: string): Promise<void> {
  if (!designId) return;
  const res = await wixFetch(
    `/wix-data/v2/items/${encodeURIComponent(designId)}?dataCollectionId=${COLLECTION_ID}`,
    {
      method: "DELETE",
      headers: { Accept: "application/json" },
    },
  );
  if (res.status === 404) return;
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error(errorMessage(json, `Could not delete saved design (${res.status}).`));
  }
}
