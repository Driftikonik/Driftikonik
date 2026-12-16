// App-Einstellungen für Expo. Name und Kennung kommen aus brand.json (zentrale Stelle).
import type { ExpoConfig } from "expo/config";
import brand from "./brand.json";

const config: ExpoConfig = {
  name: brand.name,
  slug: brand.slug,
  scheme: brand.scheme,
  version: brand.version,
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#FFFFFF",
  ios: { supportsTablet: false, bundleIdentifier: brand.iosBundleId },
  android: {
    package: brand.androidPackage,
    versionCode: brand.androidVersionCode,
    adaptiveIcon: {
      backgroundColor: "#3128AA",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
    // Nur was die App wirklich braucht
    blockedPermissions: [
      "android.permission.RECORD_AUDIO",
      "android.permission.ACCESS_FINE_LOCATION",
      "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
  },
  web: { favicon: "./assets/favicon.png", bundler: "metro", output: "single" },
  plugins: [
    "expo-router",
    "expo-video",
    "expo-image",
    "expo-font",
    ["expo-splash-screen", { image: "./assets/splash-icon.png", imageWidth: 180, resizeMode: "contain", backgroundColor: "#FFFFFF" }],
    [
      "expo-image-picker",
      {
        photosPermission: `${brand.name} braucht Zugriff auf deine Fotos und Videos, damit du sie hochladen kannst.`,
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
  ],
  experiments: { typedRoutes: false },
  extra: { brand },
};

export default config;
