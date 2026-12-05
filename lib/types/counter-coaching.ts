import type { NotebookLmProductKnowledge } from "../notebooklm-knowledge"

export type ChatIntentType =
  | "counter_sales_training"
  | "logistics_ops"
  | "whatsapp_customer_reply"
  | "general_ops"

export interface CounterProductCard {
  sku: string
  name: string
  category: string
  unit: string
  weightKg?: number | null
  warehouse?: string
  originWarehouse?: string
  deposits?: string
  listPrice?: number | null
  discountPercent?: number | string | null
  netPrice?: number | null
  netPriceBeforeVat?: number | null
  mediaCode?: string
  imageUrl?: string
  videoUrl?: string
  techUrl?: string
  technicalInfo?: string
  sourceLabel: string
}

export interface CounterSpecCard {
  id: string
  title: string
  sku?: string
  summary: string
  techUrl?: string
  steps?: string[]
  safetyNotes?: string[]
  sourceName: string
}

export interface CounterVideoCard {
  id: string
  title: string
  sku?: string
  videoUrl: string
  duration?: string
  keyTechnicalSteps?: string[]
}

export interface CounterPresentationCard {
  id: string
  title: string
  category: string
  summary: string
  sourceType: "internal_deck" | "manufacturer_spec"
  externalUrl?: string
  slides?: Array<{
    heading: string
    bullets: string[]
  }>
}

export interface CounterKnowledgeBundle {
  intent: ChatIntentType
  subIntent?: string
  hasVerifiedData: boolean
  products: CounterProductCard[]
  specs: CounterSpecCard[]
  videos: CounterVideoCard[]
  presentations: CounterPresentationCard[]
  complementaryProducts: CounterProductCard[]
  notebookLmInsights?: NotebookLmProductKnowledge[]
}
