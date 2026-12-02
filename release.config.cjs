/**
 * Default semantic-release config for MLV-WIP consumers.
 * prepareCmd / git assets come from env set by the reusable workflow.
 *
 * Policy: every merge to main that introduces commits cuts at least a patch
 * tag. feat → minor, fix/perf → patch, BREAKING CHANGE → major (preset).
 * Types that the conventionalcommits preset would otherwise ignore are mapped
 * to patch so tooling/docs/ci-only merges still produce a v* tag.
 */
const prepareCmd = process.env.RELEASE_PREPARE_CMD || '';
const gitAssets = (process.env.RELEASE_GIT_ASSETS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

/** Types that default conventionalcommits leaves non-releasing. */
const patchTypes = ['build', 'chore', 'ci', 'docs', 'refactor', 'style', 'test'];

// Custom releaseRules are matched before the preset. Put breaking first so a
// `refactor!` / `chore!` (or BREAKING CHANGE footer on these types) still cuts
// a major instead of matching the type→patch rule below.
const releaseRules = [
  { breaking: true, release: 'major' },
  ...patchTypes.map((type) => ({ type, release: 'patch' })),
];

const plugins = [
  [
    '@semantic-release/commit-analyzer',
    {
      preset: 'conventionalcommits',
      // Applied before preset rules (feat/fix/perf stay as usual; breaking above).
      releaseRules,
    },
  ],
  [
    '@semantic-release/release-notes-generator',
    {
      preset: 'conventionalcommits',
      presetConfig: {
        // Include the newly releasing types in GitHub Release notes.
        types: [
          { type: 'feat', section: 'Features' },
          { type: 'fix', section: 'Bug Fixes' },
          { type: 'perf', section: 'Performance Improvements' },
          { type: 'revert', section: 'Reverts' },
          { type: 'docs', section: 'Documentation' },
          { type: 'style', section: 'Styles' },
          { type: 'chore', section: 'Maintenance' },
          { type: 'refactor', section: 'Code Refactoring' },
          { type: 'test', section: 'Tests' },
          { type: 'build', section: 'Build System' },
          { type: 'ci', section: 'Continuous Integration' },
        ],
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
