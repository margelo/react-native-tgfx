module.exports = {
  presets: ['module:@react-native/babel-preset'],
  overrides: [{ test: /\.nitro\.ts$/, parserOpts: { plugins: ['decorators'] } }],
  // Powers Reanimated 4 worklets; must be last.
  plugins: ['react-native-worklets/plugin'],
};
