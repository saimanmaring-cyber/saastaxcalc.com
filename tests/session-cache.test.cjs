/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const crypto = require('node:crypto');
const source = fs.readFileSync('lib/ecm/ecmSession.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
const mod = new Module(`${process.cwd()}/lib/ecmSession.test.cjs`, module);
mod.filename = `${process.cwd()}/lib/ecmSession.test.cjs`;
mod.paths = module.paths;
mod._compile(compiled, mod.filename);
const { clearWorkspaceCacheOnLogout, randomId, writeOrgWorkspace } = mod.exports;
class Storage {
  constructor(entries = {}) { this.entries = new Map(Object.entries(entries)); }
  get length() { return this.entries.size; }
  key(i) { return [...this.entries.keys()][i] || null; }
  getItem(k) { return this.entries.get(k) ?? null; }
  setItem(k, v) { this.entries.set(k, String(v)); }
  removeItem(k) { this.entries.delete(k); }
}
test('explicit logout removes workspace and profiles from both stores without touching other data', () => {
  const entries = { st_ecm_profiles_v1: 'sensitive', st_ecm_active_org_v1: 'active', st_ecm_workspace_v1_abc: 'workspace', st_ecm_storage_mode_v1: 'session', other: 'preserved' };
  global.window = { localStorage: new Storage(entries), sessionStorage: new Storage(entries) };
  clearWorkspaceCacheOnLogout();
  assert.equal(window.localStorage.getItem('st_ecm_workspace_v1_abc'), null);
  assert.equal(window.localStorage.getItem('st_ecm_profiles_v1'), null);
  assert.equal(window.sessionStorage.getItem('st_ecm_workspace_v1_abc'), null);
  assert.equal(window.sessionStorage.getItem('st_ecm_storage_mode_v1'), null);
  assert.equal(window.localStorage.getItem('other'), 'preserved');
  delete global.window;
});
test('new request tokens use 128 bits of secure randomness', () => {
  global.crypto = crypto.webcrypto;
  assert.match(randomId('req'), /^req_[0-9a-f]{32}$/);
  assert.notEqual(randomId('req'), randomId('req'));
});
test('writeOrgWorkspace strips inline certificate data URLs before persisting to browser storage', () => {
  const local = new Storage();
  const session = new Storage();
  global.window = { localStorage: local, sessionStorage: session };
  writeOrgWorkspace({
    org: { id: 'org-1' },
    customers: [{
      id: 'cust-1',
      certificate: { id: 'c1', storagePath: 'org_org-1/cert.pdf', fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQ=' },
      certificates: [{ id: 'c1', storagePath: 'org_org-1/cert.pdf', fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQ=' }],
    }],
  });
  const saved = JSON.parse(local.getItem('st_ecm_workspace_v1_org-1'));
  assert.equal(saved.customers[0].certificate.fileDataUrl, undefined);
  assert.equal(saved.customers[0].certificates[0].fileDataUrl, undefined);
  assert.equal(saved.customers[0].certificate.storagePath, 'org_org-1/cert.pdf');
  delete global.window;
});
