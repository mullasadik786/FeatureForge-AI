import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import AdmZip from 'adm-zip';
import { buildHarborTaskFiles } from '../server/geminiService.ts';
import { analyzeBaselineRepository, ingestSampleRepository } from '../server/repoEngine.ts';
import { safeExtractZip, safeResolve, validateGitHubUrl } from '../server/security.ts';
import { buildHarborZipBuffer, runTaskValidationPipeline } from '../server/validationEngine.ts';
import type { FeatureTask, PlatformSettings } from '../src/types.ts';

const DEFAULT_SETTINGS: PlatformSettings = {
  taskCountPerRun: 3,
  executionTimeoutSec: 30,
  enforceBaselineFailureCheck: true,
  defaultComplexity: 'Balanced',
  harborMemoryMb: 2048,
  harborCpus: 2,
  authorName: 'Shaik Mullasadik',
  authorEmail: 'mullasadik1947@gmail.com',
};

test('validateGitHubUrl allows valid public HTTPS GitHub URLs and rejects SSRF/injection attempts', () => {
  const valid = validateGitHubUrl('https://github.com/python/cpython');
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.normalizedUrl, 'https://github.com/python/cpython.git');
  }

  const badUrls = [
    'http://github.com/python/cpython',
    'https://127.0.0.1/owner/repo',
    'https://localhost/owner/repo',
    'https://169.254.169.254/latest/meta-data',
    'file:///etc/passwd',
    'https://user:pass@github.com/owner/repo',
    'https://github.com/owner/repo;rm -rf /',
    'https://github.com/../etc/passwd',
  ];

  for (const url of badUrls) {
    const res = validateGitHubUrl(url);
    assert.equal(res.valid, false, `Expected rejection for ${url}`);
  }
});

test('safeResolve blocks path traversal and absolute escapes', () => {
  const base = path.join(os.tmpdir(), 'ff-base-test');
  const ok = safeResolve(base, 'ledger_kit/core.py');
  assert.ok(ok.startsWith(base + path.sep));

  assert.throws(() => safeResolve(base, '../secret.txt'));
  assert.throws(() => safeResolve(base, 'a/../../etc/passwd'));
  assert.throws(() => safeResolve(base, '/etc/passwd'));
});

