// Ultimi dati visti in home: mostrati subito mentre il server risponde.
const PREFIX = 'hia-home-';

export function readHomeCache<T>(key: string): T | null {
  try {
    const stored = localStorage.getItem(PREFIX + key);
    return stored ? (JSON.parse(stored) as T) : null;
  } catch {
    return null;
  }
}

export function writeHomeCache(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Spazio esaurito o storage non disponibile: la cache è facoltativa
  }
}

export function clearHomeCache(): void {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage non disponibile
  }
}
