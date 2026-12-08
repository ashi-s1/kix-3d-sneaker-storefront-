// Batch lookup of Stores catalog product slugs & thumbnails by product ID.
import { productsV3 } from "@wix/stores";
import { wixModule } from "../sdk";
import { imgSrc } from "../media";

const productsApi = wixModule(productsV3);

export interface ProductRef {
  id: string;
  slug: string;
  name: string;
  imageUrl: string;
}

const refCache = new Map<string, ProductRef>();

function rawId(raw: Record<string, any> | null | undefined): string {
  return String(raw?._id ?? raw?.id ?? "");
}

/**
 * Look up slug/name/main image for a set of catalog product IDs using one batched
 * `productsV3.queryProducts().in("_id", ...)` query. Cached per session/module lifetime.
 * Non-fatal: missing products are omitted so callers stay usable if an item was removed.
 */
export async function fetchProductRefsByIds(productIds: string[]): Promise<Record<string, ProductRef>> {
  const unique = [...new Set(productIds.map((id) => id.trim()).filter(Boolean))];
  const out: Record<string, ProductRef> = {};
  const missing: string[] = [];

  for (const id of unique) {
    const hit = refCache.get(id);
    if (hit) {
      out[id] = hit;
    } else {
      missing.push(id);
    }
  }

  if (missing.length > 0) {
    try {
      for (let i = 0; i < missing.length; i += 50) {
        const batch = missing.slice(i, i + 50);
        const res = await productsApi
          .queryProducts()
          .in("_id", batch)
          .limit(batch.length)
          .find();
        for (const p of (res.items ?? []) as Record<string, any>[]) {
          const id = rawId(p);
          const slug = typeof p.slug === "string" ? p.slug : "";
          if (!id || !slug) continue;
          const ref: ProductRef = {
            id,
            slug,
            name: typeof p.name === "string" ? p.name : "",
            imageUrl: imgSrc(p.media?.main, 300, 300),
          };
          refCache.set(id, ref);
          out[id] = ref;
        }
      }
    } catch {
      /* Slug lookup is a progressive enhancement — cart/orders still render cleanly without it. */
    }
  }

  return out;
}
