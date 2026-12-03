// Works out how a listing's place relates to the places the user prefers.
//
// Preferred places are free text ("Bet Shemesh", "Rova 1"). To know which CITY a preferred place is
// in, the caller passes context.locationCity: a Map of lower-case place name -> lower-case city,
// built from the listings index (see reader.locationCityMap). It also maps each city to itself.
// Without it we can only compare names, and we never drop a listing for being in the "wrong city".
const norm = (s) => String(s ?? '').trim().toLowerCase();

// Neighbourhood fields sometimes hold several places ("Rova 1, Rova 6 ·"): compare piece by piece.
const pieces = (s) => norm(s).split(/[,·|/]/).map((p) => p.trim()).filter(Boolean);

function locationInfo(listing, prefs, context = {}) {
  const preferred = (prefs.locations || []).map(norm).filter(Boolean);
  if (!preferred.length) return { applicable: false };

  const city = norm(listing.city);
  const placeNames = new Set([city, ...pieces(listing.neighborhood)].filter(Boolean));
  const matchedIndex = preferred.findIndex((p) => placeNames.has(p));
  const exact = matchedIndex !== -1;

  const cityOf = context.locationCity;
  const preferredCities = new Set(preferred.map((p) => cityOf?.get(p)).filter(Boolean));

  return {
    applicable: true,
    known: placeNames.size > 0,
    exact, // the listing is in one of the preferred places
    matched: exact ? String(prefs.locations.filter((p) => norm(p))[matchedIndex]).trim() : null, // the place the user named
    sameCity: Boolean(city) && preferredCities.has(city), // right city, different place
    wrongCity: !exact && Boolean(city) && preferredCities.size > 0 && !preferredCities.has(city),
  };
}

module.exports = { locationInfo, norm };
