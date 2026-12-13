import { describe, expect, it } from 'vitest';
import { applyTenTapDocumentTheme } from '../../tentap/editor-web/applyTenTapDocumentTheme';

const PAGE = '<!DOCTYPE html>\n<html lang="en">\n<head></head>\n</html>';

describe('applyTenTapDocumentTheme', () => {
  it('stamps light on the html tag', () => {
    expect(applyTenTapDocumentTheme(PAGE, 'light')).toContain(
      '<html lang="en" data-theme="light">',
    );
  });

  it('stamps dark on the html tag', () => {
    expect(applyTenTapDocumentTheme(PAGE, 'dark')).toContain(
      '<html lang="en" data-theme="dark">',
    );
  });

  it('leaves an already stamped page unchanged', () => {
    const stamped = applyTenTapDocumentTheme(PAGE, 'dark');
    expect(applyTenTapDocumentTheme(stamped, 'dark')).toBe(stamped);
  });

  it('refuses a page whose html tag is not the bundled one', () => {
    expect(() => applyTenTapDocumentTheme('<html></html>', 'dark')).toThrow(
      /<html lang="en">/,
    );
  });
});
