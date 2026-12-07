/**
 * NOA CX – טיפוסים למנוע חוויית לקוח (נתיב מקביל ל-/chat)
 * ח. סבן חומרי בניין (1994) בע״מ
 */

export type Lang = "he" | "ar"

export type Domain = "waterproofing" | "other" | "unknown"

export type Area =
  | "roof"
  | "balcony"
  | "wet_room"
  | "basement"
  | "pool"
  | "joints"
  | "foundation"
  | "unknown"

export type Substrate =
  | "concrete"
  | "old_bitumen"
  | "existing_tile"
  | "blocks"
  | "plaster"
  | "metal"
  | "unknown"

export type Condition =
  | "new"
  | "repair"
  | "leak"
  | "renovation"
  | "unknown"

export type Exposure =
  | "uv_drained"
  | "uv_standing"
  | "covered"
  | "negative_pressure"
  | "buried"
  | "chemical"
  | "unknown"

export type FactStatus = "empty" | "stated" | "confirmed" | "unknown"

export type Fact<T> = {
  value: T | null
  status: FactStatus
  source?: "chip" | "text" | "memory" | "system"
  updatedAt?: string
}

export type Facts = {
  domain: Fact<Domain>
  area: Fact<Area>
  substrate: Fact<Substrate>
  condition: Fact<Condition>
  exposure: Fact<Exposure>
}

export type Stage =
  | "domain"
  | "area"
  | "substrate"
  | "condition"
  | "exposure"
  | "summary"
  | "results"
  | "request"
  | "handoff"

export type MessageRole = "user" | "noa" | "system"

export type MessageType =
  | "text"
  | "question"
  | "summary"
  | "products"
  | "handoff"
  | "banner"

export type AdvisorMessage = {
  id: string
  role: MessageRole
  type: MessageType
  text: string
  createdAt: string
  meta?: Record<string, unknown>
}

export type ConsentStatus = "unknown" | "local_only" | "cloud_allowed" | "revoked"

export type CustomerDNA = {
  language: Lang
  preferredDomain?: Domain
  lastArea?: Area
  lastSubstrate?: Substrate
  notes?: string
}

export type CustomerRecord = {
  customerId: string
  anonymousId: string
  displayName?: string
  phone?: string
  language: Lang
  createdAt: string
  lastSeenAt: string
  customerDNA: CustomerDNA
  consentStatus: ConsentStatus
}

export type ConversationStatus = "active" | "completed" | "handed_off" | "abandoned"

export type ConversationRecord = {
  conversationId: string
  customerId: string
  createdAt: string
  updatedAt: string
  status: ConversationStatus
  currentStage: Stage
  selectedAnswers: Partial<Record<keyof Facts, string>>
  diagnosis?: string
  recommendedProductSkus?: string[]
  conversationSummary?: string
  lang: Lang
  channel: "advisor_web"
}

export type MemoryFactStatus = "stated" | "confirmed" | "unknown"

export type CustomerMemoryFact = {
  id: string
  customerId: string
  category: keyof Facts | "contact" | "project" | "other"
  factKey: string
  factValue: string
  status: MemoryFactStatus
  sourceConversationId: string
  updatedAt: string
}

export type CartLine = {
  sku: string
  nameHe: string
  nameAr?: string
  brand: string
  unit: string
  quantity: number
  reason?: string
  caveats?: string[]
  source?: string
  verified: boolean
}

export type ShoppingCartRecord = {
  cartId: string
  customerId: string
  conversationId: string
  items: CartLine[]
  pendingQuestions: string[]
  updatedAt: string
}

/** שורת התאמה מקצועית – מקור האמת: טאב Google Sheets */
export type MatchCatalogRow = {
  sku: string
  productName: string
  brand: "Sika" | "Tambour" | "Nirlat" | "Termokir" | string
  category: string
  useDomain: string
  applicationArea: string
  substrate: string
  problemSolved: string
  exposure: string
  limitations: string
  companionSkus: string
  specUrl?: string
  videoUrl?: string
  imageUrl?: string
  source: string
  verifiedAt?: string
}

export type LocalAdvisorState = {
  version: 1
  customerId: string
  anonymousId: string
  activeConversationId: string | null
  language: Lang
  consentStatus: ConsentStatus
  facts: Facts
  stage: Stage
  messages: AdvisorMessage[]
  cart: CartLine[]
  updatedAt: string
}

export type SyncQueueItem = {
  id: string
  kind: "customer" | "conversation" | "message" | "memory" | "cart"
  payload: unknown
  createdAt: string
  tries: number
}
