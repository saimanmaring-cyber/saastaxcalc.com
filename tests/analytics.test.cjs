/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const vm = require('node:vm');
const compiled = ts.transpileModule(fs.readFileSync('lib/shared/analytics.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = new Module(`${process.cwd()}/lib/analytics.test.cjs`, module);
mod.filename = `${process.cwd()}/lib/analytics.test.cjs`;
mod.paths = module.paths;
mod._compile(compiled, mod.filename);
const { publicAnalyticsPath } = mod.exports;

test('analytics only permits explicit public routes and app signup', () => {
  const allowed = ['/', '/exemptions/', '/signup/', '/try/', '/blog/some-article/'];
  assert.equal(publicAnalyticsPath('/exemptions', 'saastaxcalc.com', allowed), '/exemptions/');
  assert.equal(publicAnalyticsPath('/signup/', 'app.saastaxcalc.com', allowed), '/signup/');
  for (const path of ['/upload/', '/exemptions/upload/', '/audit/secret/', '/exemptions/audit/secret/', '/dashboard/', '/admin/', '/blog/secret/']) {
    assert.equal(publicAnalyticsPath(path, 'saastaxcalc.com', allowed), null);
  }
  for (const path of ['/', '/dashboard/', '/upload/', '/audit/secret/', '/try/']) {
    assert.equal(publicAnalyticsPath(path, 'app.saastaxcalc.com', allowed), null);
  }
});

test('isolated analytics frame queues only approved event names and a sanitized supplied location', () => {
  const html = fs.readFileSync('public/analytics/frame.html', 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  let listener;
  const scripts = [];
  const parent = { postMessage() {} };
  const window = { parent, addEventListener(_name, fn) { listener = fn; } };
  const document = { createElement() { return {}; }, head: { appendChild(s) { scripts.push(s); } } };
  vm.runInNewContext(script, { window, document, Date, encodeURIComponent });
  const send = (data, source = parent) => listener({ source, data: { channel: 'safe-analytics-v1', ...data } });
  send({ type: 'init', id: 'G-343Y53K7M5', clientId: '123.456', location: 'https://saastaxcalc.com/exemptions/', referrer: 'https://google.com/' });
  send({ type: 'event', name: 'sign_up', nonce: 'one' });
  send({ type: 'event', name: 'unapproved', nonce: 'two' });
  send({ type: 'event', name: 'sign_up', nonce: 'other-source' }, {});
  assert.equal(scripts.length, 1);
  const events = window.dataLayer.map(x => Array.from(x)).filter(x => x[0] === 'event');
  assert.equal(events.map(x => x[1]).join(','), 'page_view,sign_up');
  assert.equal(events[1][2].page_location, 'https://saastaxcalc.com/exemptions/');
  assert.equal(events[1][2].method, 'email');
});
