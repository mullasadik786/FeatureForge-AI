import { GoogleGenAI, Type } from '@google/genai';
import type {
  ComplexityLevel,
  FeatureTask,
  GeneratedFileChange,
  GeneratedTestArtifact,
  HarborTaskPackageFiles,
  PlatformSettings,
  RepositoryAnalysis,
} from '../src/types.ts';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Add a valid key in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('not configured')) {
        throw err;
      }
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 800 * (i + 1)));
      }
    }
  }
  throw lastErr;
}

export async function enrichAnalysisWithGemini(contextSnippet: string): Promise<{
  architectureSummary: string;
  featureOpportunities: string[];
}> {
  const ai = getClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze the following software repository snapshot and provide:
1. A concise, accurate architectural summary (2-3 sentences referencing actual modules and patterns).
2. 4-6 realistic, grounded feature-development opportunities that naturally extend this codebase without adding unnecessary dependencies.

Repository Snapshot:
${contextSnippet}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            architectureSummary: { type: Type.STRING },
            featureOpportunities: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['architectureSummary', 'featureOpportunities'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    architectureSummary?: string;
    featureOpportunities?: string[];
  };

  return {
    architectureSummary: parsed.architectureSummary ?? 'Repository structure analyzed.',
    featureOpportunities: Array.isArray(parsed.featureOpportunities) ? parsed.featureOpportunities : [],
  };
}

export async function generateFeatureTasks(params: {
  analysis: RepositoryAnalysis;
  contextSnippet: string;
  count: number;
  complexityPreference: string;
  focusArea?: string;
}): Promise<FeatureTask[]> {
  const ai = getClient();

  const prompt = `You are a Principal Software Architect designing realistic, benchmark-grade software engineering feature tasks for evaluating AI coding agents.

Target Repository: ${params.analysis.name}
Starting Commit SHA: ${params.analysis.startingCommitSha}
Test Runner: ${params.analysis.testRunner} (${params.analysis.existingTestCommand})
Requested Task Count: ${params.count}
Complexity Preference: ${params.complexityPreference}
${params.focusArea ? `Focus Area: ${params.focusArea}` : ''}

Requirements for EVERY generated task:
- Must be strictly grounded in the actual files, classes, functions, and dependencies present in the repository below.
- Must be achievable using ONLY the repository's existing dependencies and standard library (no new third-party packages).
- Must define specific, measurable, independently testable feature requirements and acceptance criteria.
- Must preserve backward compatibility with all existing public APIs and tests.
- Must list concrete edge cases, technical constraints, and exact expected input/output behavior.
- targetFiles must reference real relative paths from the repository or clear new module paths inside the existing package structure.

Repository Context:
${params.contextSnippet}`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              problemStatement: { type: Type.STRING },
              featureRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
              acceptanceCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
              technicalConstraints: { type: Type.ARRAY, items: { type: Type.STRING } },
              expectedInputOutput: { type: Type.STRING },
              edgeCases: { type: Type.ARRAY, items: { type: Type.STRING } },
              expectedBehavior: { type: Type.STRING },
              estimatedComplexity: { type: Type.STRING },
              targetFiles: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'title',
              'problemStatement',
              'featureRequirements',
              'acceptanceCriteria',
              'technicalConstraints',
              'expectedInputOutput',
              'edgeCases',
              'expectedBehavior',
              'estimatedComplexity',
              'targetFiles',
            ],
          },
        },
      },
    })
  );

  const rawTasks = JSON.parse((response.text ?? '[]').trim()) as Array<{
    title: string;
    problemStatement: string;
    featureRequirements: string[];
    acceptanceCriteria: string[];
    technicalConstraints: string[];
    expectedInputOutput: string;
    edgeCases: string[];
    expectedBehavior: string;
    estimatedComplexity: string;
    targetFiles: string[];
  }>;

  const timestamp = Date.now();
  return rawTasks.slice(0, params.count).map((t, index) => {
    const normalizedComplexity: ComplexityLevel =
      t.estimatedComplexity === 'Low' || t.estimatedComplexity === 'High' ? t.estimatedComplexity : 'Medium';
    return {
      taskId: `ff-${params.analysis.id.slice(-6)}-${String(index + 1).padStart(2, '0')}-${String(timestamp).slice(-4)}`,
      repoId: params.analysis.id,
      title: t.title,
      problemStatement: t.problemStatement,
      featureRequirements: t.featureRequirements ?? [],
      acceptanceCriteria: t.acceptanceCriteria ?? [],
      technicalConstraints: t.technicalConstraints ?? [],
      expectedInputOutput: t.expectedInputOutput ?? '',
      edgeCases: t.edgeCases ?? [],
      expectedBehavior: t.expectedBehavior ?? '',
      startingCommitSha: params.analysis.startingCommitSha,
      estimatedComplexity: normalizedComplexity,
      targetFiles: t.targetFiles ?? [],
      createdAt: new Date().toISOString(),
    };
  });
}

