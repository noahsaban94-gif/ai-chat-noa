import { z } from "zod"

export const CatalogProductSchema = z.object({
  sku: z.string().min(1, "SKU הוא שדה חובה"),
  productName: z.string().min(1, "שם מוצר הוא שדה חובה"),
  category: z.string().min(1),
  unit: z.string().min(1),
  keywords: z.string().optional().default(""),
  depositInfo: z.string().optional().nullable(),
  weightKg: z.coerce.number().nonnegative().optional().nullable(),
  defaultWarehouse: z.string().optional().nullable(),
  defaultDriver: z.string().optional().nullable(),
  listPrice: z.coerce.number().nonnegative().optional().nullable(),
  discountPercent: z.union([z.coerce.number(), z.string()]).optional().nullable(),
  netPriceBeforeVat: z.coerce.number().nonnegative().optional().nullable(), // המחיר העיקרי להצגה
  originWarehouse: z.string().optional().nullable(),
  depositInfoSecondary: z.string().optional().nullable(),
  mediaCode: z.string().optional().nullable(),
  imageUrl: z.string().url().optional().nullable().or(z.literal("")),
})

export type CatalogProduct = z.infer<typeof CatalogProductSchema>

export const CatalogResponseSchema = z.object({
  success: z.boolean(),
  source: z.enum(["sheet", "apps_script", "cache", "fallback"]),
  fetchedAt: z.string().datetime().or(z.string()), // ISO
  isStale: z.boolean().default(false),
  products: z.array(CatalogProductSchema),
  error: z.string().optional(),
})

export type CatalogResponse = z.infer<typeof CatalogResponseSchema>
export type CatalogSource = CatalogResponse["source"]

/**
 * מפרסר תא מספרי ומחזיר null עבור ערך ריק/לא תקין (לעולם לא ממיר ריק ל-0)
 */
export function parseCatalogNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null
  }
  if (typeof value === "string") {
    const cleaned = value
      .replace(/^"+|"+$/g, "")
      .replace(/[₪%,\s]/g, "")
      .trim()
    if (!cleaned || cleaned.toLowerCase() === "null" || cleaned.toLowerCase() === "undefined") {
      return null
    }
    const num = Number(cleaned)
    return Number.isFinite(num) && num >= 0 ? num : null
  }
  return null
}

/**
 * מפרסר ערך הנחה (מספר או מחרוזת כגון "10%"), מחזיר null כשהתא ריק
 */
export function parseCatalogDiscount(value: unknown): number | string | null {
  if (value === null || value === undefined) return null
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value === "string") {
    const trimmed = value.replace(/^"+|"+$/g, "").trim()
    if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "undefined") {
      return null
    }
    const numericOnly = trimmed.replace(/[₪%\s,]/g, "")
    if (!numericOnly) return null
    const parsedNum = Number(numericOnly)
    if (Number.isFinite(parsedNum) && !trimmed.includes("%")) {
      return parsedNum
    }
    return trimmed
  }
  return null
}

/**
 * מנרמל כתובת תמונה לחוזה (URL תקין, מחרוזת ריקה או null)
 */
export function normalizeCatalogImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.replace(/^"+|"+$/g, "").trim()
  if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "undefined") {
    return null
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString()
    }
    return null
  } catch {
    return null
  }
}

export interface CatalogProductLikeInput {
  sku: string
  productName?: string
  name?: string
  category?: string
  unit?: string
  keywords?: string
  depositInfo?: string | null
  deposits?: string | null
  weightKg?: number | string | null
  defaultWarehouse?: string | null
  warehouse?: string | null
  defaultDriver?: string | null
  driver?: string | null
  listPrice?: number | string | null
  discountPercent?: number | string | null
  netPriceBeforeVat?: number | string | null
  netPrice?: number | string | null
  originWarehouse?: string | null
  depositInfoSecondary?: string | null
  depositsSecondary?: string | null
  mediaCode?: string | null
  imageUrl?: string | null
}

/**
 * ממפה פריט קטלוג גולמי לאובייקט CatalogProduct מאומת ע״י CatalogProductSchema.safeParse
 */
export function toValidatedCatalogProduct(input: CatalogProductLikeInput): CatalogProduct | null {
  const sku = String(input.sku || "").trim()
  const productName = String(input.productName ?? input.name ?? "").trim()
  if (!sku || !productName) return null

  const candidate = {
    sku,
    productName,
    category: String(input.category || "").trim() || "חומרי בניין",
    unit: String(input.unit || "").trim() || "יח'",
    keywords: String(input.keywords || "").trim(),
    depositInfo: (input.depositInfo ?? input.deposits ?? "").toString().trim() || null,
    weightKg: parseCatalogNumber(input.weightKg),
    defaultWarehouse: (input.defaultWarehouse ?? input.warehouse ?? "").toString().trim() || null,
    defaultDriver: (input.defaultDriver ?? input.driver ?? "").toString().trim() || null,
    listPrice: parseCatalogNumber(input.listPrice),
    discountPercent: parseCatalogDiscount(input.discountPercent),
    netPriceBeforeVat: parseCatalogNumber(input.netPriceBeforeVat ?? input.netPrice),
    originWarehouse: (input.originWarehouse ?? "").toString().trim() || null,
    depositInfoSecondary: (input.depositInfoSecondary ?? input.depositsSecondary ?? "").toString().trim() || null,
    mediaCode: (input.mediaCode ?? "").toString().trim() || null,
    imageUrl: normalizeCatalogImageUrl(input.imageUrl),
  }

  const parsed = CatalogProductSchema.safeParse(candidate)
  return parsed.success ? parsed.data : null
}
