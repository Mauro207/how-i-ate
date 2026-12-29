// Riconosce quando un nome scritto a mano è un luogo già presente
const normalize = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const samePlace = (a, b) => {
  if (a.googleMapsUrl && a.googleMapsUrl === b.googleMapsUrl) return true;
  if (normalize(a.name) !== normalize(b.name)) return false;
  // Stesso nome in città diverse: sono luoghi diversi
  return !a.address || !b.address || normalize(a.address) === normalize(b.address);
};

/** Il luogo corrispondente, solo se è uno solo: nel dubbio non si collega nulla. */
const findPlace = (item, places) => {
  const matches = places.filter((place) => samePlace(item, place));
  return matches.length === 1 ? matches[0] : null;
};

module.exports = { normalize, samePlace, findPlace };
