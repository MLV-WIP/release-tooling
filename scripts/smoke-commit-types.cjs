#!/usr/bin/env node
/**
 * Smoke checks for commit-types.cjs wiring:
 * - merge(…) passes commitlint; free-form / unknown types still fail
 * - lone merge → no release (including merge!)
 * - feat → minor; chore → patch; chore! → major
 */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const commitlintBin = path.join(root, 'node_modules', '.bin', 'commitlint');

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  process.exitCode = 1;
}

function pass(msg) {
  console.log(`PASS: ${msg}`);
}

function runCommitlint(message) {
  const result = spawnSync(commitlintBin, ['--cwd', root], {
    input: message,
    encoding: 'utf8',
    cwd: root,
  });
  return {
    status: result.status,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
  };
}

async function analyzeMessages(messages) {
  const { analyzeCommits } = await import(
    path.join(root, 'node_modules', '@semantic-release/commit-analyzer', 'index.js')
  );
  const releaseConfig = require(path.join(root, 'release.config.cjs'));
  const analyzerPlugin = releaseConfig.plugins.find(
    (p) => Array.isArray(p) && p[0] === '@semantic-release/commit-analyzer'
  );
  if (!analyzerPlugin) {
    throw new Error('release.config.cjs missing @semantic-release/commit-analyzer plugin');
  }
  const pluginConfig = analyzerPlugin[1];
  const commits = messages.map((message, i) => ({
    hash: String(i).padStart(40, '0'),
    message,
  }));
  const logger = {
    log() {},
    error() {},
  };
  return analyzeCommits(pluginConfig, { commits, cwd: root, logger });
}

async function main() {
  // --- commitlint ---
  const lintCases = [
    { message: 'merge(islab): integrate spike', expectOk: true },
    { message: 'merge: integrate without scope', expectOk: true },
    { message: 'feat(api): add endpoint', expectOk: true },
    { message: 'Stage B1: not conventional', expectOk: false },
    { message: 'unknown(scope): nope', expectOk: false },
  ];

  for (const { message, expectOk } of lintCases) {
    const { status, stderr, stdout } = runCommitlint(message);
    const ok = status === 0;
    if (ok === expectOk) {
      pass(`commitlint ${expectOk ? 'accepts' : 'rejects'}: ${JSON.stringify(message)}`);
    } else {
      fail(
        `commitlint expected ${expectOk ? 'pass' : 'fail'} for ${JSON.stringify(message)} ` +
          `(status=${status})\n${stdout}${stderr}`
      );
    }
  }

  // --- commit-analyzer via release.config releaseRules ---
  const analyzerCases = [
    { messages: ['merge(islab): integrate spike'], expect: null, label: 'lone merge → no release' },
    {
      messages: ['merge!: integrate with bang'],
      expect: null,
      label: 'merge! → no release (lint-only stays silent)',
    },
    {
      messages: ['merge(islab): integrate\n\nBREAKING CHANGE: should not bump'],
      expect: null,
      label: 'merge + BREAKING footer → no release',
    },
    { messages: ['feat(api): add thing'], expect: 'minor', label: 'feat → minor' },
    { messages: ['fix: bug'], expect: 'patch', label: 'fix → patch' },
    { messages: ['chore: tooling'], expect: 'patch', label: 'chore → patch' },
    { messages: ['chore!: break'], expect: 'major', label: 'chore! → major' },
    {
      messages: ['merge(islab): integrate', 'feat(api): real change'],
      expect: 'minor',
      label: 'merge + feat → minor',
    },
  ];

  for (const { messages, expect, label } of analyzerCases) {
    const got = await analyzeMessages(messages);
    // analyzeCommits returns null when no release; undefined shouldn't happen
    const normalized = got == null ? null : got;
    if (normalized === expect) {
      pass(`analyzer ${label}`);
    } else {
      fail(`analyzer ${label}: expected ${JSON.stringify(expect)}, got ${JSON.stringify(got)}`);
    }
  }

  // --- changelog types include hidden merge ---
  const { changelogTypes } = require(path.join(root, 'commit-types.cjs'));
  const types = changelogTypes();
  const mergeEntry = types.find((t) => t.type === 'merge');
  if (mergeEntry && mergeEntry.hidden === true) {
    pass('changelog types include { type: merge, hidden: true }');
  } else {
    fail(`changelog types missing hidden merge: ${JSON.stringify(mergeEntry)}`);
  }

  if (process.exitCode) {
    console.error('\nSmoke checks failed.');
    process.exit(process.exitCode);
  }
  console.log('\nAll smoke checks passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
