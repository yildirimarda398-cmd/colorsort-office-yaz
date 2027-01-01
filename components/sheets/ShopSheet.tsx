import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, Modal, Platform } from 'react-native';
import { useGame } from '../../game/GameContext';
import { t } from '../../game/i18n';
import { getTheme } from '../../game/themes';
import { THEMES } from '../../game/themes';
import { IAP_PACKS, ENABLE_IAP_AND_ADS, REMOVE_ADS_PRODUCT_ID, getRemoveAdsPrice } from '../../game/adService';
import type { IapPack } from '../../game/adService';
import { canUseMockStore, getProductPrices, purchaseProduct, purchaseRemoveAds, restorePurchases } from '../../game/subscriptionService';
import { getProfile, clearProfile } from '../../game/profile';
import { deleteLeaderboardProfile, deleteLeagueEntry } from '../../game/leaderboardService';
import { getSoundDiagnostics } from '../../game/soundService';
import { requestNotificationPermission } from '../../game/notifications';
import { isLocalNotificationSupported } from '../../game/reminderSchedule';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function ShopSheet() {
  const {
    lang,
    themeId,
    coins,
    ownedThemes,
    obsidianUnlocked,
    removeAds,
    soundEnabled,
    notificationsEnabled,
    notifPermissionAsked,
    buyTheme,
    addCoins,
    setRemoveAds,
    setSoundEnabled,
    setNotificationsEnabled,
    markNotifPermissionAsked,
    resetProgress,
  } = useGame();
  const soundDiag = getSoundDiagnostics();
  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const [storeMsg, setStoreMsg] = useState('');
  const [storeMsgOk, setStoreMsgOk] = useState(false);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [legalTab, setLegalTab] = useState<'privacy' | 'kvkk' | 'terms' | null>(null);
  const [deleteMsg, setDeleteMsg] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [reminderMsg, setReminderMsg] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  // RevenueCat/StoreKit'ten gelen yerelleştirilmiş fiyat metinleri (varsa sabit etiketin önüne geçer).
  const [storePrices, setStorePrices] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!ENABLE_IAP_AND_ADS) return;
    let cancelled = false;
    const productIds = [...IAP_PACKS.map((p) => p.productId), REMOVE_ADS_PRODUCT_ID];
    void getProductPrices(productIds).then((prices) => {
      if (!cancelled && Object.keys(prices).length > 0) setStorePrices(prices);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const packPriceLabel = (pack: IapPack) =>
    storePrices[pack.productId] || (lang === 'en' ? pack.priceLabelEn : pack.priceLabel);
  const removeAdsPriceLabel = () => storePrices[REMOVE_ADS_PRODUCT_ID] || getRemoveAdsPrice(lang);
  // Geliştirme logu: storePrices'ın hangi ürün ID'leriyle dolduğunu ve UI'da hangi
  // alanın (mağaza priceString'i mi, fallback etiketi mi) render edildiğini gösterir.
  useEffect(() => {
    if (typeof __DEV__ === 'undefined' || !__DEV__) return;
    console.log('[shop] storePrices', JSON.stringify(storePrices));
    for (const pack of IAP_PACKS) {
      console.log(
        `[shop] ${pack.id} (+${pack.coins}) productId=${pack.productId} label=${packPriceLabel(pack)} source=${
          storePrices[pack.productId] ? 'store' : 'fallback'
        }`
      );
    }
    console.log(
      `[shop] removeAds productId=${REMOVE_ADS_PRODUCT_ID} label=${removeAdsPriceLabel()} source=${
        storePrices[REMOVE_ADS_PRODUCT_ID] ? 'store' : 'fallback'
      }`
    );
  }, [storePrices, lang]);
  // Günlük hatırlatma anahtarı: açarken gerekirse bildirim izni istenir.
  const toggleReminders = async () => {
    if (notificationsEnabled) {
      setReminderMsg('');
      setNotificationsEnabled(false);
      return;
    }
    try {
      if (!notifPermissionAsked) markNotifPermissionAsked();
      const granted = await requestNotificationPermission();
      setNotificationsEnabled(granted);
      setReminderMsg(granted ? '' : t(lang, 'dailyReminderDenied'));
    } catch (e) {
      console.warn('[notifications] ayar değiştirilemedi:', e);
      setReminderMsg(t(lang, 'dailyReminderDenied'));
    }
  };

  const deleteMyData = async () => {
    if (deleting) return;
    setConfirmDeleteOpen(false);
    setDeleting(true);
    setDeleteMsg('');
    try {
      const p = await getProfile();
      // Supabase: eski liderlik tablosu + canlı lig tablosu (league_entries) birlikte silinir.
      await Promise.all([deleteLeaderboardProfile(p.userId), deleteLeagueEntry(p.userId)]);
      await clearProfile();
      try {
        await AsyncStorage.clear();
      } catch {
        // ignore
      }
      resetProgress();
      setDeleteMsg(t(lang, 'deleteDataDone'));
    } catch (e) {
      console.warn('Veri silme hatası:', e);
      setDeleteMsg(t(lang, 'deleteDataError'));
    } finally {
      setDeleting(false);
    }
  };

  const mockAllowed = ENABLE_IAP_AND_ADS && canUseMockStore();
  // iOS/Android (dev/TestFlight dahil) her zaman true; yalnızca web'de false.
  const remindersSupported = isLocalNotificationSupported(Platform.OS);

  const setMsg = (text: string, ok = false) => {
    setStoreMsg(text);
    setStoreMsgOk(ok);
  };

  // Mock store yalnızca canUseMockStore() (dev + web veya açık test bayrağı) iken çalışır;
  // aksi halde RevenueCat gerçek satın alma akışı kullanılır.
  const buyCoins = async (pack: IapPack) => {
    if (purchasing) return;
    setMsg('');
    const addedText = lang === 'tr'
      ? `+${pack.coins} altın hesabına eklendi.`
      : `+${pack.coins} coins added.`;
    if (mockAllowed) {
      addCoins(pack.coins);
      setMsg(addedText, true);
      return;
    }
    setPurchasing(pack.id);
    try {
      const result = await purchaseProduct(pack.productId);
      if (result === 'success') {
        addCoins(pack.coins);
        setMsg(addedText, true);
      } else if (result === 'cancelled') {
        setMsg(lang === 'tr' ? 'Satın alma iptal edildi.' : 'Purchase cancelled.');
      } else if (result === 'unavailable') {
        setMsg(t(lang, 'storeUnavailable'));
      } else {
        setMsg(lang === 'tr' ? 'Satın alma tamamlanamadı. Lütfen tekrar dene.' : 'Purchase failed. Please try again.');
      }
    } finally {
      setPurchasing(null);
    }
  };

  const buyRemoveAds = async () => {
    if (removeAds || purchasing) return;
    setMsg('');
    if (mockAllowed) {
      setRemoveAds(true);
      setMsg(lang === 'tr' ? 'Reklamlar kaldırıldı.' : 'Ads removed.', true);
      return;
    }
    setPurchasing(REMOVE_ADS_PRODUCT_ID);
    try {
      const result = await purchaseRemoveAds();
      if (result === 'success') {
        setRemoveAds(true);
        setMsg(lang === 'tr' ? 'Reklamlar kaldırıldı.' : 'Ads removed.', true);
      } else if (result === 'cancelled') {
        setMsg(lang === 'tr' ? 'Satın alma iptal edildi.' : 'Purchase cancelled.');
      } else if (result === 'unavailable') {
        setMsg(t(lang, 'storeUnavailable'));
      } else if (result === 'pending') {
        setMsg(
          lang === 'tr'
            ? "Satın alma tamamlandı, hak birkaç saniye içinde aktifleşmezse Geri Yükle'ye bas."
            : "Purchase completed. If it doesn't become active within a few seconds, tap Restore Purchases."
        );
      } else {
        setMsg(lang === 'tr' ? 'Satın alma tamamlanamadı. Lütfen tekrar dene.' : 'Purchase failed. Please try again.');
      }
    } finally {
      setPurchasing(null);
    }
  };
  const handleRestorePurchases = async () => {
    if (restoring) return;
    setRestoring(true);
    setMsg('');
    try {
      const result = await restorePurchases();
      if (result === 'success') {
        setRemoveAds(true);
        setMsg(lang === 'tr' ? 'Satın alımlar geri yüklendi.' : 'Purchases restored.', true);
      } else if (result === 'error') {
        setMsg(
          lang === 'tr'
            ? 'Geri yükleme sırasında hata oluştu. Lütfen tekrar dene.'
            : 'Failed to restore purchases. Please try again.'
        );
      } else {
        setMsg(lang === 'tr' ? 'Geri yüklenecek satın alma bulunamadı.' : 'No previous purchases found to restore.');
      }
    } catch {
      setMsg(
        lang === 'tr'
          ? 'Geri yükleme sırasında hata oluştu. Lütfen tekrar dene.'
          : 'Failed to restore purchases. Please try again.'
      );
    } finally {
      setRestoring(false);
    }
  };
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.container}>
      {/* Ayarlar en üstte: küçük ekranlarda tema/satın alma listesinin altında kaybolmasın. */}
      <Text style={s.sectionTitle}>{t(lang, 'settings')}</Text>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: soundEnabled }}
        accessibilityLabel={t(lang, 'soundEffects')}
        style={[s.rowBtn, { backgroundColor: theme.panel, borderColor: theme.border }]}
        onPress={() => setSoundEnabled(!soundEnabled)}
      >
        <View style={s.rowInfo}>
          <Text style={s.rowTitle}>{t(lang, 'soundEffects')}</Text>
          <Text style={s.rowDesc}>{soundEnabled ? t(lang, 'soundOn') : t(lang, 'soundOff')}</Text>
        </View>
        <View style={[s.switchTrack, { backgroundColor: soundEnabled ? '#22C55E' : '#475569' }]}>
          <View style={[s.switchKnob, soundEnabled ? s.switchKnobOn : s.switchKnobOff]} />
        </View>
      </Pressable>
      {soundDiag.lastError ? (
        // Ses motoru hatası sessizce yutulmaz: Ayarlar'da görünür kalır (tam detay cihaz logunda).
        <Text style={s.storeMsg} numberOfLines={3}>
          {t(lang, 'soundEngineError')}: {soundDiag.lastError}
        </Text>
      ) : null}
      {remindersSupported && (
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: notificationsEnabled }}
          accessibilityLabel={t(lang, 'dailyReminder')}
          style={[s.rowBtn, { backgroundColor: theme.panel, borderColor: theme.border }]}
          onPress={() => void toggleReminders()}
        >
          <View style={s.rowInfo}>
            <Text style={s.rowTitle}>{t(lang, 'dailyReminder')}</Text>
            <Text style={s.rowDesc}>
              {notificationsEnabled ? t(lang, 'soundOn') : t(lang, 'soundOff')}
            </Text>
          </View>
          <View style={[s.switchTrack, { backgroundColor: notificationsEnabled ? '#22C55E' : '#475569' }]}>
            <View style={[s.switchKnob, notificationsEnabled ? s.switchKnobOn : s.switchKnobOff]} />
          </View>
        </Pressable>
      )}
      {reminderMsg ? (
        <Text style={s.storeMsg} numberOfLines={3}>
          {reminderMsg}
        </Text>
      ) : null}
      <View style={[s.divider, { backgroundColor: theme.border }]} />

      {ENABLE_IAP_AND_ADS && (
        <>
          <Text style={s.sectionTitle}>{t(lang, 'coinPacks')}</Text>
          <View style={s.packRow}>
            {IAP_PACKS.map((pack) => (
              <Pressable
                key={pack.id}
                disabled={purchasing !== null}
                style={[s.packCard, { backgroundColor: theme.panel, borderColor: theme.border }, purchasing === pack.id && { opacity: 0.6 }]}
                onPress={() => void buyCoins(pack)}
              >
                <Text style={s.packCoins}>+{pack.coins}</Text>
                <Text style={s.packPrice}>
                  {packPriceLabel(pack)}
                </Text>
              </Pressable>
            ))}
          </View>
          {storeMsg ? <Text style={[s.storeMsg, storeMsgOk && s.storeMsgOk]}>{storeMsg}</Text> : null}

          <View style={[s.divider, { backgroundColor: theme.border }]} />
          <Pressable
            disabled={removeAds || purchasing === REMOVE_ADS_PRODUCT_ID}
            style={[s.rowBtn, { backgroundColor: theme.panel, borderColor: theme.border }, (removeAds || purchasing === REMOVE_ADS_PRODUCT_ID) && { opacity: 0.75 }]}
            onPress={() => void buyRemoveAds()}
          >
            <View style={s.rowInfo}>
              <Text style={s.rowTitle}>{t(lang, 'removeAds')}</Text>
              <Text style={s.rowDesc}>{t(lang, 'removeAdsDesc')}</Text>
              {!removeAds ? <Text style={s.priceTag}>{removeAdsPriceLabel()}</Text> : null}
            </View>
            <View style={[s.removeAdsAction, removeAds && { backgroundColor: 'transparent' }]}>
              <Text style={[s.removeAdsActionText, removeAds && { color: '#F8FAFC' }]}>
                {removeAds ? t(lang, 'owned') : t(lang, 'buy')}
              </Text>
            </View>
          </Pressable>
          <Text style={s.purchaseNote}>{t(lang, 'oneTimePurchaseNote')}</Text>
          <Pressable
            disabled={restoring}
            style={[s.restoreBtn, { borderColor: theme.border }, restoring && { opacity: 0.5 }]}
            onPress={() => void handleRestorePurchases()}
            accessibilityRole="button"
          >
            <Text style={s.restoreBtnText}>
              {restoring
                ? lang === 'tr' ? 'Geri yükleniyor…' : 'Restoring…'
                : lang === 'tr' ? 'Satın alımları geri yükle' : 'Restore purchases'}
            </Text>
          </Pressable>

          <View style={[s.divider, { backgroundColor: theme.border }]} />
        </>
      )}
      <Text style={s.sectionTitle}>{t(lang, 'themes')}</Text>
      {THEMES.map((th) => {
        // Obsidyen satın alınamaz: yalnızca 7. gün giriş ödülüyle açılır.
        const rewardOnly = th.id === 'obsidian';
        const owned = rewardOnly
          ? obsidianUnlocked || ownedThemes.includes('obsidian')
          : th.price === 0 || ownedThemes.includes(th.id);
        const equipped = themeId === th.id;
        const canAct = !equipped && (!rewardOnly || owned);
        return (
          <View key={th.id} style={[s.rowBtn, { backgroundColor: th.panel, borderColor: equipped ? '#FACC15' : th.border }]}>
            <View style={s.rowInfo}>
              <Text style={s.rowTitle}>{t(lang, th.nameKey)}</Text>
              <Text style={s.rowDesc}>
                {owned
                  ? equipped
                    ? t(lang, 'equipped')
                    : t(lang, 'owned')
                  : rewardOnly
                  ? t(lang, 'obsidianRewardOnly')
                  : `${th.price}`}
              </Text>
            </View>
            <Pressable
              disabled={!canAct}
              style={[s.actionBtn, !canAct && { opacity: 0.4 }]}
              onPress={() => buyTheme(th.id, th.price)}
            >
              <Text style={s.actionText}>
                {equipped
                  ? t(lang, 'equipped')
                  : owned
                  ? t(lang, 'equip')
                  : rewardOnly
                  ? t(lang, 'rewardOnly')
                  : t(lang, 'buy')}
              </Text>
            </Pressable>
          </View>
        );
      })}
      <Text style={s.coinsNote}>{t(lang, 'coins')}: {coins}</Text>

      <View style={[s.divider, { backgroundColor: theme.border }]} />
      <Text style={s.sectionTitle}>{t(lang, 'legalAndPrivacy')}</Text>
      <View style={s.legalRow}>
        <Pressable
          style={[s.legalBtn, { backgroundColor: theme.panel, borderColor: theme.border }]}
          onPress={() => setLegalTab('privacy')}
        >
          <Text style={s.legalBtnText}>{t(lang, 'tabPrivacy')}</Text>
        </Pressable>
        <Pressable
          style={[s.legalBtn, { backgroundColor: theme.panel, borderColor: theme.border }]}
          onPress={() => setLegalTab('kvkk')}
        >
          <Text style={s.legalBtnText}>{t(lang, 'tabKvkk')}</Text>
        </Pressable>
        <Pressable
          style={[s.legalBtn, { backgroundColor: theme.panel, borderColor: theme.border }]}
          onPress={() => setLegalTab('terms')}
        >
          <Text style={s.legalBtnText}>{t(lang, 'tabTerms')}</Text>
        </Pressable>
      </View>
      <Pressable
        disabled={deleting}
        style={[s.deleteBtn, deleting && { opacity: 0.5 }]}
        onPress={() => setConfirmDeleteOpen(true)}
        accessibilityRole="button"
      >
        <Text style={s.deleteBtnText}>{t(lang, 'deleteMyData')}</Text>
      </Pressable>
      {deleteMsg ? <Text style={s.coinsNote}>{deleteMsg}</Text> : null}
      <View style={{ height: 40 }} />

      <Modal
        visible={confirmDeleteOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmDeleteOpen(false)}
      >
        <View style={s.modalBackdrop}>
          <View style={[s.modalCard, { backgroundColor: theme.panel, borderColor: theme.border }]}>
            <Text style={s.modalTitle}>{t(lang, 'deleteDataTitle')}</Text>
            <Text style={s.modalBody}>{t(lang, 'deleteDataConfirm')}</Text>
            <View style={s.confirmRow}>
              <Pressable
                style={[s.confirmBtn, { borderColor: theme.border }]}
                onPress={() => setConfirmDeleteOpen(false)}
                accessibilityRole="button"
              >
                <Text style={s.confirmBtnText}>{t(lang, 'cancel')}</Text>
              </Pressable>
              <Pressable
                style={[s.confirmBtn, s.confirmDeleteBtn]}
                onPress={() => void deleteMyData()}
                accessibilityRole="button"
              >
                <Text style={s.confirmDeleteBtnText}>{t(lang, 'deleteMyData')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={legalTab !== null} transparent animationType="fade" onRequestClose={() => setLegalTab(null)}>
        <View style={s.modalBackdrop}>
          <View style={[s.modalCard, { backgroundColor: theme.panel, borderColor: theme.border }]}>
            <Text style={s.modalTitle}>
              {legalTab === 'kvkk'
                ? t(lang, 'legalAndPrivacy') + ' · ' + t(lang, 'tabKvkk')
                : legalTab === 'terms'
                ? t(lang, 'tabTerms')
                : t(lang, 'tabPrivacy')}
            </Text>
            <ScrollView style={s.modalScroll}>
              <Text style={s.modalBody}>
                {t(lang, legalTab === 'kvkk' ? 'kvkkBody' : legalTab === 'terms' ? 'termsBody' : 'privacyBody')}
              </Text>
            </ScrollView>
            <Pressable style={s.actionBtn} onPress={() => setLegalTab(null)}>
              <Text style={s.actionText}>{t(lang, 'close')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28 },
  sectionTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '800', marginBottom: 10 },
  packRow: { flexDirection: 'row', gap: 8 },
  packCard: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 14, alignItems: 'center' },
  packCoins: { color: '#FACC15', fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  packPrice: { color: '#94A3B8', fontSize: 11, fontWeight: '600', marginTop: 4 },
  priceTag: { color: '#FDE047', fontSize: 13, fontWeight: '800', marginTop: 4, fontVariant: ['tabular-nums'] },
  purchaseNote: { color: '#94A3B8', fontSize: 11, lineHeight: 16, marginTop: 8 },
  restoreBtn: { marginTop: 10, borderWidth: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  restoreBtnText: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  divider: { height: 1, marginVertical: 16 },
  rowBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderRadius: 12, borderWidth: 1, padding: 14, marginBottom: 8 },
  rowInfo: { flex: 1, minWidth: 0 },
  rowTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  rowDesc: { color: '#94A3B8', fontSize: 12, marginTop: 3 },
  actionBtn: { backgroundColor: '#FACC15', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  actionText: { color: '#0B1020', fontSize: 13, fontWeight: '800' },
  // "Reklamları Kaldır" → Satın Al: parlak altın zemin + açık renk border + koyu metin
  // (kontrast ≈ 12:1) ve hafif gölge; pasif "Sahipsin" halinde border korunur, metin açık renk olur.
  removeAdsAction: {
    backgroundColor: '#FDE047',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#FEF9C3',
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  removeAdsActionText: { color: '#111827', fontSize: 14, fontWeight: '900' },
  coinsNote: { color: '#94A3B8', fontSize: 12, textAlign: 'center', marginTop: 12, fontVariant: ['tabular-nums'] },
  switchTrack: { width: 48, height: 28, borderRadius: 14, justifyContent: 'center', paddingHorizontal: 3 },
  switchKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#F8FAFC' },
  switchKnobOn: { alignSelf: 'flex-end' },
  switchKnobOff: { alignSelf: 'flex-start' },
  storeMsg: { color: '#F87171', fontSize: 12, fontWeight: '700', marginTop: 10, textAlign: 'center' },
  storeMsgOk: { color: '#4ADE80' },
  legalRow: { flexDirection: 'row', gap: 8 },
  legalBtn: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  legalBtnText: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  deleteBtn: { marginTop: 10, borderRadius: 12, paddingVertical: 11, alignItems: 'center', backgroundColor: 'rgba(239,68,68,0.14)', borderWidth: 1, borderColor: '#EF4444' },
  deleteBtnText: { color: '#EF4444', fontSize: 12, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 460, maxHeight: '80%', borderWidth: 1, borderRadius: 18, padding: 18, gap: 12 },
  modalTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  modalScroll: { maxHeight: 380 },
  modalBody: { color: '#CBD5E1', fontSize: 12, lineHeight: 18 },
  confirmRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  confirmBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  confirmBtnText: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  confirmDeleteBtn: { backgroundColor: '#EF4444', borderColor: '#EF4444' },
  confirmDeleteBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
