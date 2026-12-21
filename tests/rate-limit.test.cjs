/* eslint-disable @typescript-eslint/no-require-imports */
/*
 * Rate limiter tests (F12 follow-up):
 * - checkRateLimit: in-memory sliding window semantics.
 * - checkRateLimitDistributed: when Upstash Redis is NOT configured it must fall
 *   back to the in-memory limiter and still enforce the limit.
 * - redisRateLimit: returns null (fail-open signal) when unconfigured instead of throwing.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTsModule(relPath, mocks = {}) {
  const absPath = path.resolve(process.cwd(), relPath);
  const source = fs.readFileSync(absPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = new Module(absPath, module);
  mod.filename = absPath;
  mod.paths = Module._nodeModulePaths(path.dirname(absPath));
  const origRequire = mod.require.bind(mod);
  mod.require = (id) => {
    if (Object.prototype.hasOwnProperty.call(mocks, id)) {
      return mocks[id];
    }
    if (id.startsWith('@/')) {
      const targetRel = id.slice(2) + (id.endsWith('.ts') ? '' : '.ts');
      const targetAbs = path.resolve(process.cwd(), targetRel);
      if (fs.existsSync(targetAbs)) {
        return loadTsModule(targetRel, mocks);
      }
    }
    if (id.startsWith('./') || id.startsWith('../')) {
      const targetAbs = path.resolve(path.dirname(absPath), id + (id.endsWith('.ts') ? '' : '.ts'));
      if (fs.existsSync(targetAbs)) {
        return loadTsModule(path.relative(process.cwd(), targetAbs), mocks);
      }
    }
    return origRequire(id);
  };
  mod._compile(compiled, absPath);
  return mod.exports;
}

// Force the "Redis unconfigured" path so these tests are deterministic everywhere.
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.UPSTASH_KV_REST_API_URL;
delete process.env.UPSTASH_KV_REST_API_TOKEN;

let keySeq = 0;
function uniqueKey(prefix) {
  keySeq += 1;
  return `${prefix}_${Date.now()}_${keySeq}`;
}

test('checkRateLimit allows requests up to the limit and blocks over it', () => {
  const { checkRateLimit } = loadTsModule('lib/ecm/ecmServerAuth.ts');
  const key = uniqueKey('t1');
  for (let i = 0; i < 5; i += 1) {
    const r = checkRateLimit(key, 5, 60_000);
    assert.equal(r.allowed, true, `request ${i + 1} within limit should be allowed`);
    assert.equal(r.retryAfterSec, 0);
  }
  const blocked = checkRateLimit(key, 5, 60_000);
  assert.equal(blocked.allowed, false, 'request over the limit must be blocked');
  assert.ok(blocked.retryAfterSec >= 1, 'blocked responses must carry a positive retryAfterSec');
});

test('checkRateLimit keeps separate buckets per key', () => {
  const { checkRateLimit } = loadTsModule('lib/ecm/ecmServerAuth.ts');
  const a = uniqueKey('t2a');
  const b = uniqueKey('t2b');
  assert.equal(checkRateLimit(a, 1, 60_000).allowed, true);
  assert.equal(checkRateLimit(a, 1, 60_000).allowed, false);
  assert.equal(checkRateLimit(b, 1, 60_000).allowed, true, 'a different key must not share the bucket');
});

test('checkRateLimitDistributed falls back to in-memory limiting without Redis', async () => {
  const auth = loadTsModule('lib/ecm/ecmServerAuth.ts');
  const key = uniqueKey('t3');
  for (let i = 0; i < 3; i += 1) {
    const r = await auth.checkRateLimitDistributed(key, 3, 60_000);
    assert.equal(r.allowed, true, `request ${i + 1} within limit should be allowed`);
  }
  const blocked = await auth.checkRateLimitDistributed(key, 3, 60_000);
  assert.equal(blocked.allowed, false, 'over-limit request must be blocked via the fallback');
  assert.ok(blocked.retryAfterSec >= 1);
});

test('redisRateLimit returns null when Upstash is unconfigured (fail-open signal)', async () => {
  const cache = loadTsModule('lib/ecm/ecmRedisCache.ts');
  const result = await cache.redisRateLimit(uniqueKey('t4'), 5, 60_000);
  assert.equal(result, null, 'unconfigured Redis must signal null so callers fall back');
});
