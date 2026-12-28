// Sistem paylaşım penceresi (iOS/Android: yerleşik Share API).
// Web'de Web Share API, yoksa panoya kopyalama yedeği kullanılır.

import { Platform, Share } from 'react-native';

export type ShareOutcome = 'shared' | 'dismissed' | 'copied' | 'unavailable';

export async function shareText(text: string): Promise<ShareOutcome> {
  if (Platform.OS === 'web') {
    const nav = (typeof navigator !== 'undefined' ? navigator : null) as
      | (Navigator & { share?: (data: { text: string }) => Promise<void> })
      | null;
    try {
      if (nav?.share) {
        await nav.share({ text });
        return 'shared';
      }
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(text);
        return 'copied';
      }
    } catch (e: unknown) {
      // Kullanıcı paylaşım penceresini iptal ettiyse hata sayılmaz.
      if ((e as { name?: string } | null)?.name === 'AbortError') return 'dismissed';
      console.warn('[share] web paylaşım hatası:', e);
    }
    return 'unavailable';
  }

  try {
    const res = await Share.share({ message: text });
    return res.action === Share.dismissedAction ? 'dismissed' : 'shared';
  } catch (e) {
    console.warn('[share] paylaşım hatası:', e);
    return 'unavailable';
  }
}
