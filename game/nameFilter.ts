// Takma ad doğrulama ve normalizasyon yardımcıları.

export const NAME_MIN = 3;
export const NAME_MAX = 16;

const TR_MAP: Record<string, string> = {
  ı: 'i', i̇: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c',
  â: 'a', î: 'i', û: 'u',
};

const LEET_MAP: Record<string, string> = {
  '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a',
  '5': 's', '$': 's', '7': 't', '8': 'b', '9': 'g',
};

/** Benzersizlik ve küfür kontrolü için sadeleştirilmiş biçim. */
export function normalizeDisplayName(input: string): string {
  return input.trim().toLowerCase();
}

/** Türkçe karakterleri ve leet rakamlarını sadeleştirip ascii harflere indirger (tekrar sadeleştirmesi yok). */
function foldLetters(input: string): string {
  let s = input.toLowerCase();
  s = s.replace(/[ıi̇şğüöçâîû]/g, (ch) => TR_MAP[ch] ?? ch);
  s = s.replace(/[0-9!@$]/g, (ch) => LEET_MAP[ch] ?? '');
  return s.replace(/[^a-z]/g, '');
}

function fold(input: string): string {
  // Tekrarlanan harfleri sadeleştir (ör. "siiiik" -> "sik")
  return foldLetters(input).replace(/(.)\1+/g, '$1');
}

// TR/EN küfür ve hakaret kökleri (küçük harf, ascii'ye indirgenmiş halde).
// Genişletmek için listeye ekleme yeterlidir.
const BLOCKED = [
  // TR
  'amk', 'aq', 'amq', 'amina', 'aminakoy', 'aminakoyim', 'amcik', 'amcık', 'gavat', 'gavur',
  'ibne', 'oc', 'oglu', 'pic', 'pictir', 'pezevenk', 'oruspu', 'orospu', 'serefsiz', 'sürtük',
  'sik', 'siktir', 'sikerim', 'sikeyim', 'sikik', 'yavsak', 'gerizekali',
  'salak', 'aptal', 'hain', 'kahpe', 'kaltak', 'dalyarak', 'dalyarrak', 'godo', 'godoş',
  'yarr', 'yarak', 'yarrak', 'tosbik', 'bitch', 'pust', 'puşt', 'kancik', 'kancık',
  'gerizekalı', 'embesil', 'ahmak', 'budala',
  // EN
  'fuck', 'fucker', 'fucking', 'motherf', 'shit', 'bullshit', 'bitch', 'bitches', 'asshole',
  'bastard', 'dick', 'cock', 'cunt', 'pussy', 'whore', 'slut', 'nigger', 'nigga', 'faggot',
  'retard', 'rape', 'rapist', 'kys', 'stfu', 'wtf', 'porn', 'sex', 'nazi', 'hitler',
];

const EXACT_BLOCKED = new Set(['oc', 'aq', 'amq', 'pic', 'mal', 'sex', 'kys', 'wtf']);

/** Küfür köklerinin sadeleştirilmiş (ascii) ve tekilleştirilmiş listesi (sunucu SQL'iyle aynı). */
export function blockedNameRoots(): string[] {
  const set = new Set<string>();
  for (const bad of BLOCKED) {
    const norm = foldLetters(bad);
    if (norm.length >= 3) set.add(norm);
  }
  return Array.from(set);
}

/** Tam kelime olarak yasaklı ifadelerin sadeleştirilmiş listesi. */
export function exactBlockedNames(): string[] {
  return Array.from(EXACT_BLOCKED);
}

export type NameValidationResult =
  | { valid: true }
  | { valid: false; reason: 'length' | 'charset' | 'blocked' };

export function validateDisplayName(raw: string): NameValidationResult {
  const name = raw.trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX) {
    return { valid: false, reason: 'length' };
  }
  // Harf (Türkçe dahil), rakam ve alt çizgi; boşluk ve sembol yok.
  if (!/^[A-Za-z0-9_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F]+$/.test(name)) {
    return { valid: false, reason: 'charset' };
  }
  const folded = fold(name);
  if (folded.length === 0) return { valid: true };
  if (EXACT_BLOCKED.has(folded)) return { valid: false, reason: 'blocked' };
  for (const bad of BLOCKED) {
    // Kökler Türkçe karakter içerebilir; kök de aynı harf sadeleştirmesinden geçirilir.
    const normBad = foldLetters(bad);
    if (normBad.length < 3) continue;
    if (folded.includes(normBad)) return { valid: false, reason: 'blocked' };
  }
  // Alt çizgi/rakamla ayrılmış kısa varyasyonlar için tam kelime kontrolü
  const tokens = name.toLowerCase().split(/[_\W]+/).map(fold).filter(Boolean);
  for (const tok of tokens) {
    if (EXACT_BLOCKED.has(tok)) return { valid: false, reason: 'blocked' };
  }
  return { valid: true };
}

/** Liderlik tablosundaki isimlerle normalize edilmiş çakışma kontrolü. */
export function isDisplayNameTaken(raw: string, existingNames: string[]): boolean {
  const norm = normalizeDisplayName(raw);
  return existingNames.some((n) => normalizeDisplayName(n) === norm);
}
