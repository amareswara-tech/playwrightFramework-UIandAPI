# Git, Local Copy, Main Branch, and PI / PR Approval Guide

This document is for **Amareswara** and future teammates who will add **Page Objects**, **test data**, and **new spec files** to this Playwright framework.

It explains Git in plain language, then the exact **merge approval process** this team should follow.

---

## 1. Words you will hear (plain meanings)

| Word | What it actually is |
|---|---|
| **Repository (repo)** | The project folder plus its full history of saved versions. |
| **Local copy** | The files on **your computer**. This is where you edit Pages and tests. |
| **Remote** | The shared online copy of the same project (the “source of truth” for the team). |
| **`main` (historically called `master`)** | The protected shared branch. Production-quality code lives here. **Do not edit `main` directly.** |
| **Branch** | A named copy of the work so you can change files without breaking `main`. |
| **Commit** | A saved snapshot on your branch, with a short message explaining *why*. |
| **Push** | Upload your commits from your computer to the remote. |
| **Pull / Fetch + Merge** | Download the latest remote changes onto your computer. |
| **PR (Pull Request)** | A request: “Please review my branch and merge it into `main`.” |
| **PI (Peer Inspection / Pull Inspection)** | The **human approval step** on that PR. In many QA/engineering teams, “PI” means a peer inspects the change before it is allowed onto `main`. |
| **Merge** | Combining the approved branch into `main` so the team gets the new Pages/tests. |
| **Conflict** | Git cannot auto-combine two edits to the same lines. A person must choose the correct result. |

**`master` vs `main`:** older Git tutorials say `master`. This project uses **`main`**. They are the same idea: the default shared branch. Use `main` in all commands.

---

## 2. Mental model: local copy vs `main`

Think of three layers:

```
YOUR LAPTOP (local copy)
  └── you create a branch, edit files, commit

REMOTE REPO (shared online)
  ├── main          ← protected; only merged after PI / PR approval
  └── feature/...   ← your branch after you push
```

- **`main` on the remote** is the team’s official framework.
- **Your local copy** can be ahead (you have unpushed work) or behind (teammates already merged something).
- You never “save straight to `main`.” You:
  1. Branch
  2. Change Pages / tests
  3. Push the branch
  4. Open a PR
  5. Complete **PI (peer inspection)**
  6. Merge into `main`
  7. Everyone else pulls `main`

If you skip PI and push straight to `main`, teammates can lose visibility, break Excel routing, or overwrite each other’s Page Objects.

---

Paths under `UI-applications/<app-id>/` use the application folder name; `sample-app` is the example configured in this repository.

## 3. What this team will typically change

| Change type | Typical files | Who reviews in PI |
|---|---|---|
| New Page Object | `UI-applications/<app-id>/pages/*.ts` | Another engineer: locators, method names, no hardcoded secrets |
| Update existing Page | same | Reviewer checks you did not break other tests using that page |
| New test spec | `UI-applications/<app-id>/tests/**/*.spec.ts` | Reviewer checks fixtures, data keys, suite tags (`@smoke`, `@bat`, `@regression`) |
| Test data | `UI-applications/<app-id>/test-data/*.xlsx` | Reviewer checks sheet names (`Feature N`) still match specs |
| Suite matrix | `UI-applications/<app-id>/config/UI_test_suites.xlsx` | Reviewer checks **Execution Status**, **Worker Designation**, **File Path** |
| Framework infra | `playwright.config.ts`, `UI-framework/playwright/`, `UI-framework/core/`, `UI-framework/adapters/`, `UI-framework/reporters/` | Treat as high-risk; needs extra PI attention |

After adding specs, regenerate the matrix:

```bash
npm run matrix:generate -- --application sample-app
```

Include the updated `UI-applications/<app-id>/config/UI_test_suites.xlsx` in the **same PR** as the new tests, with Execution Status set correctly (`yes` / `no`).

---

## 4. Golden rules

1. **Never commit** `node_modules/`, `UI-artifacts/`, `.env`, passwords, or API keys.
2. **Never push to `main`.** Always use a branch + PR + PI.
3. **One purpose per branch.** Example: “add cart page + cart smoke tests”, not “fix login and also rewrite reporter”.
4. **Pull latest `main` before you start** and again before you open the PR.
5. **Run the suite locally** (`npm run test:smoke -- --application sample-app`) before you request PI.
6. **Do not commit Last Run Result noise** unless the PR is specifically about the Excel matrix. Prefer committing matrix *structure* (new rows for new tests), not random local run colours.
7. **Ask for PI from someone who did not write the change.**

---

## 5. Day-one setup (each teammate)

### 5.1 Clone (first time)

You receive the repo URL from the owner. Then:

