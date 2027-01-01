const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

/**
 * Enables android:usesCleartextTraffic="true" so preview/test APKs can reach
 * local HTTP development servers (e.g. http://10.0.2.2:4000 or LAN IP).
 */
module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, modConfig => {
    const mainApp = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults);
    mainApp.$['android:usesCleartextTraffic'] = 'true';
    return modConfig;
  });
};
