/**
 * Google Apps Script — SabanOS / Noa AI Q&A 2-Way Sync Endpoint
 * Spreadsheet ID: 1FsLseQrKbIj_AvlE6-dW4J12Gr88P3uaoFVBjEcUjsw
 * Target Sheet Tab: לוג_שאלות_ותשובות (gid=164406151)
 * Firestore Project: gen-lang-client-0128713331
 * Firestore Collection: response_cache
 *
 * Actions:
 *   GET  ?action=ping
 *   GET  ?action=lookup_qa&cacheKey=...&question=...
 *   GET  ?action=list_qa_log&limit=50
 *   GET  ?action=verify_2way
 *   POST { action: "save_sequential" | "log_qa", cacheKey, question, normalizedQuestion, answer, source, sku, firebaseIdToken?, ... }
 */

const SPREADSHEET_ID = "1FsLseQrKbIj_AvlE6-dW4J12Gr88P3uaoFVBjEcUjsw";
const DEFAULT_QA_SHEET_NAME = "לוג_שאלות_ותשובות";
const QA_GID = 164406151;
const DEDUP_WINDOW_MS = 5 * 60 * 1000;

const FIRESTORE_PROJECT_ID = "gen-lang-client-0128713331";
const FIRESTORE_COLLECTION = "response_cache";

const QA_HEADERS = [
  "חותם_זמן",
  "מזהה_בדיקה",
  "מפתח_מטמון",
  "שאלה_מקורית",
  "שאלה_מנורמלת",
  "תשובה",
  "מקור",
  "מקט",
  "סטטוס"
];

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function openTargetSpreadsheet() {
  if (SPREADSHEET_ID) {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function ensureQaHeaders(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(QA_HEADERS);
    return;
  }
}

function getOrCreateQaSheet(ss, requestedName, requestedGid) {
  if (requestedName) {
    let sheet = ss.getSheetByName(requestedName);
    if (!sheet) {
      sheet = ss.insertSheet(requestedName);
    }
    ensureQaHeaders(sheet);
    return sheet;
  }

  if (requestedGid) {
    const sheets = ss.getSheets();
    const byGid = sheets.find((s) => s.getSheetId() === Number(requestedGid));
    if (byGid) {
      ensureQaHeaders(byGid);
      return byGid;
    }
  }

  let defaultSheet = ss.getSheetByName(DEFAULT_QA_SHEET_NAME);
  if (!defaultSheet) {
    defaultSheet = ss.insertSheet(DEFAULT_QA_SHEET_NAME);
  }
  ensureQaHeaders(defaultSheet);
  return defaultSheet;
}

function normalizeQuestionText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, "")
    .replace(/["״׳'`~!?.,:;()\[\]{}<>/\\|+*_@#$%^&=-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^(?:היי|שלום|אהלן|נועה|ראמי|תגידי|תגיד|בבקשה|אפשר לשאול)\s+/g, "")
    .trim();
}

function buildCacheKey(question) {
  const norm = normalizeQuestionText(question);
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    norm,
    Utilities.Charset.UTF_8
  );
  const hex = digest
    .map((b) => ((b < 0 ? b + 256 : b).toString(16).padStart(2, "0")))
    .join("");
  return "qa_" + hex.slice(0, 16);
}

function formatNowIsrael() {
  return Utilities.formatDate(new Date(), "Asia/Jerusalem", "yyyy-MM-dd HH:mm:ss");
}

function parseRowDualSchema(r, rowNum) {
  const col2 = String(r[2] || "").trim();
  const col3 = String(r[3] || "").trim();
  const isNewSchema = /^qa_/i.test(col2) && col3.length > 0;

  if (isNewSchema) {
    return {
      rowNumber: rowNum,
      timestamp: String(r[0] || "").trim(),
      testId: String(r[1] || "").trim(),
      cacheKey: col2,
      question: col3,
      normalizedQuestion: String(r[4] || "").trim(),
      answer: String(r[5] || "").trim(),
      source: String(r[6] || "").trim(),
      sku: String(r[7] || "").trim(),
      status: String(r[8] || "").trim(),
      schema: "apps_script_v2"
    };
  }

  return {
    rowNumber: rowNum,
    timestamp: String(r[0] || "").trim(),
    testId: String(r[1] || "").trim(),
    question: col2,
    normalizedQuestion: String(r[3] || "").trim(),
    answer: String(r[4] || "").trim(),
    source: String(r[5] || "").trim(),
    intent: String(r[6] || "").trim(),
    aiSaved: String(r[7] || "").trim(),
    sku: String(r[8] || "").trim(),
    cacheKey: String(r[9] || "").trim(),
    status: "SAVED",
    schema: "legacy_v1"
  };
}

function readQaRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const width = Math.max(sheet.getLastColumn(), 10);
  const values = sheet.getRange(2, 1, lastRow - 1, width).getValues();
  return values.map((r, idx) => parseRowDualSchema(r, idx + 2));
}