```bash
git clone <REPO_URL>
cd playwright-framework-antigravity
npm install
npx playwright install chromium
```

That clone **is your local copy**. `origin` is the nickname Git uses for the remote.

### 5.2 Check you are on `main` and up to date

```bash
git checkout main
git pull origin main
```

---

## 6. Everyday working process (writer of the change)

### Step A — Start from latest `main`

```bash
git checkout main
git pull origin main
```

### Step B — Create a feature branch

Name branches so PI reviewers understand them:

```text
feature/<short-purpose>
fix/<short-purpose>
test/<suite-or-page>
```

Examples:

```bash
git checkout -b feature/add-cart-page
git checkout -b test/smoke-checkout-flow
git checkout -b fix/login-locator
```

### Step C — Do the work on the local copy

Typical order for this framework:

1. Add or update `UI-applications/<app-id>/pages/yourPage.ts`
2. Wire app-specific pages and fixtures through `UI-applications/<app-id>/fixtures/applicationFixtures.ts`
3. Add spec(s) under `UI-applications/<app-id>/tests/...`
4. Add/update Excel data in `UI-applications/<app-id>/test-data/`
5. Run `npm run matrix:generate -- --application sample-app` if new tests were added
6. Set **Execution Status** and **Worker Designation** in `UI-applications/<app-id>/config/UI_test_suites.xlsx`
7. Run tests:

```bash
npm run test:smoke -- --application sample-app
npm run test:regression -- --application sample-app
```

### Step D — See what you changed

```bash
git status
git diff
```

### Step E — Commit (save a snapshot locally)

```bash
git add UI-applications/sample-app/pages/cartPage.ts UI-applications/sample-app/tests/cart.spec.ts UI-applications/sample-app/config/UI_test_suites.xlsx
git commit -m "$(cat <<'EOF'
Add cart page object and smoke coverage for checkout entry.

EOF
)"
```

Write the message as **why**, not a file list.

### Step F — Push your branch to the remote

```bash
git push -u origin HEAD
```

Your local branch now has a twin on the remote. **`main` is still unchanged.**

### Step G — Open a Pull Request (this starts PI)

On the repo page, open a PR:

- **Source branch:** `feature/add-cart-page` (yours)
- **Target branch:** `main`
- Title: same intent as the commit
- Description: what changed, how to test, Excel/suite impact

That PR is the **PI packet**. Nothing lands on `main` until inspection passes.

---

## 7. PI (Peer Inspection) approval process — detailed

PI is not “a courtesy look.” It is the gate that protects `main`.

### 7.1 Roles

| Role | Responsibility |
|---|---|
| **Author** | Makes the branch, runs tests, writes the PR description, responds to comments |
| **PI reviewer** | Inspects code, Pages, tests, Excel matrix, and risk. Approves or requests changes |
| **Maintainer (Amareswara initially)** | Merges only after PI approval. Protects `main`. Grants teammate access |

The author **cannot PI-approve their own PR** for this project.

### 7.2 PI checklist (reviewer must verify)

**A. Correctness**

- [ ] Page locators use `getByRole` / stable selectors, not brittle XPath unless justified
- [ ] New fixture names match how specs import them
- [ ] Spec uses `configData` keys that exist in `testData` sheets
- [ ] No `test.only`, `test.skip` left behind unless documented
- [ ] `waitForTimeout` is not used as a substitute for a real assertion (existing sample tests have waits; new tests should prefer assertions)

**B. Framework routing**

- [ ] New spec file path is in `UI-applications/<app-id>/config/UI_test_suites.xlsx`
- [ ] Suite sheet is correct (Smoke / Regression / BAT / General)
- [ ] `Execution Status` is `yes` only for tests that should run
- [ ] `Worker Designation` does not accidentally serialize unrelated tests on one worker unless required
- [ ] Tags in the test title (`@smoke` / `@regression` / `@bat`) match the Excel sheet

**C. Safety**

- [ ] No passwords, tokens, or personal data in specs or Excel
- [ ] `.gitignore` still excludes reports, `node_modules`, `.env`
- [ ] `playwright.config.ts` / shared config factory / reporter / global-setup touched only if needed

**D. Evidence**

- [ ] Author ran the relevant suite locally
- [ ] PR description says which suite and which workers were exercised

### 7.3 PI outcomes

| Outcome | Meaning | What happens next |
|---|---|---|
| **Comment** | Question or suggestion, not blocking yet | Author replies |
| **Request changes** | PI failed | Author updates the **same branch**, pushes again. PR updates automatically. Reviewer re-inspects |
| **Approve** | PI passed | Maintainer may merge |

Pushing new commits to the same branch **does not need a new PR**. It updates the existing PI.

### 7.4 Who may merge

After **at least one PI approval**:

