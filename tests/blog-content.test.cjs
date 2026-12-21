const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const source = fs.readFileSync('content/blogPosts.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const content = new Module('blog-content');
content._compile(compiled, 'blog-content.js');
const { BLOG_POSTS, getPublishedBlogPosts } = content.exports;

test('corrected state rates and Utah threshold are retained', () => {
  const table = BLOG_POSTS[0].sections.find(s => s.id === 'all-50-states-table').table.rows;
  const row = name => table.find(r => r[0] === name);
  assert.equal(row('Louisiana')[2], '5.00%');
  assert.equal(row('New Mexico')[2], '4.875%');
  assert.equal(row('Utah')[3], '$100,000');
});

test('draft and scheduled posts respect publication time', () => {
  const now = Date.parse('2026-12-14T00:00:00Z');
  BLOG_POSTS.push({ slug: 'test-draft', publicationStatus: 'draft' }, { slug: 'test-scheduled', publicationStatus: 'scheduled', publishAt: '2026-12-15T00:00:00Z' });
  try {
    assert.equal(getPublishedBlogPosts(now).some(p => p.slug === 'test-draft' || p.slug === 'test-scheduled'), false);
    assert.equal(getPublishedBlogPosts(now + 86400000).some(p => p.slug === 'test-scheduled'), true);
  } finally { BLOG_POSTS.splice(-2); }
});