export async function generateImplementationAndTests(params: {
  analysis: RepositoryAnalysis;
  contextSnippet: string;
  task: FeatureTask;
  settings: PlatformSettings;
}): Promise<{
  referenceChanges: GeneratedFileChange[];
  featureTests: GeneratedTestArtifact[];
  regressionTests: GeneratedTestArtifact[];
  harborFiles: HarborTaskPackageFiles;
}> {
  const ai = getClient();
  const isPython = params.analysis.languages.some((l) => l.name === 'Python');
  const isNode = params.analysis.languages.some((l) => l.name === 'JavaScript' || l.name === 'TypeScript');

  const testGuidance = isPython
    ? `Use Python's built-in 'unittest' framework (import unittest) in 'tests/test_feature_${params.task.taskId.replace(/[^a-zA-Z0-9]/g, '_')}.py' and 'tests/test_regression_${params.task.taskId.replace(/[^a-zA-Z0-9]/g, '_')}.py' so tests run cleanly with 'python3 -m unittest' without external packages.`
    : isNode
    ? `Use Node's built-in 'node:test' and 'node:assert/strict' in 'tests/feature_${params.task.taskId.replace(/[^a-zA-Z0-9]/g, '_')}.test.mjs' and 'tests/regression_${params.task.taskId.replace(/[^a-zA-Z0-9]/g, '_')}.test.mjs' (or matching project test runner) so tests execute reliably.`
    : `Match the repository's native test framework (${params.analysis.testRunner}).`;

  const prompt = `You are a Senior Staff Engineer and Test Automation Architect.
Generate a complete, working, production-quality Reference Implementation, Feature Tests, and Regression Tests for the task below.

CRITICAL RULES:
1. Reference Implementation ("referenceChanges"):
   - For any existing file you modify ("action": "modify"), output the COMPLETE, self-contained new file content (never partial snippets or "... existing code ...").
   - Reuse ONLY existing repository dependencies and standard library.
   - Preserve 100% backward compatibility with all existing exports, signatures, and existing tests.
   - Follow clean, secure coding practices (validate inputs, handle edge cases, clear errors).
2. Automated Feature Tests ("featureTests"):
   - ${testGuidance}
   - MUST test every acceptance criterion, expected outputs, invalid inputs, boundary conditions, and error handling.
   - MUST import and exercise the new feature directly against the repository modules so that running these feature tests on the UNMODIFIED baseline repository FAILS with clear test failures/ImportError/AttributeError, and running them WITH the reference implementation PASSES 100%.
   - Do NOT duplicate or re-implement business logic inside the test file.
3. Automated Regression Tests ("regressionTests"):
   - Verify existing public APIs, exports, and backward compatibility remain intact alongside the new feature.
4. Keep relative file paths strictly inside the repository (no leading '/', no '..').

Task Specification:
- Task ID: ${params.task.taskId}
- Title: ${params.task.title}
- Problem Statement: ${params.task.problemStatement}
- Requirements: ${JSON.stringify(params.task.featureRequirements)}
- Acceptance Criteria: ${JSON.stringify(params.task.acceptanceCriteria)}
- Edge Cases: ${JSON.stringify(params.task.edgeCases)}
- Expected I/O: ${params.task.expectedInputOutput}
- Target Files: ${JSON.stringify(params.task.targetFiles)}

Repository Context:
${params.contextSnippet}`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            referenceChanges: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  path: { type: Type.STRING },
                  action: { type: Type.STRING },
                  content: { type: Type.STRING },
                  summary: { type: Type.STRING },
                },
                required: ['path', 'action', 'content', 'summary'],
              },
            },
            featureTests: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  path: { type: Type.STRING },
                  content: { type: Type.STRING },
                  testCases: { type: Type.ARRAY, items: { type: Type.STRING } },
                  description: { type: Type.STRING },
                },
                required: ['path', 'content', 'testCases', 'description'],
              },
            },
            regressionTests: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  path: { type: Type.STRING },
                  content: { type: Type.STRING },
                  testCases: { type: Type.ARRAY, items: { type: Type.STRING } },
                  description: { type: Type.STRING },
                },
                required: ['path', 'content', 'testCases', 'description'],
              },
            },
          },
          required: ['referenceChanges', 'featureTests', 'regressionTests'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    referenceChanges?: Array<{ path: string; action: string; content: string; summary: string }>;
    featureTests?: Array<{ path: string; content: string; testCases: string[]; description: string }>;
    regressionTests?: Array<{ path: string; content: string; testCases: string[]; description: string }>;
  };

  const referenceChanges: GeneratedFileChange[] = (parsed.referenceChanges ?? []).map((c) => ({
    path: c.path.replace(/^\/+/, ''),
    action: c.action === 'create' ? 'create' : 'modify',
    content: c.content,
    summary: c.summary,
  }));

  const featureTests: GeneratedTestArtifact[] = (parsed.featureTests ?? []).map((t) => ({
    path: t.path.replace(/^\/+/, ''),
    category: 'feature',
    content: t.content,
    testCases: t.testCases ?? [],
    description: t.description,
  }));

  const regressionTests: GeneratedTestArtifact[] = (parsed.regressionTests ?? []).map((t) => ({
    path: t.path.replace(/^\/+/, ''),
    category: 'regression',
    content: t.content,
    testCases: t.testCases ?? [],
    description: t.description,
  }));

  const harborFiles = buildHarborTaskFiles({
    analysis: params.analysis,
    task: params.task,
    referenceChanges,
    featureTests,
    regressionTests,
    settings: params.settings,
  });

  return {
    referenceChanges,
    featureTests,
    regressionTests,
    harborFiles,
  };
}

