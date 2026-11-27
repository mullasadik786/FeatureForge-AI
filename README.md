# FeatureForge AI

**AI-Powered Software Engineering Benchmark & Harbor Task Generation Platform**  
*Project Owner: Shaik Mullasadik · Team: Bharat Innovation*

FeatureForge AI analyzes working software repositories, captures exact Git baseline commits, synthesizes realistic and independently testable feature-development tasks using Google Gemini (`gemini-4-hydrogen`), generates reference implementations alongside automated feature and regression tests, validates them inside isolated sandboxes, and exports reproducible Harbor-compatible task packages.

---

## Core Capabilities

1. **Repository Ingestion & Static Analysis**
   - Connect public HTTPS GitHub repositories (`https://github.com/<owner>/<repo>`), upload `.zip` repository archives, or load the bundled Python working repository (`sample-repos/ledger-kit`).
   - Detects languages, frameworks, package managers, dependencies, existing test runners (`unittest`, `pytest`, `node --test`, `vitest`, `jest`), Git commit history, and exact starting `HEAD` SHA without ever mutating the original baseline.

2. **Grounded Feature Task Generation**
   - Produces structured specifications containing Task ID, title, problem statement, measurable requirements, acceptance criteria, technical constraints, expected I/O, edge cases, complexity, and starting Git commit SHA.

3. **Reference Implementation & Dual-Category Automated Testing**
   - Generates backward-compatible reference implementations strictly adhering to the repository's existing stack and conventions.
   - Generates **Feature Tests** (acceptance criteria, invalid inputs, boundaries, error paths) and **Regression Tests** (protecting existing public APIs alongside the repository's existing test suite).

4. **8-Stage Isolated Sandbox Validation Engine**
   1. Verify exact starting repository Git commit SHA.
   2. **Baseline Negative Check**: execute generated feature tests against the unmodified baseline to prove they fail when the feature is missing.
   3. Apply reference implementation into an isolated temporary sandbox copy.
   4. Verify runtime environment and dependencies.
   5. Execute automated feature tests against the reference implementation and compute real pass/fail/skip/coverage metrics.
   6. Execute baseline and generated regression suites.
   7. Validate Harbor task interface structural integrity.
   8. Compile auditable JSON validation evidence.

5. **Harbor Task Package Export**
   - Packages each validated benchmark task into a downloadable `.zip` containing:
     - `task.toml`
     - `instruction.md`
     - `environment/Dockerfile`
     - `solution/solve.sh`
     - `tests/test.sh` and test modules
     - `validation_report.json`

---

## Security Controls

- **Strict URL Validation**: Allows only `https://github.com/<owner>/<repo>` with strict owner/repo character validation, blocking `file://`, `http://`, loopback, link-local metadata, and private IP ranges.
- **No Shell Injection**: All `git`, `python3`, and `node` invocations use `execFile` with `shell: false`, argument arrays, sanitized minimal environment variables, and hard execution timeouts.
- **Path Confinement & Safe Archive Extraction**: `safeResolve` enforces trailing `path.sep` directory confinement; ZIP extraction blocks `../` zip-slip paths, symlinks, excessive file counts, and oversized archives.
- **Credential Isolation**: `GEMINI_API_KEY` remains strictly server-side and is never exposed to browser code or sandboxed repository subprocesses.

---

## Installation & Execution

### Prerequisites
- Node.js `>= 22.0`
- Python `>= 3.10` (for Python target repositories)
- Git `>= 2.30`

### Setup

```bash
npm install
```

Set `GEMINI_API_KEY` in your environment or AI Studio Secrets panel.

### Development & Production

```bash
# Development (Express + Vite middleware on port 3000)
npm run dev

# Build & Typecheck
npm run lint
npm run build

# Production Start
npm start
```

### Running Platform Security & Validation Tests

```bash
node --test tests/security-and-validation.test.ts
```

### Reproducing an Exported Harbor Package

Unzip the downloaded `<task-id>-harbor-package.zip` and run with Harbor:

```bash
harbor run --path ./<task-id> --agent oracle
```
