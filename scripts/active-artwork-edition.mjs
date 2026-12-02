import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

// The share catalogue switches with the published HTML. A staged future
// catalogue can exist on disk while the November 20 edition still serves visitors.
export function activeArtworkEdition(site=fileURLToPath(new URL('../public/',import.meta.url))) {
  const shares=JSON.parse(readFileSync(join(site,'data/edition-shares.json'),'utf8'));
  const selected=/^gallery\/edition-(\d{8})\/signed\/home-downtown-future\.webp$/.exec(shares.index.source);
  assert(selected,'Home must identify the published, signed Downtown edition');
  const date=selected[1];
  assert.equal(shares.index.url,'gallery/edition-'+date+'/share/index.jpg');
  return date;
}

// Active plate assets can advance independently of the social-share/Atlas cover.
export function galleryPlateEdition(html) {
  const grid = /<div\b(?=[^>]*\bid="galleryGrid")(?=[^>]*\bdata-edition="(\d{8})")[^>]*>/.exec(html);
  assert(grid, 'Gallery must identify its dated plate catalogue');
  return grid[1];
}

export function galleryPlateCatalogue(html, edition=galleryPlateEdition(html)) {
  const catalogue = /<main\b[^>]*\bdata-plate-catalogue="(data\/city-plates-(\d{8})(?:-[a-z0-9-]+)?\.json)"/.exec(html);
  return catalogue?.[2] === edition ? catalogue[1] : 'data/city-plates-'+edition+'.json';
}
