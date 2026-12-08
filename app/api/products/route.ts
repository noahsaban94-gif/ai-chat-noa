import { NextRequest, NextResponse } from "next/server"
import {
  getSpreadsheet,
  listSpreadsheets,
  readPublicSheetTabValues,
  readSheetValues,
} from "@/lib/google-sheets"
import {
  ANCHOR_DICTIONARY_PRODUCTS,
  LOGISTICS_DICTIONARY_TAB_NAME,
  getCombinedDictionary,
  parseLogisticsSheetRows,
} from "@/lib/product-dictionary"
import { buildLockedProductAdvisorCard } from "@/lib/product-enrichment-engine"
import { runMandatoryAcceptanceTests } from "@/lib/product-acceptance-tests"
import type { DictionaryProductRecord } from "@/lib/types/product-advisor"

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const action = searchParams.get("action") || "lookup"
  const sku = searchParams.get("sku")

  try {
    if (action === "tests") {
      const results = runMandatoryAcceptanceTests()
      const allPassed = results.every((r) => r.passed)
      return NextResponse.json({ success: true, allPassed, results })
    }

    if (action === "list") {
      const dict = getCombinedDictionary()
      return NextResponse.json({
        success: true,
        sourceTab: LOGISTICS_DICTIONARY_TAB_NAME,
        products: Object.values(dict),
      })
    }

    if (!sku) {
      return NextResponse.json(
        { error: "נדרש מק\"ט מדויק לחיפוש מוצר" },
        { status: 400 }
      )
    }

    const card = buildLockedProductAdvisorCard({ selectedSku: sku })
    return NextResponse.json({ success: true, card })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "שגיאה בטעינת נתוני המוצר"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const { action, sku, liveRecords, spreadsheetId, spreadsheetUrlOrId } = body as {
      action?: string
      sku?: string
      liveRecords?: DictionaryProductRecord[]
      spreadsheetId?: string
      spreadsheetUrlOrId?: string
    }

    if (action === "tests") {
      const results = runMandatoryAcceptanceTests(liveRecords)
      const allPassed = results.every((r) => r.passed)
      return NextResponse.json({ success: true, allPassed, results })
    }

    if (action === "lookup") {
      if (!sku) {
        return NextResponse.json({ error: "נדרש מק\"ט מדויק" }, { status: 400 })
      }
      const card = buildLockedProductAdvisorCard({
        selectedSku: sku,
        liveRecords,
      })
      return NextResponse.json({ success: true, card })
    }

    if (action === "sync_sheets") {
      const authHeader = req.headers.get("Authorization")
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return NextResponse.json(
          { error: "נדרשת התחברות Google OAuth עם הרשאת Google Sheets לסנכרון טאב מילון_לוגיסט" },
          { status: 401 }
        )
      }

      const accessToken = authHeader.replace("Bearer ", "").trim()
      let targetSpreadsheetId = spreadsheetId?.trim() || ""
      let targetSpreadsheetTitle = ""

      // אם לא סופק מזהה גיליון, נחפש אוטומטית בגיליונות המשתמש את הטאב מילון_לוגיסט
      if (!targetSpreadsheetId) {
        const files = await listSpreadsheets(accessToken)
        for (const file of files.slice(0, 10)) {
          try {
            const meta = await getSpreadsheet(accessToken, file.id)
            const hasTab = meta.sheets.some(
              (s) => s.title.trim() === LOGISTICS_DICTIONARY_TAB_NAME
            )
            if (hasTab) {
              targetSpreadsheetId = file.id
              targetSpreadsheetTitle = meta.title
              break
            }
          } catch {
            // Skip unreadable spreadsheet
          }
        }
      } else {
        const meta = await getSpreadsheet(accessToken, targetSpreadsheetId)
        targetSpreadsheetTitle = meta.title
        const hasTab = meta.sheets.some(
          (s) => s.title.trim() === LOGISTICS_DICTIONARY_TAB_NAME
        )
        if (!hasTab) {
          return NextResponse.json(
            {
              error: `הטאב "${LOGISTICS_DICTIONARY_TAB_NAME}" לא נמצא בגיליון "${meta.title}".`,
            },
            { status: 404 }
          )
        }
      }

      if (!targetSpreadsheetId) {
        return NextResponse.json(
          {
            error: `לא נמצא גיליון המכיל את הטאב "${LOGISTICS_DICTIONARY_TAB_NAME}" בחשבון Google Drive המחובר.`,
            fallbackCount: Object.keys(ANCHOR_DICTIONARY_PRODUCTS).length,
          },
          { status: 404 }
        )
      }

      const range = `${LOGISTICS_DICTIONARY_TAB_NAME}!A1:Z2000`
      const sheetData = await readSheetValues(accessToken, targetSpreadsheetId, range)
      const parsedProducts = parseLogisticsSheetRows(sheetData.values)

      return NextResponse.json({
        success: true,
        spreadsheetId: targetSpreadsheetId,
        spreadsheetTitle: targetSpreadsheetTitle,
        tabName: LOGISTICS_DICTIONARY_TAB_NAME,
        count: parsedProducts.length,
        products: parsedProducts,
      })
    }

    if (action === "sync_public_sheet") {
      if (!spreadsheetUrlOrId || !spreadsheetUrlOrId.trim()) {
        return NextResponse.json(
          { error: "נא להזין קישור או מזהה של גיליון Google Sheets" },
          { status: 400 }
        )
      }

      const sheetData = await readPublicSheetTabValues(
        spreadsheetUrlOrId,
        LOGISTICS_DICTIONARY_TAB_NAME
      )
      const parsedProducts = parseLogisticsSheetRows(sheetData.values)

      if (parsedProducts.length === 0) {
        return NextResponse.json(
          {
            error: `הטאב "${LOGISTICS_DICTIONARY_TAB_NAME}" נמצא אך לא זוהו בו שורות עם עמודת מק"ט תקינה.`,
          },
          { status: 422 }
        )
      }

      return NextResponse.json({
        success: true,
        spreadsheetId: sheetData.spreadsheetId,
        spreadsheetTitle: "גיליון Google Sheets (קישור ישיר)",
        tabName: LOGISTICS_DICTIONARY_TAB_NAME,
        count: parsedProducts.length,
        products: parsedProducts,
      })
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "שגיאה בעיבוד בקשת המוצר"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
