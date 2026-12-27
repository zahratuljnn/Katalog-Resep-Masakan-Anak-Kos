import { ExpoConfig, ConfigContext } from "expo/config";

export default ({ config }: { config: any }) => ({
  ...config,
  extra: {
    ...config.extra,
    backendUrl: process.env.EXPO_PUBLIC_BACKEND_URL || config.extra?.backendUrl || "",
  },
});