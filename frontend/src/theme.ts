import { useMemo } from "react";
import { Appearance, StyleSheet, useColorScheme } from "react-native";

export type ColorScheme = "light" | "dark";

const light = {
  // Warna mengikuti desain Figma Mealicious.
  surface: "#FCF8FF",
  onSurface: "#1B1B21",
  card: "#FFFFFF",
  surfaceSecondary: "#F5F2FB",
  onSurfaceSecondary: "#1B1B21",
  surfaceTertiary: "#EAE7EF",
  onSurfaceTertiary: "#1B1B21",
  surfaceInverse: "#1B1B21",
  onSurfaceInverse: "#FCF8FF",
  muted: "#58423C",
  subtle: "#8B716A",
  brand: "#A43716",
  onBrand: "#FFFFFF",
  brandPrimary: "#A43716",
  onBrandPrimary: "#FFFFFF",
  brandPrimaryContainer: "#FFDBD1",
  onBrandPrimaryContainer: "#3B0900",
  brandSecondary: "#4E6B56",
  onBrandSecondary: "#FFFFFF",
  brandSecondaryContainer: "#CAEBD1",
  onBrandSecondaryContainer: "#042011",
  brandTertiary: "#FFDCC4",
  onBrandTertiary: "#3B0900",
  success: "#4E6B56",
  onSuccess: "#FFFFFF",
  warning: "#8B4C11",
  onWarning: "#FFFFFF",
  error: "#BA1A1A",
  onError: "#FFFFFF",
  info: "#486551",
  onInfo: "#FFFFFF",
  border: "#DFC0B7",
  borderStrong: "#A43716",
  divider: "#E4E1EA",
};

export type ThemeColors = typeof light;
export const defaultScheme = "light" satisfies ColorScheme;
export const themes: { light: ThemeColors; dark?: ThemeColors } = { light };

export function setColorScheme(scheme: ColorScheme | null) {
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

setColorScheme(themes.dark ? null : defaultScheme);

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const scheme: ColorScheme = (system === "light" || system === "dark") && themes[system] ? system : defaultScheme;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

export function makeStyles(factory: (colors: ThemeColors) => Record<string, any>): () => any {
  return function useStyles(): any {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}