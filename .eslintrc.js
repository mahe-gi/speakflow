module.exports = {
  extends: ['expo', 'prettier'],
  plugins: ['prettier'],
  ignorePatterns: ['supabase/.temp'],
  rules: {
    'prettier/prettier': 'error',
    'import/order': 'off',
  },
};
