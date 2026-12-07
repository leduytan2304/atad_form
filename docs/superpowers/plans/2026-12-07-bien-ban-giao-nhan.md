# Biên Bản Giao Nhận Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Biên bản giao nhận" feature to the Tờ Trình (feature-2) flow: a button beside "Xem trước tờ trình" that generates, previews, and downloads a Word `.docx` biên bản from the user's tick-selected items, mirroring the template `BienBanGiaoNhan.docx`.

**Architecture:** The feature-2 flow (`StockLookup` → `ToTrinhEditor` → `ToTrinhPreview`) already holds the exact source data in `ToTrinhDraft` (selected products, units, quantities). We add a backend endpoint that copies the `BienBanGiaoNhan.docx` template, fills the date from the draft's schedule and the item table rows (STT 1..N, product name, unit, quantity, blank SIGN), and returns the `.docx`. The frontend adds a "Biên bản giao nhận" button in the editor that opens a preview modal (reusing `docx-preview` exactly like the existing `/` ToTrinh preview), with a download action hitting the same endpoint. Preview and download read the same backend-built document, guaranteeing consistency.

**Tech Stack:** FastAPI + python-docx (backend export), Next.js/React + `docx-preview` (frontend preview), existing `ToTrinhDraft` types.

**Spec:** `C:\Users\leduy\Desktop\ATAD\BienBangToTrinh-feature.md`

## Global Constraints

- Template layout/title/table structure must be preserved verbatim — do not redesign the biên bản.
- Date (day/month/year) in the biên bản is taken from the Tờ Trình's schedule date (`DD/MM/YYYY`), never a fixed date.
- Item rows come ONLY from tick-selected items. CONTENT = the product's exact displayed name. STT auto-numbers 1..N. ĐVT = chosen unit name. Số lượng = entered quantity. KÝ NHẬN/SIGN column left blank.
- Table expands to exactly the number of selected items (no cap).
- Preview and downloaded `.docx` must be identical in content (same source → same document built once by the backend).
- Do not change, remove, or affect the existing Tờ Trình preview/download or any working feature-2 behavior.
- Template used is `BienBanGiaoNhan.docx` (the user-provided `.docx` copy of `BienBanGiaoNhan.doc`), committed to the repo.

## Review Focus

- **Empty item list:** If no items are selected, the backend must return a clear 400 error and the frontend must not open a broken preview.
- **Missing/empty draft schedule date:** If the draft has no date, the biên bản date must fall back to "……" placeholders rather than crash or emit a wrong date.
- **Multi-row table integrity:** With N items, the table must have exactly N data rows, STT = 1..N in order, and every cell (STT/content/unit/quantity) correct; SIGN blank.
- **Unicode Vietnamese content:** Product names and unit names with diacritics must survive into the `.docx` (test asserts `Sản phẩm` / `Cái` present in extracted document.xml).
- **Preview/download consistency:** Both must use the document built by the same backend call — no separate client-side re-derivation that could diverge.

---

### Task 1: Backend biên bản export service

**Files:**
- Create: `backend/app/services/bien_ban_export.py`
- Modify: `backend/app/routers/stock.py` (register router import in `main.py`)
- Test: `backend/tests/test_bien_ban.py`

**Interfaces:**
- Produces: `build_bien_ban(items: list[dict], date: str | None) -> Path` — `items` is a list of dicts with keys `product` (str), `unit` (str), `quantity` (str|int). Returns path to the generated `.docx`.
- Consumes: nothing external; reads `BIEN_BAN_TEMPLATE_PATH` (resolved to repo template).

- [ ] **Step 1: Commit the template into the repo**

Copy `C:\Users\leduy\Desktop\ATAD\Biên Bản Giao Nhận - Copy.docx` to `backend/app/templates/BienBanGiaoNhan.docx`, then `git add` it. This is the official layout source.

- [ ] **Step 2: Write the failing test**

```python
# backend/tests/test_bien_ban.py
import zipfile, io, re
from app.services.bien_ban_export import build_bien_ban

def test_bien_ban_fills_date_and_items(tmp_path, monkeypatch):
    monkeypatch.setattr("app.services.bien_ban_export.EXPORT_DIR", tmp_path)
    path = build_bien_ban(
        [
            {"product": "Sản phẩm A", "unit": "Cái", "quantity": "10"},
            {"product": "Sản phẩm B", "unit": "Bộ", "quantity": "5"},
        ],
        "27/11/2026",
    )
    xml = zipfile.ZipFile(io.BytesIO(path.read_bytes())).read("word/document.xml").decode("utf-8")
    assert "27" in xml and "11" in xml and "2026" in xml
    assert "Sản phẩm A" in xml and "Sản phẩm B" in xml
    assert "Cái" in xml and "Bộ" in xml
    assert "Số lượng" in xml  # template intact
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd backend && .\venv\Scripts\python.exe -m pytest tests/test_bien_ban.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'app.services.bien_ban_export'`

