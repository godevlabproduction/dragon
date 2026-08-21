/**
 * Metro config — Expo defaults + inline requires so module init cost is
 * deferred to first use (matters with the large lucide/chart dependency
 * surface at cold start).
 */
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.transformer = {
  ...config.transformer,
  getTransformOptions: async () => ({
    transform: {
      experimentalImportSupport: false,
      inlineRequires: true,
    },
  }),
};

module.exports = config;