test('safeExtractZip rejects zip-slip traversal entries', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-zip-test-'));
  try {
    const badZip = new AdmZip();
    badZip.addFile('evil.txt', Buffer.from('pwned'));
    badZip.getEntries()[0].entryName = '../../evil.txt';
    assert.throws(() => safeExtractZip(badZip.toBuffer(), tmpDir));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('End-to-end sample repo analysis, baseline-negative failure, reference pass, regression pass, and Harbor ZIP export', async () => {
  const ingested = await ingestSampleRepository();
  const analysis = await analyzeBaselineRepository({
    ...ingested,
    sourceType: 'sample',
    architectureSummary: 'Double-entry ledger test fixture.',
  });

  assert.equal(analysis.name, 'bharat-innovation/ledger-kit');
  assert.ok(analysis.startingCommitSha.length >= 7);
  assert.ok(analysis.existingTestFiles.includes('tests/test_core.py'));

  const taskId = 'ff-test-batch-01';
  const baseTask: FeatureTask = {
    taskId,
    repoId: analysis.id,
    title: 'Add batch_record atomic rollback support to Ledger',
    problemStatement: 'Add a batch_record(entries) method that validates all entries atomically.',
    featureRequirements: ['Add Ledger.batch_record(entries) returning recorded entries'],
    acceptanceCriteria: ['Rolls back all entries if any entry in the batch is unbalanced'],
    technicalConstraints: ['Standard library only'],
    expectedInputOutput: 'Ledger.batch_record([e1, e2]) -> List[JournalEntry]',
    edgeCases: ['Empty batch returns []', 'Second entry invalid leaves ledger unchanged'],
    expectedBehavior: 'Atomic batch recording.',
    startingCommitSha: analysis.startingCommitSha,
    estimatedComplexity: 'Medium',
    targetFiles: ['ledger_kit/core.py'],
    createdAt: new Date().toISOString(),
  };

  const baselineCore = fs.readFileSync(path.join(ingested.baselineDir, 'ledger_kit/core.py'), 'utf-8');
  const updatedCore =
    baselineCore +
    `
    def batch_record(self, entries: List[JournalEntry]) -> List[JournalEntry]:
        snapshot = list(self._entries)
        recorded: List[JournalEntry] = []
        try:
            for entry in entries:
                recorded.append(self.record(entry))
            return recorded
        except Exception:
            self._entries = snapshot
            raise
`;

  // Note: batch_record needs to be indented inside class Ledger — append inside class properly
  const coreWithMethod = baselineCore.replace(
    '    @property\n    def entries(self) -> List[JournalEntry]:\n        return list(self._entries)',
    `    def batch_record(self, entries: List[JournalEntry]) -> List[JournalEntry]:
        snapshot = list(self._entries)
        recorded: List[JournalEntry] = []
        try:
            for entry in entries:
                recorded.append(self.record(entry))
            return recorded
        except Exception:
            self._entries = snapshot
            raise

    @property
    def entries(self) -> List[JournalEntry]:
        return list(self._entries)`
  );
  assert.notEqual(coreWithMethod, updatedCore);

  const featureTestContent = `import unittest
from decimal import Decimal
from ledger_kit import JournalEntry, Ledger, Posting, UnbalancedEntryError


class TestBatchRecordFeature(unittest.TestCase):
    def test_batch_record_commits_valid_entries(self) -> None:
        ledger = Ledger()
        e1 = JournalEntry(
            entry_id="B-1",
            description="First",
            postings=[
                Posting(account="assets:cash", amount=Decimal("100.00"), entry_type="debit"),
                Posting(account="revenue:sales", amount=Decimal("100.00"), entry_type="credit"),
            ],
        )
        e2 = JournalEntry(
            entry_id="B-2",
            description="Second",
            postings=[
                Posting(account="assets:cash", amount=Decimal("50.00"), entry_type="debit"),
                Posting(account="revenue:sales", amount=Decimal("50.00"), entry_type="credit"),
            ],
        )
        result = ledger.batch_record([e1, e2])
        self.assertEqual(len(result), 2)
        self.assertEqual(ledger.balance_of("assets:cash"), Decimal("150.00"))

    def test_batch_record_rolls_back_atomically_on_failure(self) -> None:
        ledger = Ledger()
        valid = JournalEntry(
            entry_id="B-OK",
            description="Valid",
            postings=[
                Posting(account="assets:cash", amount=Decimal("75.00"), entry_type="debit"),
                Posting(account="revenue:sales", amount=Decimal("75.00"), entry_type="credit"),
            ],
        )
        invalid = JournalEntry(
            entry_id="B-BAD",
            description="Unbalanced",
            postings=[
                Posting(account="assets:cash", amount=Decimal("75.00"), entry_type="debit"),
                Posting(account="revenue:sales", amount=Decimal("10.00"), entry_type="credit"),
            ],
        )
        with self.assertRaises(UnbalancedEntryError):
            ledger.batch_record([valid, invalid])
        self.assertEqual(len(ledger.entries), 0)
        self.assertEqual(ledger.balance_of("assets:cash"), Decimal("0"))
`;

  const referenceChanges = [
    {
      path: 'ledger_kit/core.py',
      action: 'modify' as const,
      content: coreWithMethod,
      summary: 'Add atomic batch_record method to Ledger class',
    },
  ];
  const featureTests = [
    {
      path: 'tests/test_feature_batch_record.py',
      category: 'feature' as const,
      content: featureTestContent,
      testCases: ['test_batch_record_commits_valid_entries', 'test_batch_record_rolls_back_atomically_on_failure'],
      description: 'Verifies atomic batch_record commits and rollbacks',
    },
  ];
  const regressionTests = [
    {
      path: 'tests/test_regression_batch_record.py',
      category: 'regression' as const,
      content: `import unittest
from decimal import Decimal
from ledger_kit import JournalEntry, Ledger, Posting


class TestLedgerBackwardCompatibility(unittest.TestCase):
    def test_single_record_unchanged(self) -> None:
        ledger = Ledger()
        ledger.record(JournalEntry(
            entry_id="REG-1",
            description="Single",
            postings=[
                Posting(account="assets:cash", amount=Decimal("10.00"), entry_type="debit"),
                Posting(account="equity:owner", amount=Decimal("10.00"), entry_type="credit"),
            ],
        ))
        self.assertEqual(ledger.balance_of("assets:cash"), Decimal("10.00"))
`,
      testCases: ['test_single_record_unchanged'],
      description: 'Protects existing single-record Ledger behavior',
    },
  ];

  const harborFiles = buildHarborTaskFiles({
    analysis,
    task: baseTask,
    referenceChanges,
    featureTests,
    regressionTests,
    settings: DEFAULT_SETTINGS,
  });

  const fullTask: FeatureTask = {
    ...baseTask,
    referenceChanges,
    featureTests,
    regressionTests,
    harborFiles,
  };

  const report = await runTaskValidationPipeline({
    analysis,
    task: fullTask,
    settings: DEFAULT_SETTINGS,
  });

  assert.equal(report.status, 'passed');
  assert.equal(report.baselineNegativeCheck.failedAsExpected, true);
  assert.equal(report.featureTestMetrics.passed, 2);
  assert.equal(report.featureTestMetrics.failed, 0);
  assert.ok(report.regressionTestMetrics.passed >= 5);
  assert.equal(report.regressionTestMetrics.failed, 0);
  assert.equal(report.harborIntegrity.valid, true);

  fullTask.validationReport = report;
  const zipBuffer = buildHarborZipBuffer(fullTask, analysis);
  const parsedZip = new AdmZip(zipBuffer);
  const entryNames = parsedZip.getEntries().map((e) => e.entryName);
  assert.ok(entryNames.includes(`${taskId}/task.toml`));
  assert.ok(entryNames.includes(`${taskId}/instruction.md`));
  assert.ok(entryNames.includes(`${taskId}/environment/Dockerfile`));
  assert.ok(entryNames.includes(`${taskId}/tests/test.sh`));
  assert.ok(entryNames.includes(`${taskId}/solution/solve.sh`));
  assert.ok(entryNames.includes(`${taskId}/validation_report.json`));
});
