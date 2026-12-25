/* eslint-disable @typescript-eslint/no-require-imports */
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
    return origRequire(id);
  };
  mod._compile(compiled, absPath);
  return mod.exports;
}

const ENV_KEYS = [
  'AZURE_OPENAI_ENDPOINT',
  'AZURE_OPENAI_API_KEY',
  'AZURE_OPENAI_DEPLOYMENT',
  'AZURE_OPENAI_API_VERSION',
];

function withEnv(overrides, fn) {
  const saved = {};
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  Object.assign(process.env, overrides);
  try {
    return fn();
  } finally {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

test('Azure OpenAI config resolution requires endpoint, key, and deployment', () => {
  const azure = loadTsModule('lib/ecm/ecmAzureChat.ts');

  withEnv({}, () => {
    assert.equal(azure.resolveAzureOpenAiConfig(), null);
  });
  withEnv(
    {
      AZURE_OPENAI_ENDPOINT: 'https://demo.openai.azure.com',
      AZURE_OPENAI_API_KEY: 'k',
      AZURE_OPENAI_DEPLOYMENT: 'gpt-4o-mini',
    },
    () => {
      const cfg = azure.resolveAzureOpenAiConfig();
      assert.ok(cfg);
      assert.equal(cfg.endpoint, 'https://demo.openai.azure.com');
      assert.equal(cfg.deployment, 'gpt-4o-mini');
      assert.equal(cfg.apiVersion, '2025-04-01-preview');
    }
  );
  // HTTP endpoints and malformed deployment names are rejected
  withEnv(
    {
      AZURE_OPENAI_ENDPOINT: 'http://demo.openai.azure.com',
      AZURE_OPENAI_API_KEY: 'k',
      AZURE_OPENAI_DEPLOYMENT: 'gpt-4o-mini',
    },
    () => {
      assert.equal(azure.resolveAzureOpenAiConfig(), null);
    }
  );
  withEnv(
    {
      AZURE_OPENAI_ENDPOINT: 'https://demo.openai.azure.com',
      AZURE_OPENAI_API_KEY: 'k',
      AZURE_OPENAI_DEPLOYMENT: '../escape',
    },
    () => {
      assert.equal(azure.resolveAzureOpenAiConfig(), null);
    }
  );
});

test('azureChatReply returns null without config and posts to the deployment URL with config', async () => {
  const azure = loadTsModule('lib/ecm/ecmAzureChat.ts');

  await withEnv({}, async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error('fetch must not be called without config');
    };
    try {
      assert.equal(
        await azure.azureChatReply({ systemPrompt: 'sys', messages: [{ role: 'user', content: 'hi' }] }),
        null
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await withEnv(
    {
      AZURE_OPENAI_ENDPOINT: 'https://demo.openai.azure.com/',
      AZURE_OPENAI_API_KEY: 'secret-key',
      AZURE_OPENAI_DEPLOYMENT: 'support-bot',
      AZURE_OPENAI_API_VERSION: '2024-10-21',
    },
    async () => {
      const originalFetch = globalThis.fetch;
      let captured = null;
      globalThis.fetch = async (url, init) => {
        captured = { url, init };
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: '  Hello from Azure.  ' } }] }),
        };
      };
      try {
        const reply = await azure.azureChatReply({
          systemPrompt: 'You are the support assistant.',
          messages: [{ role: 'user', content: 'How do reminders work?' }],
        });
        assert.equal(reply, 'Hello from Azure.');
        assert.equal(
          captured.url,
          'https://demo.openai.azure.com/openai/deployments/support-bot/chat/completions?api-version=2024-10-21'
        );
        assert.equal(captured.init.headers['api-key'], 'secret-key');
        const body = JSON.parse(captured.init.body);
        assert.equal(body.messages[0].role, 'system');
        assert.equal(body.messages[1].content, 'How do reminders work?');
      } finally {
        globalThis.fetch = originalFetch;
      }
    }
  );

  await withEnv(
    {
      AZURE_OPENAI_ENDPOINT: 'https://demo.openai.azure.com',
      AZURE_OPENAI_API_KEY: 'secret-key',
      AZURE_OPENAI_DEPLOYMENT: 'support-bot',
    },
    async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
      try {
        assert.equal(
          await azure.azureChatReply({ systemPrompt: 'sys', messages: [{ role: 'user', content: 'hi' }] }),
          null
        );
      } finally {
        globalThis.fetch = originalFetch;
      }
    }
  );
});