function buildFirestoreAuthHeaders(firebaseIdToken) {
  const headers = {};
  if (firebaseIdToken) {
    headers["Authorization"] = "Bearer " + String(firebaseIdToken).trim();
    return headers;
  }
  try {
    const oauthToken = ScriptApp.getOAuthToken();
    if (oauthToken) {
      headers["Authorization"] = "Bearer " + oauthToken;
    }
  } catch (e) {
    // OAuth scope may not include datastore/cloud-platform
  }
  return headers;
}

function firestoreDocUrl(cacheKey) {
  return (
    "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(FIRESTORE_PROJECT_ID) +
    "/databases/(default)/documents/" +
    encodeURIComponent(FIRESTORE_COLLECTION) +
    "/" +
    encodeURIComponent(cacheKey)
  );
}

function writeFirestoreQaDoc(record, firebaseIdToken) {
  const nowIso = new Date().toISOString();
  const payload = {
    fields: {
      cacheKey: { stringValue: record.cacheKey },
      testId: { stringValue: record.testId || "" },
      question: { stringValue: record.question },
      normalizedQuestion: { stringValue: record.normalizedQuestion },
      answer: { stringValue: record.answer },
      summary: { stringValue: record.summary || record.answer.slice(0, 280) },
      source: { stringValue: record.source || "APPS_SCRIPT" },
      intent: { stringValue: record.intent || "GENERAL" },
      sku: { stringValue: record.sku || "" },
      userName: { stringValue: record.userName || record.testId || "ראמי מסארוה" },
      aiSaved: { booleanValue: true },
      status: { stringValue: record.status || "SAVED" },
      createdAtIso: { stringValue: nowIso },
      updatedAtIso: { stringValue: nowIso }
    }
  };

  const headers = buildFirestoreAuthHeaders(firebaseIdToken);
  const res = UrlFetchApp.fetch(firestoreDocUrl(record.cacheKey), {
    method: "patch",
    contentType: "application/json",
    headers: headers,
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  const code = res.getResponseCode();
  const text = res.getContentText();
  return {
    ok: code >= 200 && code < 300,
    statusCode: code,
    collection: FIRESTORE_COLLECTION,
    body: text
  };
}

function readFirestoreQaDoc(cacheKey, firebaseIdToken) {
  const headers = buildFirestoreAuthHeaders(firebaseIdToken);
  const res = UrlFetchApp.fetch(firestoreDocUrl(cacheKey), {
    method: "get",
    headers: headers,
    muteHttpExceptions: true
  });

  const code = res.getResponseCode();
  if (code !== 200) {
    return { ok: false, statusCode: code, found: false, doc: null };
  }

  const parsed = JSON.parse(res.getContentText());
  const f = parsed.fields || {};
  return {
    ok: true,
    statusCode: code,
    found: true,
    doc: {
      cacheKey: f.cacheKey ? f.cacheKey.stringValue : cacheKey,
      question: f.question ? f.question.stringValue : "",
      normalizedQuestion: f.normalizedQuestion ? f.normalizedQuestion.stringValue : "",
      answer: f.answer ? f.answer.stringValue : "",
      source: f.source ? f.source.stringValue : "",
      sku: f.sku ? f.sku.stringValue : "",
      status: f.status ? f.status.stringValue : ""
    }
  };
}

function appendQaRowIfNotDuplicate(sheet, record) {
  const rows = readQaRows(sheet);
  const existing = rows.find(
    (r) =>
      (r.cacheKey && r.cacheKey === record.cacheKey) ||
      (r.normalizedQuestion && r.normalizedQuestion === record.normalizedQuestion)
  );

  if (existing && existing.timestamp) {
    const parsedTs = Date.parse(existing.timestamp.replace(" ", "T"));
    if (!isNaN(parsedTs) && Date.now() - parsedTs < DEDUP_WINDOW_MS) {
      return {
        ok: true,
        deduplicated: true,
        rowNumber: existing.rowNumber
      };
    }
  }

  sheet.appendRow([
    record.timestamp || formatNowIsrael(),
    record.testId || record.userName || "",
    record.cacheKey,
    record.question,
    record.normalizedQuestion,
    record.answer,
    record.source || "APPS_SCRIPT",
    record.sku || "",
    record.status || "SAVED"
  ]);

  return {
    ok: true,
    deduplicated: false,
    rowNumber: sheet.getLastRow()
  };
}

function handleSaveSequential(body) {
  const ss = openTargetSpreadsheet();
  const sheet = getOrCreateQaSheet(ss, body.sheetName, body.gid || QA_GID);
  const question = String(body.question || "").trim();
  const answer = String(body.answer || "").trim();

  if (!question || !answer) {
    return {
      success: false,
      stage: "VALIDATION_ERROR",
      error: "question and answer are required"
    };
  }

  const normalizedQuestion = String(
    body.normalizedQuestion || normalizeQuestionText(question)
  ).trim();
  const cacheKey = String(body.cacheKey || buildCacheKey(normalizedQuestion)).trim();

  const record = {
    timestamp: String(body.timestamp || formatNowIsrael()).trim(),
    testId: String(body.testId || body.userName || "").trim(),
    userName: String(body.userName || "").trim(),
    cacheKey: cacheKey,
    question: question,
    normalizedQuestion: normalizedQuestion,
    answer: answer,
    summary: String(body.summary || "").trim(),
    source: String(body.source || "APPS_SCRIPT").trim(),
    intent: String(body.intent || "GENERAL").trim(),
    sku: String(body.sku || "").trim(),
    status: String(body.status || "SAVED").trim()
  };

  // 1. Try Firestore response_cache first (requires firebaseIdToken or Script OAuth)
  const fsWrite = writeFirestoreQaDoc(record, body.firebaseIdToken);

  // 2. Always persist to Google Sheet even if Firestore returned 401/403
  const sheetWrite = appendQaRowIfNotDuplicate(sheet, record);

  return {
    success: Boolean(sheetWrite.ok),
    stage: fsWrite.ok && sheetWrite.ok ? "FULL_2WAY" : "SHEET_ONLY",
    cacheKey: cacheKey,
    firestore: fsWrite,
    sheet: sheetWrite
  };
}

function handleLookupQa(params) {
  const ss = openTargetSpreadsheet();
  const sheet = getOrCreateQaSheet(ss, params.sheetName, params.gid || QA_GID);
  const cacheKey = String(params.cacheKey || "").trim();
  const question = String(params.question || "").trim();
  const normQ = question ? normalizeQuestionText(question) : "";

  const rows = readQaRows(sheet);
  const sheetMatch = rows.find(
    (r) =>
      (cacheKey && r.cacheKey === cacheKey) ||
      (normQ && r.normalizedQuestion === normQ)
  ) || null;

  const lookupKey = cacheKey || (normQ ? buildCacheKey(normQ) : "");
  const fsLookup = lookupKey ? readFirestoreQaDoc(lookupKey, params.firebaseIdToken) : { found: false, doc: null };

  return {
    ok: true,
    cacheKey: lookupKey,
    foundInSheet: Boolean(sheetMatch),
    sheetMatch: sheetMatch,
    foundInFirestore: Boolean(fsLookup.found),
    firestoreMatch: fsLookup.doc,
    firestoreStatusCode: fsLookup.statusCode || null
  };
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = String(params.action || "ping").trim();

  try {
    const ss = openTargetSpreadsheet();
    const sheet = getOrCreateQaSheet(ss, params.sheetName, params.gid || QA_GID);

    if (action === "ping") {
      const rows = readQaRows(sheet);
      return jsonResponse({
        ok: true,
        spreadsheetId: ss.getId(),
        sheetName: sheet.getName(),
        sheetId: sheet.getSheetId(),
        firestoreCollection: FIRESTORE_COLLECTION,
        totalEntries: rows.length,
        serverTime: new Date().toISOString()
      });
    }

    if (action === "lookup_qa") {
      return jsonResponse(handleLookupQa(params));
    }

    if (action === "list_qa_log") {
      const limit = Math.min(Math.max(Number(params.limit || 50), 1), 250);
      const rows = readQaRows(sheet);
      return jsonResponse({
        ok: true,
        sheetName: sheet.getName(),
        sheetId: sheet.getSheetId(),
        total: rows.length,
        rows: rows.slice(-limit)
      });
    }

    if (action === "verify_2way") {
      const testId = "gas_" + Date.now();
      const saveRes = handleSaveSequential({
        testId: testId,
        cacheKey: "qa_" + testId,
        question: "בדיקת קשר דו כיווני [" + testId + "]",
        answer: "תשובת בדיקה [" + testId + "]",
        source: "GAS_2WAY_VERIFY",
        firebaseIdToken: params.firebaseIdToken
      });
      const lookupRes = handleLookupQa({
        cacheKey: "qa_" + testId,
        firebaseIdToken: params.firebaseIdToken
      });
      return jsonResponse({
        ok: saveRes.success,
        save: saveRes,
        lookup: lookupRes
      });
    }

    return jsonResponse({ ok: false, error: "Unsupported GET action: " + action });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || "{}";
    const body = JSON.parse(raw);
    const action = String(body.action || "save_sequential").trim();

    if (action === "save_sequential" || action === "log_qa") {
      return jsonResponse(handleSaveSequential(body));
    }

    if (action === "lookup_qa") {
      return jsonResponse(handleLookupQa(body));
    }

    if (action === "verify_2way") {
      return jsonResponse(handleSaveSequential(body));
    }

    return jsonResponse({ ok: false, error: "Unsupported POST action: " + action });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}
