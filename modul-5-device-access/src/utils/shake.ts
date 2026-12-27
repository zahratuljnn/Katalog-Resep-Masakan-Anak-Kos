// MODUL 5 - Logika deteksi kocokan (fungsi murni, mudah diuji & mudah dimodifikasi)

// Saat HP diam, akselerometer membaca ~1 g (gravitasi bumi).
// Kocokan dianggap terjadi kalau gaya total melebihi batas ini.
export const SHAKE_THRESHOLD = 1.8;

// Jeda minimal antar kocokan supaya satu kocokan tidak terhitung berkali-kali
export const COOLDOWN_MS = 1200;

// Besar gaya total dari 3 sumbu (satuan g): sqrt(x² + y² + z²)
export const hitungGaya = (x: number, y: number, z: number): number => {
  return Math.sqrt(x * x + y * y + z * z);
};

// Kocokan sah = gaya melewati batas DAN sudah lewat masa jeda sejak kocokan terakhir
export const apakahKocokan = (
  gaya: number,
  sekarang: number,
  kocokanTerakhir: number,
): boolean => {
  return gaya > SHAKE_THRESHOLD && sekarang - kocokanTerakhir > COOLDOWN_MS;
};
