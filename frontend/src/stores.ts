// Toko terdekat dari data ASLI OpenStreetMap (Overpass API), berdasarkan koordinat GPS perangkat.
// Tidak ada data contoh: kalau tidak ada toko di sekitar, hasilnya kosong dan layar menampilkan pesan itu.

export type NearbyStore = { id: string; name: string; type: string; distanceMeters: number; distance: string; lat: number; lng: number };

// Server Overpass publik kadang sibuk (429/504): coba bergantian sampai ada yang menjawab.
const OVERPASS_URLS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const RADIUS_METERS = 2000;

const TYPE_LABEL: Record<string, string> = {
  supermarket: "Supermarket",
  convenience: "Minimarket",
  greengrocer: "Sayur & buah",
  grocery: "Toko kelontong",
  marketplace: "Pasar",
};

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

const formatDistance = (meters: number) => (meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1)} km`);

type OverpassElement = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

export async function findNearbyStores(lat: number, lng: number): Promise<NearbyStore[]> {
  const around = `(around:${RADIUS_METERS},${lat},${lng})`;
  const shop = `["shop"~"^(supermarket|convenience|greengrocer|grocery)$"]`;
  const market = `["amenity"="marketplace"]`;
  const query = `[out:json][timeout:20];(node${shop}${around};way${shop}${around};node${market}${around};way${market}${around};);out center 60;`;

  let json: { elements?: OverpassElement[] } | null = null;
  let lastError = "";
  for (const url of OVERPASS_URLS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", "User-Agent": "Mealicious/1.0 (aplikasi resep anak kos)" },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!response.ok) { lastError = `server peta menjawab ${response.status}`; continue; }
      json = (await response.json()) as { elements?: OverpassElement[] };
      break;
    } catch (error) {
      lastError = error instanceof Error && error.name === "AbortError" ? "server peta terlalu lama menjawab" : "tidak bisa menghubungi server peta";
    } finally {
      clearTimeout(timer);
    }
  }
  if (!json) throw new Error(lastError || "server peta tidak tersedia");
  {
    const stores: NearbyStore[] = [];
    for (const el of json.elements ?? []) {
      const name = el.tags?.name?.trim();
      const point = el.type === "node" ? { lat: el.lat, lon: el.lon } : el.center;
      if (!name || point?.lat == null || point?.lon == null) continue;
      const kind = el.tags?.shop ?? el.tags?.amenity ?? "";
      const meters = haversine(lat, lng, point.lat, point.lon);
      stores.push({ id: `${el.type}-${el.id}`, name, type: TYPE_LABEL[kind] ?? "Toko", distanceMeters: meters, distance: formatDistance(meters), lat: point.lat, lng: point.lon });
    }
    return stores.sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 10);
  }
}
