export type ReliabilityStamp =
  | "verified_manufacturer"
  | "verified_dictionary"
  | "external_pending"
  | "missing_info"
  | "source_conflict"
  | "not_applicable"

export const RELIABILITY_STAMP_LABELS: Record<ReliabilityStamp, string> = {
  verified_manufacturer: "מאומת ממקור יצרן",
  verified_dictionary: "מאומת מהמילון",
  external_pending: "מקור חיצוני ממתין לאימות",
  missing_info: "חסר מידע",
  source_conflict: "קיימת סתירה בין מקורות",
  not_applicable: "N/A",
}

export type KnowledgeStatus = "מאומת" | "חלקי" | "חסר מקור" | "נדרשת בדיקת התאמה"

export type ProductRole = "BASE" | "REQUIRED" | "COMPLEMENTARY"

export interface TechnicalSpecField {
  key:
    | "usesAndPurpose"
    | "suitableSubstrates"
    | "substratePreparation"
    | "applicationMethod"
    | "layerThicknessAndConsumption"
    | "workingAndDryingTimes"
    | "applicationLimitations"
    | "safety"
    | "officialStandard"
  label: string
  value: string | null
  stamp: ReliabilityStamp
  source: string
  isRelevant: boolean
}

export interface MediaVerificationChecks {
  nameAndSkuMatch: boolean
  manufacturerMatch: boolean
  productTypeMatch: boolean
  linkValid: boolean
  mediaSource: string
}

export interface VerifiedImageMedia {
  url: string | null
  verified: boolean
  stamp: ReliabilityStamp
  alt: string
  checks: MediaVerificationChecks
}

export interface VerifiedVideoMedia {
  url: string | null
  videoId: string | null
  title: string | null
  verified: boolean
  isSystemVideo: boolean
  stamp: ReliabilityStamp
  statusMessage: string
  systemVideoLabel?: string | null
  checks: MediaVerificationChecks
}

export interface VerifiedSpecLink {
  url: string | null
  verified: boolean
  stamp: ReliabilityStamp
  sourceLabel: string
}

export interface RequiredProductItem {
  sku: string
  name: string
  role: "REQUIRED"
  whyRequired: string
  applicationStage: string
  requiredConditions: string
  authoritativeSource: string
  dictionaryVerified: boolean
  stamp: ReliabilityStamp
}

export interface ComplementaryProductItem {
  sku: string
  name: string
  role: "COMPLEMENTARY"
  reasonOneLiner: string
  whenToOffer: string
  recommendationType: "המלצה טכנית" | "אפשרות מסחרית"
  dictionaryVerified: boolean
  stamp: ReliabilityStamp
}

export type CoachingCategory =
  | "customer_needs"
  | "technical_guidance"
  | "sales_coaching"
  | "objection_handling"

export interface CoachingQuestion {
  id: string
  sku: string
  category: CoachingCategory
  categoryLabel: string
  question: string
}

export interface DictionaryProductRecord {
  sku: string
  officialName: string
  manufacturer: string | null
  category: string | null
  packagingWeight: string | null
  shortDescription?: string | null
  imageUrl?: string | null
  videoUrl?: string | null
  videoTitle?: string | null
  isSystemVideo?: boolean
  officialSpecUrl?: string | null
  specs?: Partial<Record<TechnicalSpecField["key"], { value: string; stamp?: ReliabilityStamp; source?: string; isRelevant?: boolean }>>
  requiredSkus?: Array<{
    sku: string
    whyRequired: string
    applicationStage: string
    requiredConditions: string
    authoritativeSource: string
  }>
  complementarySkus?: Array<{
    sku: string
    reasonOneLiner: string
    whenToOffer: string
    recommendationType: "המלצה טכנית" | "אפשרות מסחרית"
  }>
  dictionaryOrigin: "google_sheets_live" | "anchor_dictionary"
  sheetRowNumber?: number
  rawColumns?: Record<string, string>
}

export interface IdentityLockReport {
  selectedSku: string
  matchedRecordSku: string | null
  matchedOfficialName: string | null
  isLockedAndValid: boolean
  mismatchDetected: boolean
  mismatchReason: string | null
  contaminationBlocked: string[]
  verifiedAt: string
}

export interface KnowledgeScoreBreakdown {
  scorePercent: number
  verifiedCount: number
  relevantTotal: number
  notApplicableCount: number
  missingFields: Array<{ label: string; reason: string }>
}

export interface ProductAdvisorCardData {
  role: "BASE"
  sku: string
  officialName: string
  manufacturer: string | null
  manufacturerStamp: ReliabilityStamp
  category: string | null
  categoryStamp: ReliabilityStamp
  packagingWeight: string | null
  packagingStamp: ReliabilityStamp
  dictionaryOrigin: "google_sheets_live" | "anchor_dictionary"
  knowledgeStatus: KnowledgeStatus
  knowledgeScore: KnowledgeScoreBreakdown
  identityLock: IdentityLockReport
  shortExplanation: string
  shortExplanationStamp: ReliabilityStamp
  technicalSpecs: TechnicalSpecField[]
  media: {
    image: VerifiedImageMedia
    video: VerifiedVideoMedia
    officialSpec: VerifiedSpecLink
  }
  requiredProducts: RequiredProductItem[]
  complementaryProducts: ComplementaryProductItem[]
  coachingQuestions: CoachingQuestion[]
  auditNotes: string[]
}

export interface ProductEnrichmentAuditEntry {
  id: string
  sku: string
  officialName: string
  action: "lookup" | "enrichment_saved" | "mismatch_blocked" | "sheets_synced"
  knowledgeScore: number
  knowledgeStatus: KnowledgeStatus
  dictionaryOrigin: "google_sheets_live" | "anchor_dictionary"
  missingFieldLabels: string[]
  timestamp: string
  userId?: string
}

export interface AcceptanceTestResult {
  testNumber: number
  title: string
  passed: boolean
  details: string
}