export function buildHarborTaskFiles(params: {
  analysis: RepositoryAnalysis;
  task: FeatureTask;
  referenceChanges: GeneratedFileChange[];
  featureTests: GeneratedTestArtifact[];
  regressionTests: GeneratedTestArtifact[];
  settings: PlatformSettings;
}): HarborTaskPackageFiles {
  const { analysis, task, referenceChanges, featureTests, regressionTests, settings } = params;
  const difficulty = task.estimatedComplexity.toLowerCase();
  const isPython = analysis.languages.some((l) => l.name === 'Python');
  const tags = Array.from(
    new Set([
      ...analysis.languages.slice(0, 2).map((l) => l.name.toLowerCase()),
      ...analysis.frameworks.slice(0, 2).map((f) => f.toLowerCase().replace(/\s+/g, '-')),
      'feature-development',
    ])
  );

  const taskToml = `version = "1.0"

[metadata]
author_name = "${settings.authorName.replace(/"/g, '\\"')}"
author_email = "${settings.authorEmail.replace(/"/g, '\\"')}"
difficulty = "${difficulty}"
category = "feature-development"
tags = [${tags.map((t) => `"${t}"`).join(', ')}]
repository = "${analysis.name}"
starting_commit_sha = "${task.startingCommitSha}"

[verifier]
timeout_sec = ${Math.max(30, settings.executionTimeoutSec * 3)}.0

[agent]
timeout_sec = 300.0

[environment]
build_timeout_sec = 300.0
cpus = ${settings.harborCpus}
memory_mb = ${settings.harborMemoryMb}
storage_mb = 4096
`;

  const instructionMd = `# ${task.title}

**Task ID:** \`${task.taskId}\`  
**Repository:** \`${analysis.name}\`  
**Starting Commit SHA:** \`${task.startingCommitSha}\`  
**Estimated Complexity:** ${task.estimatedComplexity}

## Problem Statement

${task.problemStatement}

## Feature Requirements

${task.featureRequirements.map((r, i) => `${i + 1}. ${r}`).join('\n')}

## Acceptance Criteria

${task.acceptanceCriteria.map((c) => `- [ ] ${c}`).join('\n')}

## Technical Constraints

${task.technicalConstraints.map((c) => `- ${c}`).join('\n')}

## Expected Input / Output

${task.expectedInputOutput}

## Edge Cases

${task.edgeCases.map((e) => `- ${e}`).join('\n')}

## Expected Behavior

${task.expectedBehavior}

## Target Files

${task.targetFiles.map((f) => `- \`${f}\``).join('\n')}
`;

  const baseImage = isPython ? 'python:3.11-slim' : 'node:22-slim';
  const cloneBlock =
    analysis.sourceType === 'github'
      ? `RUN git clone ${analysis.sourceUrl}.git /app && \\
    git checkout ${task.startingCommitSha}`
      : `COPY baseline /app
