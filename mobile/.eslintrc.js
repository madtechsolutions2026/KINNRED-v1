module.exports = {
  root: true,
  extends: '@react-native',
  ignorePatterns: ['android/', 'ios/', 'node_modules/', 'vendor/'],
  rules: {
    // Style is Prettier's job; these two fight the existing code style.
    'react-native/no-inline-styles': 'off',
    'prettier/prettier': 'off',
  },
};
