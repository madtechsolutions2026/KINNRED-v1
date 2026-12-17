module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    // `@/lib/api` etc. resolve to src/ (same alias as jsconfig.json)
    ['module-resolver', { root: ['./'], alias: { '@': './src' }, extensions: ['.js', '.jsx', '.json'] }],
    // Bakes KINNRED_API_URL into the bundle when it is set at build time.
    ['transform-inline-environment-variables', { include: ['KINNRED_API_URL'] }],
    // Must stay last: Reanimated 4's Babel plugin lives in react-native-worklets.
    'react-native-worklets/plugin',
  ],
};
