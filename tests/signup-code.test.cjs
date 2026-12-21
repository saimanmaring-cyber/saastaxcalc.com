/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

// Load the actual TypeScript helper with a deterministic signing key, without a live database.
const source = fs.readFileSync('lib/ecm/ecmSignupCode.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
const mod = new Module(`${process.cwd()}/lib/ecmSignupCode.test.cjs`, module);
mod.filename = `${process.cwd()}/lib/ecmSignupCode.test.cjs`;
mod.paths = module.paths;
const normalRequire = mod.require.bind(mod);
mod.require = (name) => (name === './ecmServerAuth' || name === '@/lib/ecm/ecmServerAuth') ? {
  hashSignupCode: (email, code) => crypto.createHmac('sha256', 'test-secret').update(`signup_otp:${email.trim().toLowerCase()}:${code.trim()}`).digest('hex'),
} : normalRequire(name);
mod._compile(compiled, mod.filename);
const { storeSignupCode, consumeSignupCode, discardSignupCode } = mod.exports;
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

function fakeDatabase() {
  let row = null;
  global.fetch = async (input, options = {}) => {
    const url = new URL(input);
    const params = url.searchParams;
    const method = options.method || 'GET';
    if (method === 'POST') { row = JSON.parse(options.body); return new Response(null, { status: 201 }); }
    if (method === 'GET') {
      const email = (params.get('email') || '').slice(3);
      return Response.json(row && row.email === email ? [row] : []);
    }
    if (method === 'DELETE') {
      if (row && `eq.${row.id}` === params.get('id')) row = null;
      return new Response(null, { status: 204 });
    }
    if (method === 'PATCH') {
      const valid = row && `eq.${row.id}` === params.get('id') && `eq.${row.attempts}` === params.get('attempts') && !row.consumed_at && row.expires_at > params.get('expires_at').slice(3);
      if (!valid) return Response.json([]);
      row = { ...row, ...JSON.parse(options.body) };
      return Response.json([row]);
    }
    throw new Error(`Unexpected ${method}`);
  };
  return { get row() { return row; }, expire() { row.expires_at = new Date(Date.now() - 1000).toISOString(); } };
}

test('signup verification is single-use and stored only as a keyed hash', async () => {
  const db = fakeDatabase();
  await storeSignupCode('person@example.com', '123456', 'test');
  assert.notEqual(db.row.code_hash, '123456');
  assert.equal(await consumeSignupCode('other@example.com', '123456'), false);
  assert.equal(await consumeSignupCode('person@example.com', '123456'), true);
  assert.equal(await consumeSignupCode('person@example.com', '123456'), false);
});

test('wrong guesses lock the code, and resend replaces it', async () => {
  fakeDatabase();
  await storeSignupCode('person@example.com', '123456', 'test');
  for (let i = 0; i < 5; i++) assert.equal(await consumeSignupCode('person@example.com', '000000'), false);
  assert.equal(await consumeSignupCode('person@example.com', '123456'), false);
  await storeSignupCode('person@example.com', '654321', 'test');
  assert.equal(await consumeSignupCode('person@example.com', '123456'), false);
  assert.equal(await consumeSignupCode('person@example.com', '654321'), true);
});

test('expired codes fail, and cleanup cannot delete a newer resend', async () => {
  const db = fakeDatabase();
  const old = await storeSignupCode('person@example.com', '123456', 'test');
  await storeSignupCode('person@example.com', '654321', 'test');
  await discardSignupCode(old);
  db.expire();
  assert.equal(await consumeSignupCode('person@example.com', '654321'), false);
});

test('simultaneous correct attempts cannot consume a code twice', async () => {
  fakeDatabase();
  await storeSignupCode('person@example.com', '123456', 'test');
  const results = await Promise.all(Array.from({ length: 8 }, () => consumeSignupCode('person@example.com', '123456')));
  assert.equal(results.filter(Boolean).length, 1);
});

test('database errors fail closed', async () => {
  global.fetch = async () => new Response(null, { status: 500 });
  await assert.rejects(storeSignupCode('person@example.com', '123456', 'test'));
  await assert.rejects(consumeSignupCode('person@example.com', '123456'));
});
