// Lig RPC'leri için cihaz başına rastgele yetki token'ı (hafif IDOR koruması).
// Saf yardımcılar; platform bağımlılığı yoktur. Sunucu yalnızca SHA-256 özetini tutar.

export const LEAGUE_TOKEN_RE = /^[0-9a-f]{64}$/;

export function isValidLeagueToken(value: unknown): value is string {
  return typeof value === 'string' && LEAGUE_TOKEN_RE.test(value);
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * 32 baytlık (64 hex karakter) rastgele token üretir.
 * crypto.getRandomValues varsa kullanılır; yoksa Math.random yedeğine düşer.
 */
export function generateLeagueToken(fill?: (bytes: Uint8Array) => void): string {
  const bytes = new Uint8Array(32);
  if (fill) {
    fill(bytes);
  } else {
    const c = (globalThis as { crypto?: { getRandomValues?: (b: Uint8Array) => Uint8Array } }).crypto;
    if (c && typeof c.getRandomValues === 'function') {
      c.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}
