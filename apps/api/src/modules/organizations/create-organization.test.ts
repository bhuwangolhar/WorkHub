import { describe, expect, it } from 'vitest';
import { toSlug } from './create-organization';

describe('toSlug', () => {
  it.each([
    ['Acme Corp', 'acme-corp'],
    ['  Café & Co.  ', 'cafe-co'],
    ['AB', 'org-ab'],
    ['कंपनी', 'org-workspace'],
  ])('turns %j into %j', (name, slug) => {
    expect(toSlug(name)).toBe(slug);
  });
});
