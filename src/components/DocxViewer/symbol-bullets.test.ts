import { expect, test } from 'bun:test';

import { replaceSymbolFontBullets } from './symbol-bullets';

test('Symbol and Wingdings bullets become Unicode bullets in the text font', () => {
  const css = 'p.docx-num-1-0:before {\n  content: "\\9";\n  font-family: Symbol;\n}\np.docx-num-2-0:before { content: ""; font-family: Wingdings; }';
  expect(replaceSymbolFontBullets(css)).toBe('p.docx-num-1-0:before {\n  content: "•\\9";\n  \n}\np.docx-num-2-0:before { content: "▪";  }');
});
