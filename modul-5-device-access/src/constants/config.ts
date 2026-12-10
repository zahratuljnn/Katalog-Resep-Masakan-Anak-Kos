// MODUL 3 - Alamat API manual (server di folder /api).
// Gunakan IP laptop agar HP yang tersambung ke Wi-Fi yang sama dapat mengakses API.
export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL || "http://10.210.33.48:3000"
)
  .trim()
  .replace(/\/$/, "");
