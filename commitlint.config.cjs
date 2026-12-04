// Resolve beside this file (reusable workflow passes --config under .release-tooling/).
const { allTypes } = require(require('node:path').join(__dirname, 'commit-types.cjs'));

/** @type {import('@commitlint/types').UserConfig} */
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [2, 'always', allTypes()],
    'header-max-length': [2, 'always', 100],
    'body-max-line-length': [1, 'always', 120],
  },
};
