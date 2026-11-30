# Research: moving Jot from Tauri + React to GPUI

_November 2026_

**Short answer: yes, it can be done.** Most of Jot maps onto GPUI plus GPUI Kit (the component library that used to be called gpui-component). Four features have no ready-made replacement: **Mermaid diagrams, KaTeX math, HTML preview and PDF preview**. Each one needs its own decision: build it, find a crate, or drop it.

## The state of GPUI

- **Still pre-1.0, with breaking changes.** The last crates.io release is `gpui` 0.2.2 from October 2025, and it lags behind the code inside Zed. Most projects use a git dependency pinned to a Zed commit, or a community build (`gpui-ce`, the "unofficial" automated builds).
- **A standalone repo is coming.** On 2026-11-23, Zed announced that GPUI will move to `zed-industries/gpui`, with a new crates.io release "in the coming weeks". If we start after that release, we avoid pinning a commit of the Zed monorepo.
- **Platforms:** macOS, Linux and Windows (there are also iOS and web backends). The Linux goal from `research.md` still holds.
- **GPUI has no text editor of its own.** Zed's editor lives in Zed and can't be reused on its own. **GPUI Kit** fills that gap. At v0.12 it has an Editor (Tree-sitter highlighting, multi-cursor, search, folding, "stable at 200K lines"), TextView (Markdown and simple HTML), DataTable (virtualized, resizable, sortable), Tree, Tabs, Dock/Resizable, Sidebar, themes and AccessKit accessibility.

## Feature by feature

| Jot feature | Today | In GPUI | Effort |
| --- | --- | --- | --- |
| Native menus, shortcuts, rebinding | Tauri menu + `menu.rs` | `cx.set_menus`, actions and keymaps (Zed's own keymap system) | Low |
| Native macOS tabs | `objc2` NSWindow tabbing | `WindowOptions.tabbing_identifier` is built in | Low |
| Open files from Finder, file dialogs | Tauri plugins | `on_open_urls`, `prompt_for_paths` / `prompt_for_new_path` | Low |
| Settings, session, recent files, migration | `src-tauri/src/*.rs` | Kept as is. Only the Tauri glue goes | Low |
| Split view, sidebar, Quick Open, status bar | React | Resizable/Dock, Tree, a list with a filter | Medium |
| 21 themes + theme editor | CSS variables | GPUI Kit themes (30+ built in). Port our palettes | Medium |
| Plain editor | CodeMirror 6 | GPUI Kit Editor | Medium. See risks |
| Markdown helpers (table paste, link paste, Tab between cells, bold, typewriter scrolling) | CodeMirror extensions | Rewrite against the GPUI Kit Editor API | Medium |
| CSV table, 100k rows, edit/sort/filter/resize | `@tanstack/react-virtual` | DataTable + the `csv` crate | Medium |
| JSON/YAML/XML trees, filter, edit in place | React TreeView | Tree + `serde_json`/`serde_yaml`/`quick-xml`. Inline editing built by hand | Medium–High |
| Markdown reading view | markdown-it | TextView (headings, lists, code, tables) | Medium |
| **Math (KaTeX)** | katex | No renderer found. Show the source as code, or look for a Rust TeX→SVG crate | **Gap** |
| **Mermaid** | mermaid | No mature Rust renderer. Show it as a code block, or run mermaid in an embedded JS engine (heavy) | **Gap** |
| **HTML preview** | WebView iframe | GPUI has no webview. Embed `wry` as a child view (unproven inside GPUI), or keep only "Open in Browser" | **Gap** |
| **PDF preview, search, zoom** | pdf.js | `pdfium-render` (bundles libpdfium, ~5 MB) or PDFKit through `objc2` (Mac only). Search and zoom UI built by hand | **Gap** |
| Self-update | `tauri-plugin-updater` | Sparkle through `objc2`, or our own check + download | Medium |
| Bundle, sign, notarize, file associations | `tauri build` | `cargo-packager` or `cargo-bundle` plus our own `Info.plist`. Update `scripts/release-macos.sh` | Medium |
| Unit tests | `bun test` (TS) | Port the parsing and logic tests to `cargo test` | Medium |

**Scale:** about 13,300 lines of TypeScript to rewrite in Rust. The 2,300 lines of Rust in `src-tauri` stay, minus the Tauri wiring.

## Risks

1. **Editor quality.** CodeMirror is mature and handles millions of lines. GPUI Kit's editor is young and claims 200K lines. IME, undo grouping, rectangular selection and very large files have to be tested before we commit to it.
2. **Framework churn.** Every GPUI or GPUI Kit upgrade can break things. Pin versions, and upgrade on purpose.
3. **The four gaps** above. If Mermaid, math, HTML or PDF must work on day one, the move gets much larger.
4. **Tooling.** We lose hot reload and the browser dev mode (`?sample=md`). GPUI changes need a Rust rebuild each time.

## Suggested path

1. **Wait for the standalone GPUI release** (expected December 2026), then pin it and GPUI Kit in a new crate on a branch. Leave the Tauri app alone.
2. **Spike** (about a weekend): one window with native menus and tabs, open a file, the plain editor, the Markdown reading view, ⌘E to switch between them. Test typing feel, IME and a 1M-line file.
3. **If the spike holds up:** port in this order: plain text → Markdown → CSV → JSON/YAML/XML → sidebar and Quick Open → settings and themes → packaging and updates. Decide on the four gaps before release.
4. **Release as 0.2.0** once the port matches the features of 0.1.x, or say plainly in the release notes which features were dropped.

## Sources
- GPUI: https://gpui.rs/
- `WindowOptions.tabbing_identifier`: https://docs.rs/gpui/latest/gpui/struct.WindowOptions.html
- Standalone repo announcement: https://alphasignal.ai/news/zed-breaks-gpui-out-of-its-editor-monorepo-into-a-standalone-rust-package
- GPUI Kit: https://github.com/longbridge/gpui-component, https://gpui-kit.com/component/editor, https://gpui-kit.com/component/text-view
- Community builds: https://crates.io/crates/gpui-ce, https://lib.rs/crates/gpui-util-gpui-unofficial
- File dialogs and menus (community book): https://vanuan.github.io/gpui-book/chapter_13.html
