// Reads a point from what a poster pastes: "10.3236, 123.9447", or a link from Google Maps,
// Apple Maps or OpenStreetMap. No geocoding service is called: nothing a poster types leaves the site.

export function parsePoint(input: string): { lat: number; lng: number } | null {
  const text = input.trim();
  if (!text) return null;
  const patterns = [
    /@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/, // google.com/maps/@lat,lng,17z
    /[?&](?:q|query|ll|sll|daddr)=(-?\d{1,2}(?:\.\d+)?)(?:,|%2C)\s*(-?\d{1,3}(?:\.\d+)?)/i, // ?q=lat,lng
    /mlat=(-?\d{1,2}(?:\.\d+)?)&mlon=(-?\d{1,3}(?:\.\d+)?)/, // openstreetmap.org/?mlat=&mlon=
    /#map=\d+\/(-?\d{1,2}(?:\.\d+)?)\/(-?\d{1,3}(?:\.\d+)?)/, // openstreetmap.org/#map=18/lat/lng
    /^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/, // plain "lat, lng"
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)) return { lat, lng };
  }
  return null;
}
