import gitmojiPlugin from './tools/commitlint/gitmoji-plugin.mjs';

export default {
  plugins: [gitmojiPlugin],
  defaultIgnores: true,
  ignores: [(message) => /^Merge /.test(message)],
  rules: Object.fromEntries(Object.keys(gitmojiPlugin.rules).map((name) => [name, [2, 'always']])),
};
