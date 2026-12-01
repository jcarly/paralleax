import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { batches, runEslint, runStylelint, summarize, writeReport } from './quality/report.mjs';

const baselineFiles = [
  'eslint-suppressions.json',
  'stylelint-suppressions.json',
  '.dependency-cruiser-known-violations.json',
  '.duplication-baseline.json',
];

test('collects lint diagnostics and writes reports without changing baselines', async () => {
  const before = snapshotBaselines();
  const fixtures = createFixtureDirectories();
  try {
    await verifyQualityReport(fixtures);
  } finally {
    removeFixtureDirectories(fixtures);
  }
  assert.deepEqual(snapshotBaselines(), before);
});

function snapshotBaselines() {
  return baselineFiles.map((file) => readFileSync(file));
}

function createFixtureDirectories() {
  const eslintDirectory = mkdtempSync(path.join('apps/api/src/auth', '__quality-report-'));
  const cssDirectory = mkdtempSync(path.join('apps/web/src/components', '__quality-report-'));
  return {
    eslintDirectory,
    eslintFile: path.join(eslintDirectory, 'fixture.ts'),
    cssDirectory,
    cssFile: path.join(cssDirectory, 'fixture.css'),
    outputDirectory: mkdtempSync(path.join(os.tmpdir(), 'paralleax-inventory-test-')),
  };
}

function removeFixtureDirectories(fixtures) {
  for (const directory of [
    fixtures.outputDirectory,
    fixtures.eslintDirectory,
    fixtures.cssDirectory,
  ]) {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function verifyQualityReport(fixtures) {
  writeFileSync(fixtures.eslintFile, "const value: string = JSON.parse('1');\n");
  writeFileSync(
    fixtures.cssFile,
    '.quality-fixture input { color: red; }\ninput { color: blue; }\n',
  );
  const eslintPath = normalizePath(fixtures.eslintFile);
  const cssPath = normalizePath(fixtures.cssFile);
  const diagnostics = [...runEslint([[eslintPath]]), ...(await runStylelint([cssPath]))];
  assertFixtureDiagnostics(diagnostics, eslintPath, cssPath);
  const report = {
    revision: 'fixture',
    diagnostics,
    groups: summarize(diagnostics),
    batches: batches(diagnostics),
  };
  writeReport(report, fixtures.outputDirectory);
  assertWrittenReport(fixtures.outputDirectory, diagnostics.length);
}

function normalizePath(file) {
  return file.split(path.sep).join('/');
}

function assertFixtureDiagnostics(diagnostics, eslintPath, cssPath) {
  assert.ok(
    diagnostics.some(
      (item) =>
        item.file === eslintPath &&
        item.rule === '@typescript-eslint/no-unsafe-assignment' &&
        item.line > 0,
    ),
  );
  assert.ok(
    diagnostics.some(
      (item) => item.file === cssPath && item.rule === 'no-descending-specificity' && item.line > 0,
    ),
  );
  assert.ok(
    diagnostics.filter((item) => item.file === cssPath).every((item) => item.fixable === null),
  );
}

function assertWrittenReport(directory, diagnosticCount) {
  const json = JSON.parse(readFileSync(path.join(directory, 'quality-report.json'), 'utf8'));
  const markdown = readFileSync(path.join(directory, 'quality-report.md'), 'utf8');
  assert.equal(json.revision, 'fixture');
  assert.equal(json.diagnostics.length, diagnosticCount);
  assert.match(markdown, /^# Quality debt inventory/m);
  assert.match(markdown, /not evaluated/);
}
