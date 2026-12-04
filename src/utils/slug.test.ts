import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProfileStoragePreview, toSafeSlug } from './slug';

test('toSafeSlug transliterates Ukrainian Cyrillic cleanly into Windows-safe slugs', () => {
  assert.equal(toSafeSlug('Соло проходження'), 'solo-prokhodzhennya');
  assert.equal(toSafeSlug('Co-op з другом'), 'co-op-z-druhom');
  assert.equal(toSafeSlug('Co-op #2 (новий білд)'), 'co-op-2-novyy-bild');
});

test('toSafeSlug normalizes Latin titles and strips unsafe characters', () => {
  assert.equal(toSafeSlug('Dark Souls III'), 'dark-souls-iii');
  assert.equal(toSafeSlug("Baldur's Gate 3: Deluxe!"), 'baldur-s-gate-3-deluxe');
  assert.equal(toSafeSlug('   ', 'game'), 'game');
});

test('buildProfileStoragePreview formats Windows profile subfolder path live', () => {
  assert.equal(
    buildProfileStoragePreview('D:\\Games\\ProjectSiena\\', 'Dark Souls III'),
    'D:\\Games\\ProjectSiena\\dark-souls-iii\\profiles\\'
  );
  assert.equal(
    buildProfileStoragePreview('E:\\Saves', 'Відьмак 3'),
    'E:\\Saves\\vidmak-3\\profiles\\'
  );
  assert.equal(
    buildProfileStoragePreview('D:\\Games\\ProjectSiena', 'Skyrim Special Edition', 'folder'),
    'D:\\Games\\ProjectSiena\\skyrim-special-edition\\profiles\\<profile>\\*'
  );
});
