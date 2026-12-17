# Kinnred mobile — plain React Native 0.86 (no Expo)

Expo was removed (D-082). Do not add `expo-*` packages or Expo commands.

- Navigation: React Navigation 7, wrapped by `src/lib/router.js` so screens use
  path-style calls (`router.push('/circles/abc')`). New screens: add the route to
  `ROUTES` in `router.js` and the screen to `src/navigation/RootNavigator.jsx`.
- Native code lives in `android/` and `ios/` and is edited by hand.
- Build and run steps: `ANDROID_STUDIO.md`.
