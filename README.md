# MLV-WIP/release-tooling

Shared **semantic-release** + **commitlint** tooling for MLV-WIP repos — GitLab-style “include a central CI project,” adapted to GitHub **reusable workflows**.

Peer of `slab-pool-allocator` and `mlvlib` under `~/dev/projects/mlv-wip/`.

## Publish this repo

1. Create empty GitHub repo `MLV-WIP/release-tooling` (if not already).
2. Push this tree to `main`.
3. Tag SemVer (consumers pin e.g. `@v1.4.0`).
4. In each consumer, use thin workflow wrappers.

**Caller permissions (required):** a nested reusable job cannot request more
`GITHUB_TOKEN` scope than the calling job grants. Granting less fails the run
at startup (`conclusion: startup_failure`, UI: “workflow file issue”, no jobs/
logs). Match the reusable job’s scopes on the caller job (and workflow):

| Reusable workflow | Caller must grant |
|-------------------|-------------------|
| `semantic-release.yml` | `contents: write`, `issues: write`, `pull-requests: write` |
| `commitlint.yml` | `contents: read`, `pull-requests: read` |

### Release pushes and branch rulesets

`GITHUB_TOKEN` / `github-actions[bot]` **cannot** be a ruleset bypass actor.
To commit in-tree version files (and tags) to a protected `main`, consumers need:

1. A GitHub App (e.g. `mlv-release-bot`) with **Contents: Read and write** (plus Issues/PRs write if you want release comments).
2. App installed on the consumer repo.
3. App on the `main` ruleset **Bypass** list (Always allow).
4. An Environment (default name `mlv-release-bot-env`) on the consumer with:
   - Variable `RELEASE_APP_CLIENT_ID` = App **Client ID** string (`Iv23…`), not numeric App ID
   - Secret `RELEASE_APP_PRIVATE_KEY` = full PEM

The reusable Release job sets `environment: mlv-release-bot-env` (override with
input `github-app-environment`), mints an install token via
`actions/create-github-app-token`, and uses that token for `actions/checkout`
and for semantic-release’s `GITHUB_TOKEN` env.

```yaml
permissions:
  contents: write
  issues: write
  pull-requests: write

jobs:
  release:
    permissions:
      contents: write
      issues: write
      pull-requests: write
    uses: MLV-WIP/release-tooling/.github/workflows/semantic-release.yml@v1.1.0
    with:
      verified-sha: ${{ github.event.workflow_run.head_sha }}
      prepare-command: "python3 scripts/set-version.py ${nextRelease.version}"
      git-assets: spallocator/version.hpp
      # optional; default is mlv-release-bot-env
      # github-app-environment: mlv-release-bot-env
    secrets: inherit
```

### Commitlint (PR + push)

Reusable `commitlint.yml` lints a commit range. Callers usually leave `from` /
`to` empty so the workflow resolves them from the **caller** event:

| Caller event | Default range |
|--------------|---------------|
| `pull_request` | `pull_request.base.sha` .. `pull_request.head.sha` |
| `push` | `github.event.before` .. `github.sha` |

When `before` is all zeros (new branch), the range falls back to
`merge-base(origin/<default_branch>, sha)..sha`. If that merge-base is the tip
itself, the tip is already on the default branch (e.g. a new branch at an
existing commit) — treat as empty unless the push event carried commits
(`github.event.size` > 0, e.g. first push of default), in which case lint that
push window (or from root if history is shorter). Partial `from` / `to`
overrides fill only the missing end. Deleted-branch pushes are skipped (job
`if`). Pass explicit `from` / `to` to fully override. Skip tag pushes in the
caller (`tags-ignore: ['**']` or omit a `tags:` filter under `on.push`).

```yaml
name: Commitlint

on:
  pull_request:
    branches: [main]
    types: [opened, synchronize, reopened, edited]
  push:
    branches: ['**']
    tags-ignore: ['**']

permissions:
  contents: read
  pull-requests: read

jobs:
  commitlint:
    name: Conventional Commits
    uses: MLV-WIP/release-tooling/.github/workflows/commitlint.yml@v1.4.0
    with:
      print-git-describe: true
      # optional overrides:
      # from: ${{ github.event.before }}
      # to: ${{ github.sha }}
```

After merging this change set to `main`, cut SemVer tag **`v1.4.0`** (minor:
push-range inputs + auto-resolve behavior) so consumers can pin it.

## What lives here vs in consumers

| Shared (`release-tooling`) | Per consumer |
|----------------------------|--------------|
| `package.json` + lockfile, Node deps | No Node project required |
| `commit-types.cjs` (SemVer tiers + lint-only types) | — |
| Default `release.config.cjs` | Optional overrides via workflow inputs |
| `commitlint.config.cjs` | — |
| Reusable workflows `semantic-release.yml`, `commitlint.yml` | Thin `.github/workflows/*.yml` callers |
| — | Project version files / `scripts/set-version.py` |
| — | Domain CI (e.g. Validation workflow) |
| — | Release App + Environment credentials + ruleset bypass |

## Versioning policy

- Canonical SemVer: **main only** via semantic-release → GitHub Release + `v*` tag.
- **Every merge to `main` that introduces *releasing* commits cuts at least a patch** (`vX.Y.Z` tag). `feat` → minor, `fix`/`perf` → patch, breaking (`!` / `BREAKING CHANGE` on releasing types, including chore-class) → major. Types the conventionalcommits preset would otherwise skip (`chore`, `docs`, `ci`, `refactor`, `style`, `test`, `build`) are mapped to **patch** via `commit-types.cjs`. Lint-only type `merge` is commitlint-allowed but **never** cuts a release on its own (including `merge!`); bumps come from the commits being integrated.
- Feature/PR identity: `git describe --tags --match 'v*'`.
- Release notes: GitHub Releases for every version (same as spa); the hard requirement is the git tag. `merge` is hidden from notes.
- Commits: Conventional Commits; prefer rebase merge into `main`. Allowed types (and SemVer impact) live in `commit-types.cjs`.


## Local install (optional)

Requires **Node ≥ 22.12** (`@commitlint/cli` 21.x engines).

```bash
npm clean-install
```

Consumers’ commit-msg hooks look for a sibling checkout at `../release-tooling` or clone this repo into a cache.

## Pinning

Consumers should pin a SemVer tag (or SHA). Bump according to SemVer when workflow inputs break.
