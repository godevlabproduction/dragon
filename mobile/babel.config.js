module.exports = function (api) {
  const isProduction = api.env('production');
  api.cache.using(() => isProduction);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // M1 (21 Aug 2026): 219 console.* calls shipped to production
      // release builds, including route params (App.tsx), the raw Expo
      // push token (services/notifications.ts), and the user's email on
      // every OTP send (services/auth.ts) — recoverable from device logs
      // via USB debugging or MDM. Strips console.log/info/debug from
      // production builds only (__DEV__ output during development is
      // unaffected); error/warn are kept so real failures still surface
      // wherever logs are collected.
      ...(isProduction ? [['transform-remove-console', { exclude: ['error', 'warn'] }]] : []),
      // Reanimated 4 ships its Babel transform via react-native-worklets.
      // This plugin MUST stay last in the list.
      'react-native-worklets/plugin',
    ],
  };
};
