// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Edge functions run on Deno, with its own import syntax.
    ignores: ['dist/*', 'supabase/functions/*', 'public/*'],
  },
]);
