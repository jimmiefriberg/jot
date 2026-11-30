import { openExternalLink } from '../tauri/backend';

/**
 * Click handler for previews (PDF, Word): a web link opens in the browser instead of replacing the app.
 * `#` links stay with the preview, which handles them itself.
 */
export function openClickedWebLink(event: MouseEvent): void {
  if (!(event.target instanceof Element)) return;
  const href = event.target.closest('a[href]')?.getAttribute('href');
  if (!href || href.startsWith('#')) return;
  event.preventDefault();
  void openExternalLink(href);
}
