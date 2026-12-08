import type { ProductModelData, ProductModelPreset } from "./product-models";

export interface CustomizerPart {
  key: string;
  label: string;
  zone: string;
  nodes: string[];
}

export interface DesignColorSlice {
  color: string;
  ratio: number;
}

export interface PaletteColor {
  key: string;
  name: string;
  hex: string;
}

/**
 * 16-color palette with 1-character keys (omitting 'O' so '0' is never misread).
 * Key '0' is reserved for the base colorway's original color on each part.
 */
export const CUSTOMIZER_PALETTE: PaletteColor[] = [
  { key: "W", name: "Pure White", hex: "#FFFFFF" },
  { key: "S", name: "Sail", hex: "#EDE6D6" },
  { key: "G", name: "Wolf Gray", hex: "#9CA3AF" },
  { key: "C", name: "Charcoal", hex: "#3A3D42" },
  { key: "K", name: "Black", hex: "#111111" },
  { key: "R", name: "Kix Red", hex: "#E10600" },
  { key: "D", name: "Blaze Orange", hex: "#F2561D" },
  { key: "Y", name: "Volt", hex: "#D4E832" },
  { key: "E", name: "Forest", hex: "#2F6B3A" },
  { key: "A", name: "Sage", hex: "#A9C2A4" },
  { key: "T", name: "Teal", hex: "#0D9488" },
  { key: "B", name: "Cobalt", hex: "#2563EB" },
  { key: "N", name: "Navy", hex: "#1E3A5F" },
  { key: "P", name: "Grape", hex: "#5B2A86" },
  { key: "F", name: "Pink Foam", hex: "#EC5FA0" },
  { key: "M", name: "Mocha", hex: "#7A5238" },
];

const PALETTE_BY_KEY = new Map(CUSTOMIZER_PALETTE.map((c) => [c.key, c]));
const PALETTE_BY_HEX = new Map(CUSTOMIZER_PALETTE.map((c) => [c.hex.toUpperCase(), c]));
const CODE_PATTERN = /^KX([1-9][0-9]*)-([0-9A-NP-Z]+)$/;

/** Normalize #RGB or #RRGGBB strings to uppercase #RRGGBB. */
export function normalizeHex(hex: string | null | undefined, fallback = "#F4F4F2"): string {
  if (!hex) return fallback;
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  return `#${full.toUpperCase()}`;
}

/** Relative luminance helper for deciding whether a light swatch needs a border. */
export function isLightHex(hex?: string | null): boolean {
  if (!hex) return false;
  const full = normalizeHex(hex, "").slice(1);
  if (full.length !== 6) return false;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.78;
}

/** Resolve the preset matching `choiceId`, falling back to `madeFromColor` then first preset. */
export function resolveModelPreset(
  model: ProductModelData,
  choiceId: string | null,
): ProductModelPreset | null {
  if (!model.presets.length) return null;
  if (choiceId) {
    const exact = model.presets.find((p) => p.choiceId === choiceId);
    if (exact) return exact;
  }
  if (model.madeFromColor) {
    const base = model.presets.find((p) => p.color === model.madeFromColor);
    if (base) return base;
  }
  return model.presets[0] ?? null;
}

/**
 * Group model meshes that share the same `(zone, label)` so duplicate hardware
 * meshes (e.g. multiple "Lace loop" nodes) present as one clean customizer control.
 */