- [ ] **Step 4: Implement `build_bien_ban` in `backend/app/services/bien_ban_export.py`**

Copy `BienBanGiaoNhan.docx` via `Document(str(BIEN_BAN_TEMPLATE_PATH))`. Fill:
- Paragraph index 1 (the `Hôm nay/ Today, ngày/ date` line): set run indices 4 = day, 8 = month, 13 = year (parsed from `DD/MM/YYYY`; fall back to `……` if no date).
- `doc.tables[0]`: keep row 0 (header). Use row 1 as the formatting template; deep-copy it once per item and insert after the previous row. For each item, set cells[0]=STT (1-based), [1]=product, [2]=unit, [3]=quantity, leave [4] (SIGN) empty. Preserve the existing text style by editing `cell.paragraphs[0].runs[0].text` and removing extra runs (prototype in Task plan verified this preserves formatting).
- Save to `EXPORT_DIR / f"bien-ban-giao-nhan-{int(time.time())}.docx"` and return the path.

Helper `_parse_date(value: str) -> tuple[str,str,str]` returns `(day, month, year)` for `DD/MM/YYYY` (or `DD-MM-YYYY`), else `("……","……","……")`.

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && .\venv\Scripts\python.exe -m pytest tests/test_bien_ban.py -v`
Expected: PASS

- [ ] **Step 6: Add a second test for empty items (400 boundary handled at router)**

In `tests/test_bien_ban.py`, add:

```python
def test_bien_ban_empty_items_rejected():
    with pytest.raises(ValueError):
        build_bien_ban([], "27/11/2026")
```

Make `build_bien_ban` raise `ValueError("Chưa có sản phẩm nào")` when `items` is empty. Run and confirm PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/app/templates/BienBanGiaoNhan.docx backend/app/services/bien_ban_export.py backend/tests/test_bien_ban.py
git commit -m "feat: add biên bản giao nhận docx export service"
```

---

### Task 2: Backend biên bản endpoint

**Files:**
- Modify: `backend/app/routers/stock.py`
- Modify: `backend/app/main.py`
- Test: `backend/tests/test_bien_ban.py`

**Interfaces:**
- Consumes: `build_bien_ban(items, date)` from Task 1; `_parse_date` helper.
- Produces: `POST /api/bien-ban` accepting JSON `{date: str, items: [{product, unit, quantity}]}`, returning a `.docx` `FileResponse`. Raises HTTP 400 on empty items or invalid date.

- [ ] **Step 1: Write the failing test**

```python
def test_bien_ban_endpoint(client):
    created = client.post("/api/bien-ban", json={
        "date": "27/11/2026",
        "items": [{"product": "Sản phẩm A", "unit": "Cái", "quantity": "10"}],
    })
    assert created.status_code == 200
    assert created.content[:2] == b"PK"
    xml = zipfile.ZipFile(io.BytesIO(created.content)).read("word/document.xml").decode("utf-8")
    assert "Sản phẩm A" in xml

def test_bien_ban_empty_items_400(client):
    resp = client.post("/api/bien-ban", json={"date": "27/11/2026", "items": []})
    assert resp.status_code == 400
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && .\venv\Scripts\python.exe -m pytest tests/test_bien_ban.py::test_bien_ban_endpoint tests/test_bien_ban.py::test_bien_ban_empty_items_400 -v`
Expected: FAIL (404 on `/api/bien-ban`)

- [ ] **Step 3: Add the router**

In `backend/app/routers/stock.py` (or a new `bien_ban.py` router — follow existing pattern), add a `POST /api/bien-ban` route that parses the JSON body, calls `build_bien_ban`, and returns a `FileResponse` with `media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document"` and `Content-Disposition: attachment; filename="bien-ban-giao-nhan.docx"`. Validate: empty items → 400; date not parseable → 400.

- [ ] **Step 4: Register the router in `main.py`**

