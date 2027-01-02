export default ({ config }: { config: any }) => ({
  ...config,
  extra: {
    ...config.extra,
    backendUrl: process.env.EXPO_PUBLIC_BACKEND_URL || config.extra?.backendUrl || "",
  },
  plugins: [...(config.plugins ?? []), "expo-audio"],

  android: { ...config.android, googleServicesFile: "./google-services.json" }
});
