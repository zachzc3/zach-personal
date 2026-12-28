// Where each night was spent, and when the sun rose there. Places are kept with the body data as
// coach_v1.places = { home: city, stays: [{ from, to, ...city }] }, by the day you woke up. Later stays win where two overlap.
window.FitPlaces = (() => {
  "use strict";
  // Name, latitude, longitude, time zone
  const CITIES = [
    ["Albuquerque", 35.084, -106.65, "America/Denver"], ["Amsterdam", 52.368, 4.904, "Europe/Amsterdam"], ["Anchorage", 61.217, -149.9, "America/Anchorage"], ["Athens", 37.984, 23.728, "Europe/Athens"],
    ["Atlanta", 33.749, -84.388, "America/New_York"], ["Austin", 30.267, -97.743, "America/Chicago"], ["Bangkok", 13.756, 100.502, "Asia/Bangkok"], ["Barcelona", 41.385, 2.173, "Europe/Madrid"],
    ["Beijing", 39.904, 116.407, "Asia/Shanghai"], ["Berlin", 52.52, 13.405, "Europe/Berlin"], ["Boston", 42.36, -71.059, "America/New_York"], ["Buenos Aires", -34.604, -58.382, "America/Argentina/Buenos_Aires"],
    ["Cancún", 21.161, -86.851, "America/Cancun"], ["Charlotte", 35.227, -80.843, "America/New_York"], ["Chicago", 41.878, -87.63, "America/Chicago"], ["Cincinnati", 39.103, -84.512, "America/New_York"],
    ["Cleveland", 41.499, -81.694, "America/New_York"], ["Columbus", 39.961, -82.999, "America/New_York"], ["Dallas", 32.777, -96.797, "America/Chicago"], ["Dana Point", 33.467, -117.698, "America/Los_Angeles"],
    ["Delhi", 28.614, 77.209, "Asia/Kolkata"], ["Denver", 39.739, -104.99, "America/Denver"], ["Detroit", 42.331, -83.046, "America/Detroit"], ["Dubai", 25.205, 55.271, "Asia/Dubai"],
    ["Dublin", 53.35, -6.26, "Europe/Dublin"], ["Fayetteville, Arkansas", 36.063, -94.157, "America/Chicago"], ["Flagstaff", 35.198, -111.651, "America/Phoenix"], ["Hanoi", 21.028, 105.834, "Asia/Ho_Chi_Minh"],
    ["Hong Kong", 22.319, 114.169, "Asia/Hong_Kong"], ["Honolulu", 21.307, -157.858, "Pacific/Honolulu"], ["Houston", 29.76, -95.37, "America/Chicago"], ["Indianapolis", 39.768, -86.158, "America/Indiana/Indianapolis"],
    ["Istanbul", 41.008, 28.978, "Europe/Istanbul"], ["Kansas City", 39.1, -94.579, "America/Chicago"], ["Las Vegas", 36.17, -115.14, "America/Los_Angeles"], ["Lisbon", 38.722, -9.139, "Europe/Lisbon"],
    ["London", 51.507, -0.128, "Europe/London"], ["Los Angeles", 34.052, -118.244, "America/Los_Angeles"], ["Madrid", 40.417, -3.704, "Europe/Madrid"], ["Maui", 20.798, -156.332, "Pacific/Honolulu"],
    ["Mexico City", 19.433, -99.133, "America/Mexico_City"], ["Miami", 25.762, -80.192, "America/New_York"], ["Milwaukee", 43.039, -87.907, "America/Chicago"], ["Minneapolis", 44.978, -93.265, "America/Chicago"],
    ["Montreal", 45.502, -73.567, "America/Toronto"], ["Nashville", 36.163, -86.782, "America/Chicago"], ["New Orleans", 29.951, -90.072, "America/Chicago"], ["New York", 40.713, -74.006, "America/New_York"],
    ["Orlando", 28.538, -81.379, "America/New_York"], ["Paris", 48.857, 2.352, "Europe/Paris"], ["Philadelphia", 39.953, -75.165, "America/New_York"], ["Phoenix", 33.448, -112.074, "America/Phoenix"],
    ["Pittsburgh", 40.441, -79.996, "America/New_York"], ["Portland, Oregon", 45.515, -122.678, "America/Los_Angeles"], ["Rio de Janeiro", -22.907, -43.173, "America/Sao_Paulo"], ["Rome", 41.903, 12.496, "Europe/Rome"],
    ["Salt Lake City", 40.761, -111.891, "America/Denver"], ["San Antonio", 29.425, -98.494, "America/Chicago"], ["San Diego", 32.716, -117.161, "America/Los_Angeles"], ["San Francisco", 37.775, -122.419, "America/Los_Angeles"],
    ["Scottsdale", 33.494, -111.926, "America/Phoenix"], ["Seattle", 47.606, -122.332, "America/Los_Angeles"], ["Seoul", 37.567, 126.978, "Asia/Seoul"], ["Singapore", 1.352, 103.82, "Asia/Singapore"],
    ["South Bend", 41.676, -86.252, "America/Indiana/Indianapolis"], ["St. Louis", 38.627, -90.199, "America/Chicago"], ["Sydney", -33.869, 151.209, "Australia/Sydney"], ["Tampa", 27.951, -82.457, "America/New_York"],
    ["Tokyo", 35.676, 139.65, "Asia/Tokyo"], ["Toronto", 43.653, -79.383, "America/Toronto"], ["Tucson", 32.222, -110.975, "America/Phoenix"], ["Vancouver", 49.283, -123.121, "America/Vancouver"], ["Washington, DC", 38.907, -77.037, "America/New_York"]
  ].map(([n, lat, lon, tz]) => ({ n, lat, lon, tz }));

  const formats = {};
  // An instant (ms) as the clock on the wall there: YYYY-MM-DDTHH:MM
  function wall(ms, tz) {
    const f = formats[tz] ??= new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    const p = Object.fromEntries(f.formatToParts(ms).map(x => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  }

  const good = c => c && c.tz && Number.isFinite(c.lat) && Number.isFinite(c.lon);
  function of(places, day) {
    const stay = (Array.isArray(places?.stays) ? places.stays : []).filter(s => good(s) && s.from <= day && day <= s.to).at(-1);
    return stay || (good(places?.home) ? places.home : null);
  }

  // An Apple Health export writes every time in the zone the phone was in on the day of the export, whatever zone the night was in.
  // Those nights carry "off", minutes from UTC, and are turned into the time where you were. The Shortcut's are local already.
  function night(places, day, sleep) {
    const place = of(places, day);
    if (!place || !Number.isFinite(sleep?.off) || !sleep.start || !sleep.end) return sleep;
    const there = (t, off) => wall(Date.parse(`${t}:00Z`) - off * 60000, place.tz);
    try { return { ...sleep, start: there(sleep.start, Number.isFinite(sleep.startOff) ? sleep.startOff : sleep.off), end: there(sleep.end, sleep.off) }; } catch { return sleep; }
  }

  // The same for one time of day, such as a run's or a weigh-in's. It stays on the day it was saved with, so the note says when
  // the local clock had already passed midnight. Returns [HH:MM, note].
  function time(places, day, at, off) {
    const place = of(places, day);
    if (!place || !Number.isFinite(off) || !/^\d\d:\d\d$/.test(at || "")) return [at, ""];
    try {
      const there = wall(Date.parse(`${day}T${at}:00Z`) - off * 60000, place.tz), d = there.slice(0, 10);
      return [there.slice(11), d > day ? ", after midnight" : d < day ? ", the night before" : ""];
    } catch { return [at, ""]; }
  }

  // Sunrise by NOAA's method (gml.noaa.gov/grad/solcalc), good to about a minute. The sun's top edge at the horizon is 90.833 degrees.
  // Returns minutes after midnight on that day's clock, or null where the sun doesn't rise.
  function sunrise(place, day) {
    const rad = Math.PI / 180, midnight = Date.parse(`${day}T00:00:00Z`);
    let utc = 360 - 4 * place.lon; // minutes after 00:00 UTC, starting from 6 AM by the sun
    for (let i = 0; i < 3; i++) {
      const T = (midnight / 86400000 + utc / 1440 + 2440587.5 - 2451545) / 36525;
      const L = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360, M = 357.52911 + T * (35999.05029 - 0.0001537 * T), e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
      const C = Math.sin(M * rad) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * rad) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * rad) * 0.000289;
      const om = (125.04 - 1934.136 * T) * rad, lam = (L + C - 0.00569 - 0.00478 * Math.sin(om)) * rad;
      const eps = (23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om)) * rad;
      const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), y = Math.tan(eps / 2) ** 2;
      const eq = 4 / rad * (y * Math.sin(2 * L * rad) - 2 * e * Math.sin(M * rad) + 4 * e * y * Math.sin(M * rad) * Math.cos(2 * L * rad) - y * y / 2 * Math.sin(4 * L * rad) - 1.25 * e * e * Math.sin(2 * M * rad));
      const cos = Math.cos(90.833 * rad) / (Math.cos(place.lat * rad) * Math.cos(dec)) - Math.tan(place.lat * rad) * Math.tan(dec);
      if (Math.abs(cos) > 1) return null;
      utc = 720 - 4 * (place.lon + Math.acos(cos) / rad) - eq;
    }
    const at = wall(midnight + Math.round(utc) * 60000, place.tz), off = Math.round((Date.parse(`${at.slice(0, 10)}T00:00:00Z`) - midnight) / 86400000);
    return off * 1440 + +at.slice(11, 13) * 60 + +at.slice(14, 16);
  }

  return { CITIES, of, night, time, sunrise };
})();
