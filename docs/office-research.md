# Research: opening .docx, .xlsx and .pptx

_November 2026_

**Status (0.1.8):** .xlsx and .docx previews are built, both read-only. Spreadsheets use calamine with the file's formatting. Word documents use docx-preview, with search, comments and tracked changes. Editing was dropped, and the .pptx preview was skipped.

**Short answer:** this is legally fine, and viewing is quite doable. Editing is only worth doing for .xlsx cell values. Editing .docx or .pptx means rebuilding Word and PowerPoint.

## Legal

- **The format is an open standard.** Office Open XML (.docx/.xlsx/.pptx) is ECMA-376 and ISO/IEC 29500. Microsoft's **Open Specification Promise** says it won't assert its patents against anyone who implements those specs. LibreOffice, Google Docs, Apple's Pages, Numbers and Keynote, and many open-source libraries all read and write these files on the same basis.
- **The libraries we'd use have permissive licenses** (Apache-2.0, MIT, ISC), so they're fine for an MIT app. Apache-2.0 asks that we keep its license and NOTICE text. Add a "Third-party licenses" file to the app bundle.
- **Things to avoid:**
  - Microsoft's logos or app icons. Writing "opens Word, Excel and PowerPoint files" is fine.
  - Bundling Microsoft fonts (Calibri, Cambria, Aptos). Their licenses don't allow it. Fall back to system fonts instead.
- **Safety:**
  - Never run macros (.docm/.xlsm). These libraries don't run them anyway.
  - Don't load remote images or links embedded in a file.
  - Cap the unzipped size to guard against zip bombs.

## Viewing: options per format

| Format | Pick | License | How it looks |
| --- | --- | --- | --- |
| .docx | **`docx-preview`** (JS, 0.4.1, updated Sep 2026) | Apache-2.0 | Renders pages as HTML: fonts, headings, tables, images, lists, headers and footers. This is the closest to the paged preview in Claude. `mammoth` (BSD-2) is cleaner but drops layout |
| .xlsx | **`calamine`** (Rust, 0.39, very active) feeding the **existing CsvTable**, with a tab per sheet | MIT | Values, dates and numbers, with our existing sort, filter and 100k-row scrolling. Cell colours, borders and merged cells are lost. Charts aren't shown |
| .pptx | **`pptx-preview`** (JS, 1.0.7) | ISC | Slides as HTML, one below the other: text, shapes, images, tables, charts. Fidelity is mediocre on complex decks. It pulls in `echarts` (large) for charts |

Why these picks:
- **calamine for .xlsx:** it reuses the table view Jot already has, and Rust code carries over to GPUI later.
- **docx-preview and pptx-preview:** JS is the only decent option for rendering, and there's no Rust equivalent for these two.

Rejected:
- SheetJS (`xlsx`): npm only has an old 0.18.5. Newer versions come from SheetJS's own CDN.
- ExcelJS: last updated 2024.
- LibreOffice converting to PDF: a ~300 MB dependency.
- macOS Quick Look: can't be embedded in the WebView.

## Editing

| Format | Feasible? | Note |
| --- | --- | --- |
| .xlsx | **Yes, for cell values** | `umya-spreadsheet` (Rust, MIT) reads, changes and writes a workbook. It keeps styles and most other content. Formulas aren't recalculated, but Excel recalculates them on open. Worth doing as a second step |
| .docx | No | Round-tripping layout, styles, tracked changes and fields without corrupting the file is a whole product |
| .pptx | No | Same reason |

## Plan

1. Add `docx`, `xlsx` and `pptx` file kinds. Load them as bytes, the way PDF already is.
2. .xlsx: a new Rust command uses calamine to return the sheets, shown read-only in the CsvTable, with a tab per sheet.
3. .docx: render with docx-preview into a page-style view that follows the theme.
4. .pptx: render with pptx-preview. Do this last, and drop it if the result looks poor.
5. Later, optionally: edit .xlsx cell values with umya-spreadsheet.

## Sources
- ECMA-376: https://ecma-international.org/publications-and-standards/standards/ecma-376/
- Microsoft Open Specification Promise: https://learn.microsoft.com/en-us/openspecs/dev_center/ms-devcentlp/1c24c7c8-28b0-4ce1-a47d-95fe1ff504bc
- docx-preview: https://github.com/VolodymyrBaydalka/docxjs
- calamine: https://crates.io/crates/calamine
- pptx-preview: https://www.npmjs.com/package/pptx-preview
- umya-spreadsheet: https://crates.io/crates/umya-spreadsheet
