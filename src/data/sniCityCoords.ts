export interface SniCityCoordinate {
  city: string;
  lat: number;
  lng: number;
  province: string;
}

export const SNI_CITY_COORDS: SniCityCoordinate[] = [
  { city: 'Aceh', lat: 5.5483, lng: 95.3238, province: 'Aceh' },
  { city: 'Ambon', lat: -3.6954, lng: 128.1814, province: 'Maluku' },
  { city: 'Balikpapan', lat: -1.2379, lng: 116.8529, province: 'Kalimantan Timur' },
  { city: 'Bandung', lat: -6.9175, lng: 107.6191, province: 'Jawa Barat' },
  { city: 'Banjarmasin', lat: -3.3186, lng: 114.5944, province: 'Kalimantan Selatan' },
  { city: 'Batam', lat: 1.0456, lng: 104.0305, province: 'Kepulauan Riau' },
  { city: 'Bekasi', lat: -6.2383, lng: 106.9756, province: 'Jawa Barat' },
  { city: 'Bogor', lat: -6.5971, lng: 106.806, province: 'Jawa Barat' },
  { city: 'Denpasar', lat: -8.6705, lng: 115.2126, province: 'Bali' },
  { city: 'Jakarta', lat: -6.2088, lng: 106.8456, province: 'DKI Jakarta' },
  { city: 'Jayapura', lat: -2.5916, lng: 140.669, province: 'Papua' },
  { city: 'Kupang', lat: -10.1772, lng: 123.607, province: 'Nusa Tenggara Timur' },
  { city: 'Makassar', lat: -5.1477, lng: 119.4327, province: 'Sulawesi Selatan' },
  { city: 'Malang', lat: -7.9666, lng: 112.6326, province: 'Jawa Timur' },
  { city: 'Manado', lat: 1.4748, lng: 124.8421, province: 'Sulawesi Utara' },
  { city: 'Medan', lat: 3.5952, lng: 98.6722, province: 'Sumatera Utara' },
  { city: 'Padang', lat: -0.9471, lng: 100.4172, province: 'Sumatera Barat' },
  { city: 'Palembang', lat: -2.9761, lng: 104.7754, province: 'Sumatera Selatan' },
  { city: 'Pontianak', lat: -0.0263, lng: 109.3425, province: 'Kalimantan Barat' },
  { city: 'Semarang', lat: -6.9667, lng: 110.4167, province: 'Jawa Tengah' },
  { city: 'Solo (Surakarta)', lat: -7.5755, lng: 110.8243, province: 'Jawa Tengah' },
  { city: 'Surabaya', lat: -7.2575, lng: 112.7521, province: 'Jawa Timur' },
  { city: 'Tangerang', lat: -6.1783, lng: 106.6319, province: 'Banten' },
  { city: 'Yogyakarta', lat: -7.7956, lng: 110.3695, province: 'DI Yogyakarta' },
];

export function getSniCityCoords(cityName: string): SniCityCoordinate {
  const clean = cityName.trim().toLowerCase();
  const exact = SNI_CITY_COORDS.find(
    (c) =>
      c.city.toLowerCase() === clean ||
      c.city.toLowerCase().includes(clean) ||
      clean.includes(c.city.toLowerCase().split(' ')[0])
  );
  return exact || SNI_CITY_COORDS.find((c) => c.city === 'Semarang') || SNI_CITY_COORDS[0];
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestSniCity(lat: number, lng: number): {
  city: string;
  province: string;
  distanceKm: number;
} {
  let best = SNI_CITY_COORDS[0];
  let bestDist = Number.POSITIVE_INFINITY;

  for (const item of SNI_CITY_COORDS) {
    const d = haversineKm(lat, lng, item.lat, item.lng);
    if (d < bestDist) {
      bestDist = d;
      best = item;
    }
  }

  return {
    city: best.city,
    province: best.province,
    distanceKm: Math.round(bestDist),
  };
}
