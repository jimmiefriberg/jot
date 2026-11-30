// Word draws bullets with private-use characters from the Symbol and Wingdings fonts, which macOS can't show.
const BULLET_REPLACEMENTS: Record<string, string> = {
  '': '•',
  '': '▪',
  '': '➢',
  '': '✓',
  '': '❖',
  '': '■',
  '': '◦',
};
const BULLET_CHARACTERS = new RegExp(`[${Object.keys(BULLET_REPLACEMENTS).join('')}]`, 'g');
const SYMBOL_FONT = /font-family:\s*"?(Symbol|Wingdings)"?;/g;

function replaceBullet(character: string): string {
  return BULLET_REPLACEMENTS[character] ?? character;
}

/** Rewrites docx-preview's list CSS so Symbol and Wingdings bullets show as Unicode bullets in the text's own font. */
export function replaceSymbolFontBullets(css: string): string {
  return css.replace(BULLET_CHARACTERS, replaceBullet).replace(SYMBOL_FONT, '');
}
