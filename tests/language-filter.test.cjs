const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const context = {};
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, '../content/language-detector.js'), 'utf8'),
  context,
  { filename: 'language-detector.js' }
);
const detector = context.YTVideoLanguage;

test('detects English from a title and description', () => {
  const result = detector.detect({
    title: 'How to make crispy potato pancakes',
    description: 'Today we show you an easy recipe and explain every step.'
  });
  assert.equal(result.language, 'en');
  assert.ok(result.confidence >= 0.7);
});

test('detects Ukrainian from title and description', () => {
  const result = detector.detect({
    title: 'Як приготувати деруни: простий рецепт',
    description: 'Показуємо, як зробити страву вдома.'
  });
  assert.equal(result.language, 'uk');
});

test('keeps a balanced multilingual title unknown', () => {
  const result = detector.detect({ title: 'How to use this tool — як це працює' });
  assert.equal(result.language, 'unknown');
});

test('can classify a clear title when there is no description', () => {
  const result = detector.detect({ title: 'How to replace a car battery' });
  assert.equal(result.language, 'en');
});

test('does not infer language from a proper noun title', () => {
  assert.equal(detector.detect({ title: 'Radiohead - Paranoid Android' }).language, 'unknown');
});

test('uses available caption language metadata without fetching captions', () => {
  assert.equal(detector.detect({ title: 'A short title', captionLanguages: ['uk-UA'] }).language, 'uk');
  assert.equal(detector.detect({ title: 'A short title', captionLanguages: ['fr'] }).language, 'other');
});

test('identifies a clearly non-English language as other', () => {
  const result = detector.detect({ title: 'Hola, como aprender con una guia para todos' });
  assert.equal(result.language, 'other');
});

test('uses video ID cache and re-evaluates only when stronger evidence arrives', () => {
  const first = detector.detectForVideo('cache-video-1', { title: 'Acme 2025' });
  const richer = detector.detectForVideo('cache-video-1', {
    title: 'Acme 2025',
    description: 'This is a full English description with more details for viewers.'
  });
  assert.equal(first.language, 'unknown');
  assert.equal(richer.language, 'en');
});

test('language changes apply immediately and combine with the duration filter', () => {
  const base = { enabled: true, minSeconds: 3600, videoLanguage: 'en', showUnknownLanguage: false };
  assert.equal(detector.shouldHide(5000, 'en', base), false);
  assert.equal(detector.shouldHide(3000, 'en', base), true);
  assert.equal(detector.shouldHide(5000, 'uk', base), true);
  assert.equal(detector.shouldHide(5000, 'unknown', base), true);
  assert.equal(detector.shouldHide(5000, 'unknown', { ...base, showUnknownLanguage: true }), false);
  assert.equal(detector.shouldHide(5000, 'uk', { ...base, videoLanguage: 'uk' }), false);
  assert.equal(detector.shouldHide(5000, 'en', { ...base, videoLanguage: 'any' }), false);
});

test('dynamic cards are passed through the detector on insertion', () => {
  const contentScript = fs.readFileSync(path.join(__dirname, '../content/content.js'), 'utf8');
  assert.match(contentScript, /record\.addedNodes\.forEach\(node => \{[\s\S]*?processRoot\(node\)/);
  assert.match(contentScript, /root\.querySelectorAll\(CARD_SELECTOR\)\.forEach\(updateCard\)/);
});

test('language setting changes are handled by the open YouTube content script', () => {
  const contentScript = fs.readFileSync(path.join(__dirname, '../content/content.js'), 'utf8');
  assert.match(contentScript, /changes\.videoLanguage/);
  assert.match(contentScript, /settingsRevision\s*\+=\s*1/);
  assert.match(contentScript, /tracked\.forEach\(card\s*=>\s*\{/);
});
