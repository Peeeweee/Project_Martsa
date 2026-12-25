/**
 * Capacitor Native App Configuration (Android & iOS)
 * To generate your native Android project & APK:
 *   1. npm install @capacitor/core @capacitor/cli @capacitor/android
 *   2. npx cap add android
 *   3. npm run app:build
 *   4. npm run app:android   (opens Android Studio to build signed .apk / .aab)
 */
const config = {
  appId: 'com.martsa.studio',
  appName: 'Martsa!',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
