/**
 * Shared Conventional Commit types by SemVer impact for MLV-WIP release-tooling.
 *
 * - minor / patch: drive version bumps (and appear in release notes)
 * - none: lint-allowed only (commitlint OK, semantic-release release: false)
 *
 * Keep commitlint type-enum, commit-analyzer releaseRules, and changelog
 * presetConfig.types derived from this module so they cannot drift.
 */

/** @type {readonly string[]} */
const minor = ['feat'];

/** @type {readonly string[]} */
const patch = [
  'fix',
  'perf',
  'revert',
  'build',
  'chore',
  'ci',
  'docs',
  'refactor',
  'style',
  'test',
];

/** Lint-only: pass commitlint, never bump or show in notes. */
/** @type {readonly string[]} */
const none = ['merge'];

/** Section titles for releasing types in GitHub Release notes. */
const changelogSections = {
  feat: 'Features',
  fix: 'Bug Fixes',
  perf: 'Performance Improvements',
  revert: 'Reverts',
  docs: 'Documentation',
  style: 'Styles',
  chore: 'Maintenance',
  refactor: 'Code Refactoring',
  test: 'Tests',
  build: 'Build System',
  ci: 'Continuous Integration',
};

/**
 * Union of all lint-allowed types (minor + patch + none).
 * @returns {string[]}
 */
function allTypes() {
  return [...minor, ...patch, ...none];
}

/**
 * Types that can cut a release.
 * @returns {string[]}
 */
function releasingTypes() {
  return [...minor, ...patch];
}

/**
 * commit-analyzer releaseRules.
 *
 * Order / matching notes (@semantic-release/commit-analyzer takes the *highest*
 * matching rule, not first-wins):
 * - Breaking on releasing types → major (so chore! / refactor! still major)
 * - none → false (merge never releases, including merge! / BREAKING on merge)
 * - patch / minor type rules for explicit bumps
 *
 * A bare `{ breaking: true, release: 'major' }` would outrank `merge → false`
 * on merge!, so breaking is scoped to releasing types only.
 *
 * @returns {Array<{ type?: string, breaking?: boolean, release: string|false }>}
 */
function releaseRules() {
  return [
    ...releasingTypes().map((type) => ({ type, breaking: true, release: 'major' })),
    ...none.map((type) => ({ type, release: false })),
    ...patch.map((type) => ({ type, release: 'patch' })),
    ...minor.map((type) => ({ type, release: 'minor' })),
  ];
}

/**
 * release-notes-generator presetConfig.types (releasing sections + hidden none).
 * @returns {Array<{ type: string, section?: string, hidden?: boolean }>}
 */
function changelogTypes() {
  const releasing = releasingTypes().map((type) => ({
    type,
    section: changelogSections[type] || type,
  }));
  const hidden = none.map((type) => ({ type, hidden: true }));
  return [...releasing, ...hidden];
}

/**
 * Regex source for conventionalcommits `ignoreCommits`.
 *
 * Needed because the preset still emits *hidden* types when they carry
 * breaking notes (`!` / BREAKING CHANGE). Drop lint-only subjects entirely
 * from release notes (including merge!), matching silent release policy.
 *
 * @returns {string}
 */
function notesIgnoreCommits() {
  const types = none.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return `^(?:${types})(?:\\([^)]*\\))?(!)?:`;
}

module.exports = {
  minor,
  patch,
  none,
  allTypes,
  releasingTypes,
  releaseRules,
  changelogTypes,
  notesIgnoreCommits,
};
