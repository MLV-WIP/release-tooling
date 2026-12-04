#!/usr/bin/env node
/**
 * Smoke checks for commit-types.cjs wiring:
 * - every allowed type passes commitlint; free-form / unknown / empty still fail
 * - analyzer: none → no release; minor → minor; patch → patch; chore! → major
 * - notes omit breaking merge subjects
 *
 * Does not tag, publish, or invoke semantic-release CLI.
 */
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const commitlintBin = path.join(root, 'node_modules', '.bin', 'commitlint');
const { minor, patch, none, allTypes } = require(path.join(root, 'commit-types.cjs'));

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

function releasePluginConfig(pluginName) {
  const releaseConfig = require(path.join(root, 'release.config.cjs'));
  const plugin = releaseConfig.plugins.find(
    (p) => Array.isArray(p) && p[0] === pluginName
  );
  if (!plugin) {
    throw new Error(`release.config.cjs missing ${pluginName} plugin`);
  }
  return plugin[1];
}

function commitsFromMessages(messages) {
  return messages.map((message, i) => ({
    hash: String(i).padStart(40, '0'),
    message,
  }));
}

async function analyzeMessages(messages) {
  const { analyzeCommits } = await import(
    path.join(root, 'node_modules', '@semantic-release/commit-analyzer', 'index.js')
  );
  const pluginConfig = releasePluginConfig('@semantic-release/commit-analyzer');
  const logger = {
    log() {},
    error() {},
  };
  return analyzeCommits(pluginConfig, {
    commits: commitsFromMessages(messages),
    cwd: root,
    logger,
  });
}

async function generateNotes(messages) {
  const { generateNotes } = await import(
    path.join(root, 'node_modules', '@semantic-release/release-notes-generator', 'index.js')
  );
  const pluginConfig = releasePluginConfig('@semantic-release/release-notes-generator');
  const logger = {
    log() {},
    error() {},
  };
  return generateNotes(pluginConfig, {
    commits: commitsFromMessages(messages),
    cwd: root,
    logger,
    options: { repositoryUrl: 'https://github.com/MLV-WIP/release-tooling.git' },
    lastRelease: { gitTag: 'v0.0.0', gitHead: 'a'.repeat(40), version: '0.0.0' },
    nextRelease: { gitTag: 'v0.1.0', gitHead: 'b'.repeat(40), version: '0.1.0' },
  });
}

function expectLint(message, expectOk) {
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

async function expectAnalyze(messages, expect, label) {
  const got = await analyzeMessages(messages);
  const normalized = got == null ? null : got;
  if (normalized === expect) {
    pass(`analyzer ${label}`);
  } else {
    fail(`analyzer ${label}: expected ${JSON.stringify(expect)}, got ${JSON.stringify(got)}`);
  }
}

async function main() {
  // --- commitlint: one accept per allowed type + rejects ---
  for (const type of allTypes()) {
    expectLint(`${type}: smoke fixture for ${type}`, true);
  }
  // Scope optional on merge (already covered above without scope); with scope too.
  expectLint('merge(islab): integrate spike', true);

  expectLint('Stage B1: not conventional', false);
  expectLint('unknown(scope): nope', false);
  expectLint('feat: ', false); // empty subject
  expectLint('', false);

  // --- commit-analyzer: every allowed type's SemVer tier ---
  for (const type of none) {
    await expectAnalyze([`${type}: lint only`], null, `lone ${type} → no release`);
  }
  for (const type of minor) {
    await expectAnalyze([`${type}: minor bump`], 'minor', `${type} → minor`);
  }
  for (const type of patch) {
    await expectAnalyze([`${type}: patch bump`], 'patch', `${type} → patch`);
  }

  await expectAnalyze(['merge!: integrate with bang'], null, 'merge! → no release');
  await expectAnalyze(
    ['merge(islab): integrate\n\nBREAKING CHANGE: should not bump'],
    null,
    'merge + BREAKING footer → no release'
  );
  await expectAnalyze(['chore!: break'], 'major', 'chore! → major');
  await expectAnalyze(
    ['merge(islab): integrate', 'feat(api): real change'],
    'minor',
    'merge + feat → minor'
  );

  // --- changelog types include hidden merge ---
  const { changelogTypes, notesIgnoreCommits } = require(path.join(root, 'commit-types.cjs'));
  const types = changelogTypes();
  const mergeEntry = types.find((t) => t.type === 'merge');
  if (mergeEntry && mergeEntry.hidden === true) {
    pass('changelog types include { type: merge, hidden: true }');
  } else {
    fail(`changelog types missing hidden merge: ${JSON.stringify(mergeEntry)}`);
  }

  const ignoreRe = new RegExp(notesIgnoreCommits());
  if (ignoreRe.test('merge!: bang') && ignoreRe.test('merge(islab): x') && !ignoreRe.test('feat: y')) {
    pass('notesIgnoreCommits matches merge subjects only');
  } else {
    fail(`notesIgnoreCommits regex unexpected: ${notesIgnoreCommits()}`);
  }

  // --- release notes: merge! must not leak into BREAKING CHANGES ---
  const notes = await generateNotes([
    'merge!: should stay out of notes',
    'merge(islab): integrate\n\nBREAKING CHANGE: also stay out',
    'feat(api): real feature',
  ]);
  if (/real feature/i.test(notes) && !/should stay out/i.test(notes) && !/also stay out/i.test(notes)) {
    pass('release notes omit merge! / merge+BREAKING; keep feat');
  } else {
    fail(`release notes leaked merge or dropped feat:\n${notes}`);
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