`app.include_router(bien_ban.router)` next to the other routers.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && .\venv\Scripts\python.exe -m pytest tests/test_bien_ban.py -v`
Expected: PASS

- [ ] **Step 6: Run the full backend suite**

Run: `cd backend && .\venv\Scripts\python.exe -m pytest -q`
Expected: all existing tests still PASS (no regressions).

- [ ] **Step 7: Commit**

```bash
git add backend/app/routers/bien_ban.py backend/app/main.py backend/tests/test_bien_ban.py
git commit -m "feat: add biên bản giao nhận export endpoint"
```

---

### Task 3: Frontend API client + biên bản preview modal

**Files:**
- Modify: `frontend/lib/api.ts`
- Create: `frontend/components/BienBanPreviewModal.tsx`
- Modify: `frontend/app/globals.css`
- Test: `frontend` build (`npm run build`)

**Interfaces:**
- Consumes: `ToTrinhDraft`, `ToTrinhItem`, `unitName` from `frontend/lib/toTrinh.ts`; `api` client.
- Produces: `api.bienBan.build(items, date)` → `{ blob, filename }`; component `BienBanPreviewModal({ open, date, items, title, onClose })` where `items` are `{ product, unit, quantity }`.

- [ ] **Step 1: Add the API client methods**

In `frontend/lib/api.ts`, add under `api`:

```ts
bienBan: {
  buildUrl: () => `${API_URL}/api/bien-ban`,
  build: async (date: string, items: { product: string; unit: string; quantity: string }[]) => {
    const response = await fetch(`${API_URL}/api/bien-ban`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, items }),
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Không tạo được biên bản giao nhận");
    const filename = /filename="?([^";]+)"?/.exec(response.headers.get("Content-Disposition") || "")?.[1] || "bien-ban-giao-nhan.docx";
    return { blob: await response.blob(), filename };
  },
},
```

- [ ] **Step 2: Create `frontend/components/BienBanPreviewModal.tsx`**

Reuse the exact `PreviewModal.tsx` pattern (docx-preview `renderAsync`, `paginateDocx`, loading spinner, error + retry, toolbar, footer with "Tải file DOCX"). It renders the docx blob fetched from `api.bienBan.build(date, items)`. Props carry `date`, `items`, `open`, `onClose`. Download action: create a temporary `<a download>` from the returned blob/filename (use `downloadBlob` from `lib/toTrinh.ts` if available).

- [ ] **Step 3: Add minimal CSS if needed**

Reuse existing `modal`, `modal-wide`, `modal-foot`, `preview-toolbar`, `docx-scroll` classes (already in globals.css). Only add new class(es) if the modal needs a distinct title bar.

- [ ] **Step 4: Verify frontend builds**

Run: `cd frontend && npm run build`
Expected: build succeeds with no type errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/lib/api.ts frontend/components/BienBanPreviewModal.tsx frontend/app/globals.css
git commit -m "feat: add biên bản giao nhận api client and preview modal"
```

---

### Task 4: Wire the button into the Tờ Trình flow

**Files:**
- Modify: `frontend/components/ToTrinhEditor.tsx`
- Modify: `frontend/app/feature-2/page.tsx` (or `StockLookup.tsx` if the modal lives there)
- Modify: `frontend/components/StockLookup.tsx`

**Interfaces:**
- Consumes: `BienBanPreviewModal`, `ToTrinhDraft`, `unitName`, `scheduleParts`/`toDateInputValue`.
- Produces: A "Biên bản giao nhận" button beside "Xem trước tờ trình" that validates the draft and opens the preview modal with the selected items and date.

- [ ] **Step 1: Add a handler in the flow**

In `StockLookup.tsx` (which owns mode state) add a `openBienBan` handler: build `items` from `draft.items` mapped to `{ product: item.product, unit: unitName(units, item.unitId), quantity: item.quantity }`, and `date` from `scheduleParts(draft.time).date` → `fromDateInputValue`. Show an issue if any item lacks a unit or valid quantity (reuse `validateDraft`), or if there are no items.

- [ ] **Step 2: Add the button and modal**

Add a "Biên bản giao nhận" button in `ToTrinhEditor` next to "Xem trước tờ trình" (pass a new `onBienBan` prop). Render `<BienBanPreviewModal>` in `StockLookup` when open.

- [ ] **Step 3: Verify frontend builds**

Run: `cd frontend && npm run build`
Expected: build succeeds.

- [ ] **Step 4: Manual smoke check (optional but recommended)**

Run backend (`uvicorn`) + frontend (`npm run dev`), select 3 items, open the biên bản preview, confirm 3 rows with STT 1-3 and the date, then download and open the `.docx`.

- [ ] **Step 5: Commit**

```bash
git add frontend/components/ToTrinhEditor.tsx frontend/components/StockLookup.tsx frontend/app/feature-2/page.tsx
git commit -m "feat: add biên bản giao nhận button to tờ trình flow"
```

---

## Self-Review Notes

- **Spec coverage:** Section 1 (button beside Xem trước) → Task 4. Section 2 (use template, preserve layout) → Task 1 (copies template, edits in place). Section 3 (auto-fill item table, STT 1..N, blank SIGN) → Tasks 1-2. Section 4 (biên bản preview, independent of Tờ Trình preview) → Task 3. Section 5 (download .docx) → Tasks 2-3. Section 6 (preview/download consistency) → both derive from the same backend-built document. Section 7 (workflow) → Tasks 3-4.
- **Date source:** The Tờ Trình schedule `time` (e.g. `08:00, 27/11/2026`) yields the `27/11/2026` date via `scheduleParts`+`fromDateInputValue`, satisfying "date auto-updates from Tờ Trình".
- **KÝ NHẬN blank:** Task 1 leaves cells[4] untouched.
- **Unicode:** python-docx writes UTF-8 XML; Task 1 test asserts diacritic names survive.