1. Maintainer clicks **Merge** (prefer **squash merge** so `main` history stays readable).
2. Delete the feature branch on the remote after merge.
3. Author updates their laptop:

```bash
git checkout main
git pull origin main
git branch -d feature/add-cart-page
```

### 7.5 Why PI exists (for this framework specifically)

Playwright here is **Excel-orchestrated**. A new spec that is not on the matrix will not run in the intended suite. A wrong Worker Designation can serialize or skip tests. PI is how the team catches that before `main` is used in CI or by others.

---

## 8. Sequence: from idea to `main`

```text
1. git checkout main && git pull
2. git checkout -b feature/your-work
3. Edit Pages / tests / Excel on your local copy
4. npm / playwright tests locally
5. git add && git commit
6. git push -u origin HEAD
7. Open Pull Request into main
8. PI reviewer inspects (checklist above)
9. Author fixes comments; push again
10. PI Approve
11. Maintainer merges into main
12. Everyone: git checkout main && git pull
```

```mermaid
sequenceDiagram
    participant You as Author local copy
    participant Remote as Remote repo
    participant Main as main branch
    participant Reviewer as PI reviewer

    You->>You: Create feature branch and commit
    You->>Remote: Push feature branch
    You->>Remote: Open Pull Request targeting main
    Reviewer->>Remote: Inspect diff (PI)
    alt Changes requested
        Reviewer-->>You: Request changes
        You->>You: Fix on same branch
        You->>Remote: Push updates
        Reviewer->>Remote: Re-inspect
    end
    Reviewer->>Remote: Approve PI
    Remote->>Main: Merge PR
    You->>You: Pull main to local copy
```

---

## 9. How teammates stay in sync

After someone else’s PR is merged:

```bash
git checkout main
git pull origin main
```

If you still have an open feature branch, also update it:

```bash
git checkout feature/your-work
git fetch origin
git merge origin/main
```

Fix any conflicts, run tests, push.

---

## 10. Conflicts (when two people touch the same file)

Common hot files:

- `UI-framework/core/fixtures/baseTest.ts`
- `UI-applications/<app-id>/config/UI_test_suites.xlsx`
- `playwright.config.ts`

Excel files are binary-ish; Git often **cannot merge them automatically**. For the suite matrix:

1. Agree who owns the Excel update in that PR
2. Or regenerate with `npm run matrix:generate -- --application sample-app` after merging `main`, then re-apply Execution Status / Worker Designation

For TypeScript conflicts, Git marks the file:

```text
<<<<<<< HEAD
your lines
=======
incoming lines from main
>>>>>>> origin/main
```

Keep the correct combined code, delete the markers, test, commit.

---

## 11. Commands cheat sheet

| Goal | Command |
|---|---|
| Where am I? | `git status` |
| Latest `main` | `git checkout main` then `git pull origin main` |
| New branch | `git checkout -b feature/name` |
| Save snapshot | `git add <files>` then `git commit -m "message"` |
| Upload branch | `git push -u origin HEAD` |
| Download others’ merges | `git pull origin main` |
| See commits | `git log --oneline -15` |
| Undo uncommitted file | `git checkout -- <file>` (careful: discards local edits) |

---

## 12. Branch protection (maintainer should enable)

On the remote repo settings, protect `main`:

- Require a Pull Request
- Require at least **1 PI / review approval**
- Disallow direct pushes to `main`
- Optionally require conversation resolution

Until that is clicked in the UI, discipline is manual: **nobody pushes to `main`**.

---

## 13. Access for teammates

This remote copy is **not public**. Access is granted from the repo page (invite / team permissions). A URL alone is not enough unless the person is allowed in.

Teammates should:

1. Get access from Amareswara
2. Clone
3. Work on branches
4. Open PRs for PI

---

## 14. What **not** to put in Git

- HTML reports (`UI-artifacts/<app-id>/playwright-report/<ExecutionSuite>_<Environment>_UI_<DDMMYYYY_HHMMSS>/`) — generated each run
- `UI-artifacts/<app-id>/test-results/` traces and videos
- `node_modules/`
- `.env` and credentials
- Personal one-off Excel copies named `copy 28`

**Do put in Git:**

- `UI-framework/` source
- `playwright.config.ts`
- `package.json` / `package-lock.json`
- `UI-applications/<app-id>/test-data/sampleTestData.xlsx`
- `UI-applications/<app-id>/config/UI_test_suites.xlsx` (the control plane)
- This document

---

## 15. First-week practice (recommended)

1. Create a tiny branch that only adds a comment in a spec
2. Push and open a PR
3. Have a teammate PI-approve it
4. Merge to `main`
5. Pull `main` on both machines

That rehearsal teaches local copy vs `main` more clearly than reading this file once.
