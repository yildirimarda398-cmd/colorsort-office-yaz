// StoreKit (iOS) / Play In-App Review (Android) inceleme penceresini tetikler.
// Sistem penceresinin gerçekten gösterilip gösterilmediği garanti edilmez;
// bu yüzden çağıran taraf istek hakkını bu fonksiyonu çağırmadan önce kaydeder.

import { Platform } from 'react-native';
import * as StoreReview from 'expo-store-review';

export async function requestStoreReview(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    if (await StoreReview.hasAction()) {
      await StoreReview.requestReview();
      return true;
    }
  } catch (e) {
    console.warn('[review] inceleme penceresi açılamadı:', e);
  }
  return false;
}
