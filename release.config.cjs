/**
 * Default semantic-release config for MLV-WIP consumers.
 * prepareCmd / git assets come from env set by the reusable workflow.
 *
 * Policy: every merge to main that introduces *releasing* commits cuts at least
 * a patch tag. feat → minor, fix/perf → patch, BREAKING CHANGE on releasing
 * types → major. Lint-only types (merge) never bump on their own — bumps come
 * from the commits being integrated. Other types the conventionalcommits preset
 * would skip (chore, docs, ci, …) map to patch via commit-types.cjs.
 */
// Resolve beside this file so a copied config in a consumer checkout still
// loads the sibling module that was copied with it (never a pre-existing
// consumer-tree commit-types.cjs via a different path).
const { releaseRules, changelogTypes, notesIgnoreCommits } = require(
  require('node:path').join(__dirname, 'commit-types.cjs')
);

const prepareCmd = process.env.RELEASE_PREPARE_CMD || '';
const gitAssets = (process.env.RELEASE_GIT_ASSETS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const plugins = [
  [
    '@semantic-release/commit-analyzer',
    {
      preset: 'conventionalcommits',
      // Derived from commit-types.cjs (breaking on releasing types before
      // type→patch; none/merge → false).
      releaseRules: releaseRules(),
    },
  ],
  [
    '@semantic-release/release-notes-generator',
    {
      preset: 'conventionalcommits',
      presetConfig: {
        types: changelogTypes(),
        // Drop lint-only subjects before the writer; hidden alone is not enough
        // when a merge commit carries breaking notes (preset still surfaces them).
        ignoreCommits: notesIgnoreCommits(),
      },
    },
  ],
];

if (prepareCmd) {
  plugins.push([
    '@semantic-release/exec',
    {
      prepareCmd,
    },
  ]);
}

if (gitAssets.length > 0) {
  plugins.push([
    '@semantic-release/git',
    {
      assets: gitAssets,
      message:
        'chore(release): ${nextRelease.version} [skip ci]\n\n${nextRelease.notes}',
    },
  ]);
}

// Match spa: publish a GitHub Release for every cut tag (tag is required;
// Release is kept on for parity and useful notes, not because it is mandatory).
plugins.push('@semantic-release/github');

module.exports = {
  branches: ['main'],
  tagFormat: 'v${version}',
  plugins,
};