export function groupModelParts(model: ProductModelData): CustomizerPart[] {
  const grouped = new Map<string, CustomizerPart>();
  for (const part of model.parts) {
    const label = (part.label ?? part.node).trim();
    const key = `${part.zone}::${label}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.nodes.push(part.node);
    } else {
      grouped.set(key, {
        key,
        label,
        zone: part.zone,
        nodes: [part.node],
      });
    }
  }
  return [...grouped.values()];
}

/** Build a node -> hex map initialized from the selected colorway preset. */
export function buildPresetPartColors(
  model: ProductModelData,
  choiceId: string | null,
): Record<string, string> {
  const preset = resolveModelPreset(model, choiceId);
  const out: Record<string, string> = {};
  for (const part of model.parts) {
    out[part.node] = normalizeHex(preset?.zones?.[part.zone]);
  }
  return out;
}

/** True when any mesh node differs from the reference preset's colors. */
export function isCustomDesignModified(
  model: ProductModelData,
  partColors: Record<string, string>,
  choiceId: string | null,
): boolean {
  const baseline = buildPresetPartColors(model, choiceId);
  for (const part of model.parts) {
    const current = normalizeHex(partColors[part.node] ?? baseline[part.node]);
    if (current !== baseline[part.node]) {
      return true;
    }
  }
  return false;
}

function orderedChoiceIds(model: ProductModelData, choiceOrder?: string[]): string[] {
  if (choiceOrder && choiceOrder.length > 0) return choiceOrder;
  return model.presets.map((p) => p.choiceId);
}

/**
 * Encode a custom part-color state into a deterministic, reversible `KX<colorway>-<partKeys>`
 * design code (`<= 20` chars). Returns `null` when unmodified or unencodable.
 */
export function encodeDesignCode(
  model: ProductModelData,
  baseChoiceId: string | null,
  partColors: Record<string, string>,
  choiceOrder?: string[],
): string | null {
  const parts = groupModelParts(model);
  if (!parts.length) return null;

  const choices = orderedChoiceIds(model, choiceOrder);
  const resolvedIdx = baseChoiceId ? choices.indexOf(baseChoiceId) : -1;
  const colorwayIdx = resolvedIdx >= 0 ? resolvedIdx : 0;
  const effectiveChoiceId = choices[colorwayIdx] ?? baseChoiceId;
  const baseline = buildPresetPartColors(model, effectiveChoiceId);

  let anyModified = false;
  const chars: string[] = [];

  for (const part of parts) {
    const baseHex = baseline[part.nodes[0]] ?? "#F4F4F2";
    const currentHex = normalizeHex(partColors[part.nodes[0]] ?? baseHex);
    if (currentHex === baseHex) {
      chars.push("0");
      continue;
    }
    const paletteMatch = PALETTE_BY_HEX.get(currentHex);
    if (!paletteMatch) return null;
    anyModified = true;
    chars.push(paletteMatch.key);
  }

  if (!anyModified) return null;
  const code = `KX${colorwayIdx + 1}-${chars.join("")}`;
  return code.length <= 20 ? code : null;
}

export interface DecodedDesignCode {
  code: string;
  baseChoiceId: string;
  partColors: Record<string, string>;
}

/** True when a string uses the `KX...` custom design code prefix. */
export function isDesignCodeString(raw: string): boolean {
  return /^KX/i.test(raw.trim());
}

/**
 * Decode a `KX<colorway>-<partKeys>` design code back into its base colorway choice ID
 * and full node -> hex map. Returns `null` if invalid or incompatible with this model.
 */
export function decodeDesignCode(
  model: ProductModelData,
  rawCode: string,
  choiceOrder?: string[],
): DecodedDesignCode | null {
  const normalized = rawCode.trim().toUpperCase();
  const match = CODE_PATTERN.exec(normalized);
  if (!match) return null;

  const colorwayIdx = Number.parseInt(match[1], 10) - 1;
  const partKeys = match[2];
  const choices = orderedChoiceIds(model, choiceOrder);
  const baseChoiceId = choices[colorwayIdx];
  if (!baseChoiceId) return null;

  const parts = groupModelParts(model);
  if (partKeys.length !== parts.length) return null;

  const baseline = buildPresetPartColors(model, baseChoiceId);
  const partColors: Record<string, string> = { ...baseline };

  for (let i = 0; i < parts.length; i++) {
    const key = partKeys[i];
    if (key === "0") continue;
    const color = PALETTE_BY_KEY.get(key);
    if (!color) return null;
    const hex = normalizeHex(color.hex);
    for (const node of parts[i].nodes) {
      partColors[node] = hex;
    }
  }

  return {
    code: normalized,
    baseChoiceId,
    partColors,
  };
}

/**
 * Aggregate chosen colors across all model parts, weighted by actual 3D mesh surface
 * area (`partAreas`) when measured, falling back to equal per-mesh weights otherwise.
 */
export function buildProportionalSlices(
  model: ProductModelData,
  partColors: Record<string, string>,
  fallbackChoiceId: string | null = null,
  partAreas: Record<string, number> | null = null,
): DesignColorSlice[] {
  if (!model.parts.length) return [];
  const baseline = buildPresetPartColors(model, fallbackChoiceId);
  const useAreas = Boolean(
    partAreas && model.parts.some((p) => (partAreas[p.node] ?? 0) > 0),
  );

  const weights = new Map<string, number>();
  let totalWeight = 0;

  for (const part of model.parts) {
    const hex = normalizeHex(partColors[part.node] ?? baseline[part.node]);
    const weight = useAreas ? Math.max(0, partAreas?.[part.node] ?? 0) : 1;
    if (weight <= 0) continue;
    weights.set(hex, (weights.get(hex) ?? 0) + weight);
    totalWeight += weight;
  }

  if (totalWeight <= 0) return [];

  return [...weights.entries()].map(([color, weight]) => ({
    color,
    ratio: weight / totalWeight,
  }));
}

/** Build a CSS background string (`conic-gradient` or solid color) for a proportional swatch. */
export function buildConicGradient(slices: DesignColorSlice[]): string {
  if (slices.length === 0) return "#E5E7EB";
  if (slices.length === 1) return normalizeHex(slices[0].color);

  const totalRatio = slices.reduce((acc, s) => acc + (s.ratio > 0 ? s.ratio : 0), 0) || 1;
  let cursor = 0;
  const stops: string[] = [];

  slices.forEach((slice, idx) => {
    const startPct = cursor;
    const nextPct =
      idx === slices.length - 1
        ? 100
        : Math.min(100, cursor + (slice.ratio / totalRatio) * 100);
    const hex = normalizeHex(slice.color);
    stops.push(`${hex} ${startPct.toFixed(2)}% ${nextPct.toFixed(2)}%`);
    cursor = nextPct;
  });

  return `conic-gradient(from 0deg, ${stops.join(", ")})`;
}

/** Return deduplicated palette colors for the non-'0' changed parts in a `KX...` code. */
export function changedColorsFromCode(rawCode: string | null | undefined): PaletteColor[] {
  if (!rawCode) return [];
  const match = CODE_PATTERN.exec(rawCode.trim().toUpperCase());
  if (!match) return [];
  const seen = new Set<string>();
  const colors: PaletteColor[] = [];
  for (const ch of match[2]) {
    if (ch === "0" || seen.has(ch)) continue;
    const found = PALETTE_BY_KEY.get(ch);
    if (found) {
      seen.add(ch);
      colors.push(found);
    }
  }
  return colors;
}

/** True when the proportional swatch's weighted average color is light and needs a border. */
export function isMostlyLightSlices(slices: DesignColorSlice[]): boolean {
  if (!slices.length) return true;
  const totalRatio = slices.reduce((acc, s) => acc + s.ratio, 0) || 1;
  let weightedLum = 0;
  for (const s of slices) {
    const full = normalizeHex(s.color).slice(1);
    const r = Number.parseInt(full.slice(0, 2), 16);
    const g = Number.parseInt(full.slice(2, 4), 16);
    const b = Number.parseInt(full.slice(4, 6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    weightedLum += lum * (s.ratio / totalRatio);
  }
  return weightedLum > 0.78;
}
