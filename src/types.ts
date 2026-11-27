export type DashboardSection =
  | 'overview'
  | 'connect'
  | 'analysis'
  | 'tasks'
  | 'implementation'
  | 'testing'
  | 'regression'
  | 'packages'
  | 'reports'
  | 'settings';

export type ComplexityLevel = 'Low' | 'Medium' | 'High';

export type ValidationStatus = 'not_run' | 'running' | 'passed' | 'failed';

export interface GitCommitSummary {
  sha: string;
  shortSha: string;
  author: string;
  date: string;
  message: string;
}

export interface FileNodeInfo {
  path: string;
  size: number;
  language: string;
  isTest: boolean;
}

export interface RepositoryAnalysis {
  id: string;
  name: string;
  sourceType: 'github' | 'zip' | 'sample';
  sourceUrl: string;
  branch: string;
  startingCommitSha: string;
  commitHistory: GitCommitSummary[];
  languages: Array<{ name: string; files: number; bytes: number; percentage: number }>;
  frameworks: string[];
  packageManagers: string[];
  dependencies: Array<{ name: string; version: string; source: string }>;
  testRunner: string;
  existingTestCommand: string;
  existingTestFiles: string[];
  totalFiles: number;
  totalLinesOfCode: number;
  directoryTree: FileNodeInfo[];
  architectureSummary: string;
  featureOpportunities: string[];
  analyzedAt: string;
}

export interface GeneratedFileChange {
  path: string;
  action: 'create' | 'modify';
  content: string;
  summary: string;
}

export interface GeneratedTestArtifact {
  path: string;
  category: 'feature' | 'regression';
  content: string;
  testCases: string[];
  description: string;
}

export interface HarborTaskPackageFiles {
  taskToml: string;
  instructionMd: string;
  dockerfile: string;
  testSh: string;
  solveSh: string;
}

export interface FeatureTask {
  taskId: string;
  repoId: string;
  title: string;
  problemStatement: string;
  featureRequirements: string[];
  acceptanceCriteria: string[];
  technicalConstraints: string[];
  expectedInputOutput: string;
  edgeCases: string[];
  expectedBehavior: string;
  startingCommitSha: string;
  estimatedComplexity: ComplexityLevel;
  targetFiles: string[];
  createdAt: string;
  referenceChanges?: GeneratedFileChange[];
  featureTests?: GeneratedTestArtifact[];
  regressionTests?: GeneratedTestArtifact[];
  harborFiles?: HarborTaskPackageFiles;
  validationReport?: ValidationReport;
}

export interface ValidationStageResult {
  stage: number;
  name: string;
  status: 'passed' | 'failed' | 'skipped';
  durationMs: number;
  details: string;
}

export interface TestSuiteMetrics {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  durationMs: number;
  coveragePercent: number | null;
  command: string;
  output: string;
}

export interface ValidationReport {
  runId: string;
  taskId: string;
  repoId: string;
  status: ValidationStatus;
  verifiedCommitSha: string;
  baselineNegativeCheck: {
    executed: boolean;
    failedAsExpected: boolean;
    output: string;
    durationMs: number;
  };
  featureTestMetrics: TestSuiteMetrics;
  regressionTestMetrics: TestSuiteMetrics;
  harborIntegrity: {
    valid: boolean;
    checkedFiles: string[];
    errors: string[];
  };
  stages: ValidationStageResult[];
  totalDurationMs: number;
  executedAt: string;
}

export interface PlatformSettings {
  taskCountPerRun: number;
  executionTimeoutSec: number;
  enforceBaselineFailureCheck: boolean;
  defaultComplexity: 'Balanced' | 'Low' | 'Medium' | 'High';
  harborMemoryMb: number;
  harborCpus: number;
  authorName: string;
  authorEmail: string;
}
