export const FILE_KIND = {
  text: 'text',
  markdown: 'markdown',
  json: 'json',
  jsonLines: 'jsonLines',
  csv: 'csv',
  yaml: 'yaml',
  xml: 'xml',
  html: 'html',
  /** Shown read-only; never read or written as text. */
  pdf: 'pdf',
  /** Excel and other workbooks, shown read-only; never read or written as text. */
  spreadsheet: 'spreadsheet',
  /** Word documents, shown read-only; never read or written as text. */
  wordDocument: 'wordDocument',
} as const;

export type FileKind = (typeof FILE_KIND)[keyof typeof FILE_KIND];

/** Kinds that have a formatted (rendered) view in addition to the plain editor. */
export type FormattableKind = Exclude<FileKind, typeof FILE_KIND.text | PreviewOnlyKind>;

/** Binary files that are only previewed: they have no text to edit, search or save. */
const PREVIEW_ONLY_KINDS = [FILE_KIND.pdf, FILE_KIND.spreadsheet, FILE_KIND.wordDocument] as const;
type PreviewOnlyKind = (typeof PREVIEW_ONLY_KINDS)[number];

export function isPreviewOnlyKind(kind: FileKind): kind is PreviewOnlyKind {
  return PREVIEW_ONLY_KINDS.some((previewOnlyKind) => previewOnlyKind === kind);
}

export const VIEW_MODE = {
  formatted: 'formatted',
  plain: 'plain',
  /** Markdown only: the plain editor with the formatted view beside it. */
  sideBySide: 'sideBySide',
} as const;

export type ViewMode = (typeof VIEW_MODE)[keyof typeof VIEW_MODE];

const KIND_BY_EXTENSION: Record<string, FileKind> = {
  md: FILE_KIND.markdown,
  markdown: FILE_KIND.markdown,
  mdown: FILE_KIND.markdown,
  json: FILE_KIND.json,
  jsonc: FILE_KIND.json,
  json5: FILE_KIND.json,
  'code-workspace': FILE_KIND.json,
  jsonl: FILE_KIND.jsonLines,
  ndjson: FILE_KIND.jsonLines,
  csv: FILE_KIND.csv,
  tsv: FILE_KIND.csv,
  yml: FILE_KIND.yaml,
  yaml: FILE_KIND.yaml,
  xml: FILE_KIND.xml,
  plist: FILE_KIND.xml,
  svg: FILE_KIND.xml,
  xsd: FILE_KIND.xml,
  xsl: FILE_KIND.xml,
  xslt: FILE_KIND.xml,
  html: FILE_KIND.html,
  htm: FILE_KIND.html,
  pdf: FILE_KIND.pdf,
  xlsx: FILE_KIND.spreadsheet,
  xlsm: FILE_KIND.spreadsheet,
  xlsb: FILE_KIND.spreadsheet,
  xls: FILE_KIND.spreadsheet,
  ods: FILE_KIND.spreadsheet,
  docx: FILE_KIND.wordDocument,
  docm: FILE_KIND.wordDocument,
  dotx: FILE_KIND.wordDocument,
};

export const FILE_KIND_LABEL: Record<FileKind, string> = {
  text: 'Plain Text',
  markdown: 'Markdown',
  json: 'JSON',
  jsonLines: 'JSON Lines',
  csv: 'CSV',
  yaml: 'YAML',
  xml: 'XML',
  html: 'HTML',
  pdf: 'PDF',
  spreadsheet: 'Spreadsheet',
  wordDocument: 'Word Document',
};

export const FILE_KINDS: FileKind[] = Object.values(FILE_KIND);

export function isFileKind(value: unknown): value is FileKind {
  return FILE_KINDS.some((kind) => kind === value);
}

/** Returns the file name (last path segment) of a path, or "Untitled" when there is none. */
export function getFileName(path: string | null): string {
  if (!path) return 'Untitled';
  const segments = path.split(/[\\/]/);
  return segments[segments.length - 1] || 'Untitled';
}

/** Returns the folder that contains the file, without a trailing separator. */
export function getDirectoryName(path: string): string {
  const lastSeparatorIndex = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return lastSeparatorIndex <= 0 ? path.slice(0, lastSeparatorIndex + 1) : path.slice(0, lastSeparatorIndex);
}

/** The lower-case extension without the dot ("md"), or "" when the name has none. */
export function getFileExtension(path: string | null): string {
  const fileName = getFileName(path).toLowerCase();
  const extensionStart = fileName.lastIndexOf('.');
  return extensionStart <= 0 ? '' : fileName.slice(extensionStart + 1);
}

/** Detects which kind of document a path is, based on its extension. Untitled and unknown files are plain text. */
export function detectFileKind(path: string | null): FileKind {
  return KIND_BY_EXTENSION[getFileExtension(path)] ?? FILE_KIND.text;
}

/** Whether the formatted view is a separate component (tree, table) rather than the editor's Markdown live preview. */
export function hasSeparateFormattedView(kind: FileKind): boolean {
  return hasFormattedView(kind) && kind !== FILE_KIND.markdown;
}

/** Whether a kind has a formatted (rendered) view in addition to the plain editor. */
export function hasFormattedView(kind: FileKind): kind is FormattableKind {
  return kind !== FILE_KIND.text && !isPreviewOnlyKind(kind);
}

/** Whether a kind can be shown in a view mode: plain text is only plain, and only Markdown has side by side. */
export function canShowViewMode(kind: FileKind, viewMode: ViewMode): boolean {
  if (viewMode === VIEW_MODE.plain) return true;
  if (viewMode === VIEW_MODE.sideBySide) return kind === FILE_KIND.markdown;
  return hasFormattedView(kind);
}