RUN git init && git config user.name "Harbor" && git config user.email "harbor@local" && git add -A && git commit -m "baseline ${task.startingCommitSha}" || true`;

  const installCmd = isPython
    ? 'RUN if [ -f requirements.txt ]; then pip install --no-cache-dir -r requirements.txt; fi'
    : 'RUN if [ -f package.json ]; then npm ci || npm install; fi';

  const dockerfile = `FROM ${baseImage}

RUN apt-get update && apt-get install -y --no-install-recommends \\
    git \\
    ca-certificates \\
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

${cloneBlock}
${installCmd}

ENV PYTHONUNBUFFERED=1
`;

  const allTestPaths = [...featureTests, ...regressionTests].map((t) => t.path);
  const testExecCmd = isPython
    ? `python3 -m unittest discover -s tests -v`
    : analysis.existingTestCommand || 'node --test';

  const testSh = `#!/bin/bash
set -euo pipefail

mkdir -p /logs/verifier
cd /app

# Copy Harbor evaluation tests into workspace without trusting agent test edits
${allTestPaths
  .map((p) => `mkdir -p "$(dirname "${p}")" && cp "/tests/$(basename "${p}")" "${p}"`)
  .join('\n')}

if ${testExecCmd}; then
  echo "1" > /logs/verifier/reward.txt
  echo "VERIFICATION_PASSED"
  exit 0
else
  echo "0" > /logs/verifier/reward.txt
  echo "VERIFICATION_FAILED"
  exit 1
fi
`;

  const solveShParts = referenceChanges.map((change) => {
    const marker = `FEATUREFORGE_EOF_${change.path.replace(/[^a-zA-Z0-9]/g, '_')}`;
    return `mkdir -p "$(dirname "${change.path}")"
cat <<'${marker}' > "${change.path}"
${change.content}
${marker}`;
  });

  const solveSh = `#!/bin/bash
set -euo pipefail

cd /app

${solveShParts.join('\n\n')}

echo "Reference solution applied for ${task.taskId}"
`;

  return {
    taskToml,
    instructionMd,
    dockerfile,
    testSh,
    solveSh,
  };
}
