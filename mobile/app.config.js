/**
 * app.config.js · thin dynamic layer over app.json (which stays the source
 * of truth for everything else — Expo merges this on top of it).
 *
 * Only job: android.googleServicesFile. google-services.json is gitignored
 * on purpose, and EAS Build only uploads git-tracked files, so a plain
 * "./google-services.json" path fails on the builder ("google-services.json
 * is missing"). The file is stored on EAS as the secret FILE environment
 * variable GOOGLE_SERVICES_JSON (production env); on the builder that var
 * resolves to a temp path holding the file. Locally (Expo Go / dev) the var
 * is unset, so it falls back to the real local file.
 */
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? config.android?.googleServicesFile,
  },
});
