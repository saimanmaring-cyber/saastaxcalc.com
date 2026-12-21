/* eslint-disable @typescript-eslint/no-require-imports */
/*
 * Playbook PDF tests: the marketing copy promises a "14-page playbook including
 * 6 reusable compliance worksheets". These tests pin that promise so the
 * generated PDF can never silently shrink again.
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

test('playbook PDF generates a valid PDF document', async () => {
  const { generatePlaybookPdf } = loadTsModule('lib/tax/playbookPdfGenerator.ts');
  const bytes = await generatePlaybookPdf();
  assert.ok(bytes instanceof Uint8Array, 'must return PDF bytes');
  assert.ok(bytes.length > 5000, 'PDF must have real content');
  assert.equal(String.fromCharCode(...bytes.slice(0, 5)), '%PDF-', 'must be a PDF file');
});

test('playbook PDF is exactly 14 pages (as promised by marketing copy)', async () => {
  const { generatePlaybookPdf } = loadTsModule('lib/tax/playbookPdfGenerator.ts');
  const { PDFDocument } = require('pdf-lib');
  const bytes = await generatePlaybookPdf();
  const doc = await PDFDocument.load(bytes);
  assert.equal(
    doc.getPageCount(),
    14,
    'playbook must stay exactly 14 pages: cover + 7 sections + 6 worksheets'
  );
});

test('playbook PDF carries the promised title and subject metadata', async () => {
  const { generatePlaybookPdf } = loadTsModule('lib/tax/playbookPdfGenerator.ts');
  const { PDFDocument } = require('pdf-lib');
  const bytes = await generatePlaybookPdf();
  const doc = await PDFDocument.load(bytes);
  assert.match(doc.getTitle() || '', /Exemption Certificate Playbook/);
  assert.match(doc.getSubject() || '', /6 Worksheets/);
});
