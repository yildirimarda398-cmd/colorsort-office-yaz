export type Lang = 'tr' | 'en';

type Dict = Record<string, { tr: string; en: string }>;

export const STR: Dict = {
  appTitle: { tr: 'Color Sort Pro', en: 'Color Sort Pro' },
  level: { tr: 'Bölüm', en: 'Level' },
  dayStreak: { tr: 'Gün', en: 'Day' },
  // jokers
  undo: { tr: 'Geri Al', en: 'Undo' },
  shuffle: { tr: 'Karıştır', en: 'Shuffle' },
  addTube: { tr: '+1 Tüp', en: '+1 Tube' },
  hardMode: { tr: 'Zor Mod', en: 'Hard Mode' },
  // tabs
  rewards: { tr: 'Ödüller', en: 'Rewards' },
  quests: { tr: 'Görevler', en: 'Quests' },
  league: { tr: 'Lig', en: 'League' },
  levels: { tr: 'Bölümler', en: 'Levels' },
  levelMapSub: { tr: 'Tamamlanan, aktif ve kilitli bölümler', en: 'Completed, active and locked levels' },
  levelCompleted: { tr: 'Tamamlanan', en: 'Completed' },
  levelActive: { tr: 'Aktif', en: 'Active' },
  levelLocked: { tr: 'Kilitli', en: 'Locked' },
  shop: { tr: 'Mağaza', en: 'Shop' },
  // rewards sheet
  dailyLogin: { tr: '7 Günlük Giriş Ödülü', en: '7-Day Login Reward' },
  dailyLoginSub: { tr: 'Her gün gel, seri ödülünü al. 7. günde Obsidyen teması!', en: 'Come each day for streak rewards. Day 7: Obsidian theme!' },
  claim: { tr: 'Ödülü Al', en: 'Claim' },
  claimed: { tr: 'Alındı', en: 'Claimed' },
  tomorrow: { tr: 'Yarın', en: 'Tomorrow' },
  dailyReward: { tr: 'Günün Zor Bölümü', en: 'Daily Hard Level' },
  dailyRewardSub: { tr: 'Günlük özel bulmaca. Tek şans, büyük ödül.', en: 'Daily special puzzle. One shot, big reward.' },
  playDaily: { tr: 'Zor Bölümü Oyna', en: 'Play Hard Level' },
  dailyDone: { tr: 'Bugün tamamdır', en: 'Done for today' },
  // günün bulmacası
  dailyPuzzle: { tr: 'Günün Bulmacası', en: 'Daily Puzzle' },
  dailyPuzzleSub: {
    tr: 'Herkes için aynı bulmaca, her gün yerel tarihe göre yenilenir.',
    en: 'The same puzzle for everyone, refreshed daily by your local date.',
  },
  playDailyPuzzle: { tr: 'Günün Bulmacasını Oyna', en: 'Play Daily Puzzle' },
  dailyPuzzleDone: { tr: 'Bugün çözüldü', en: 'Solved today' },
  dailyPuzzleComplete: { tr: 'Günün Bulmacası Tamam!', en: 'Daily Puzzle Complete!' },
  themeUnlocked: { tr: 'Obsidyen teması açıldı!', en: 'Obsidian theme unlocked!' },
  // quests
  dailyQuests: { tr: 'Günlük Görevler', en: 'Daily Quests' },
  dailyQuestsSub: { tr: 'Her gün gece yarısında yenilenir.', en: 'Refreshes at midnight every day.' },
  quest1: { tr: '3 bölüm geç', en: 'Complete 3 levels' },
  quest2: { tr: '1 joker kullan', en: 'Use 1 power-up' },
  quest3: { tr: 'Geri almadan 1 bölüm bitir', en: 'Finish 1 level without undo' },
  collect: { tr: 'Topla', en: 'Collect' },
  // league
  weeklyLeague: { tr: 'Haftalık Lig', en: 'Weekly League' },
  bronze: { tr: 'Bronz', en: 'Bronze' },
  silver: { tr: 'Gümüş', en: 'Silver' },
  gold: { tr: 'Altın', en: 'Gold' },
  diamond: { tr: 'Elmas', en: 'Diamond' },
  promotion: { tr: 'Yükseliş bölgesi', en: 'Promotion zone' },
  demotion: { tr: 'Düşüş bölgesi', en: 'Demotion zone' },
  you: { tr: 'Sen', en: 'You' },
  cups: { tr: 'kupa', en: 'cups' },
  points: { tr: 'puan', en: 'points' },
  seasonEnds: { tr: 'Sezon hafta sonunda biter', en: 'Season ends Sunday night' },
  // shop
  removeAds: { tr: 'Reklamları Kaldır', en: 'Remove Ads' },
  removeAdsDesc: { tr: 'Tüm reklam pencereleri kalıcı olarak kalkar.', en: 'All ad break windows removed permanently.' },
  buy: { tr: 'Satın Al', en: 'Buy' },
  owned: { tr: 'Sahipsin', en: 'Owned' },
  coinPacks: { tr: 'Altın Paketleri', en: 'Coin Packs' },
  themes: { tr: 'Temalar', en: 'Themes' },
  themeLockedBuyToUnlock: { tr: 'Mağazadan satın al', en: 'Buy in shop' },
  equipped: { tr: 'Kullanımda', en: 'Equipped' },
  equip: { tr: 'Kullan', en: 'Equip' },
  // theme names
  themeNight: { tr: 'Gece', en: 'Night' },
  themeMarble: { tr: 'Mermer', en: 'Marble' },
  themeCopper: { tr: 'Bakır', en: 'Copper' },
  themeObsidian: { tr: 'Obsidyen', en: 'Obsidian' },
  // legal
  legal: { tr: 'Yasal', en: 'Legal' },
  legalAndPrivacy: { tr: 'Yasal ve Gizlilik', en: 'Legal & Privacy' },
  tabPrivacy: { tr: 'Gizlilik', en: 'Privacy' },
  tabKvkk: { tr: 'KVKK', en: 'KVKK' },
  tabTerms: { tr: 'Koşullar', en: 'Terms' },
  // popups
  notEnoughCoins: { tr: 'Altın yetersiz', en: 'Not enough gold' },
  watchAd: { tr: 'Reklam İzle', en: 'Watch Ad' },
  continueTube: { tr: 'Devam Et · +1 Tüp', en: 'Continue · +1 Tube' },
  continueWithAdTube: { tr: 'Reklam İzle (+1 Tüp)', en: 'Watch Ad (+1 Tube)' },
  continueTubeFree: { tr: 'Devam Et · +1 Tüp (Ücretsiz)', en: 'Continue · +1 Tube (Free)' },
  adLoading: { tr: 'Reklam Yükleniyor...', en: 'Loading ad...' },
  // Kaybettin modalı açıklaması: buton metniyle aynı durumu anlatır (çelişki olmasın).
  noMovesSub: {
    tr: 'Geçerli hamle kalmadı. Devam etmek için bir yol seç.',
    en: 'No valid moves left. Choose a way to continue.',
  },
  noMovesSubAd: {
    tr: 'Geçerli hamle kalmadı. Reklam izleyerek +1 tüp kazanabilirsin.',
    en: 'No valid moves left. Watch an ad to gain +1 tube.',
  },
  noMovesSubAdLoading: {
    tr: 'Geçerli hamle kalmadı. Reklam hazırlanıyor; bu arada yeniden başlatabilir veya kapatabilirsin.',
    en: 'No valid moves left. Preparing the ad; meanwhile you can restart or close.',
  },
  restartLevel: { tr: 'Yeniden Başlat', en: 'Restart' },
  restartLevelFree: {
    tr: 'Bölümü Yeniden Başlat (Ücretsiz)',
    en: 'Restart Level (Free)',
  },
  // ayarlar
  settings: { tr: 'Ayarlar', en: 'Settings' },
  soundEffects: { tr: 'Ses Efektleri', en: 'Sound Effects' },
  dailyReminder: { tr: 'Günlük Hatırlatma', en: 'Daily Reminder' },
  dailyReminderTitle: { tr: 'Günün Bulmacası', en: 'Daily Puzzle' },
  dailyReminderBody: {
    tr: 'Bugünün bulmacası seni bekliyor!',
    en: "Today's puzzle is waiting for you!",
  },
  dailyReminderDenied: {
    tr: 'Bildirim izni verilmedi. İzin vermek için cihaz ayarlarından bildirimlere izin ver.',
    en: 'Notification permission was not granted. Allow notifications in device settings to enable it.',
  },
  soundOn: { tr: 'Açık', en: 'On' },
  soundOff: { tr: 'Kapalı', en: 'Off' },
  soundEngineError: { tr: 'Ses motoru hatası', en: 'Sound engine error' },
  adPlaying: { tr: 'Reklam İzleniyor...', en: 'Playing ad...' },
  adReward: { tr: 'Ödül kazanıldı', en: 'Reward earned' },
  refillWithCoins: { tr: 'Altınla Doldur', en: 'Refill with Gold' },
  fullLives: { tr: 'Canların tam', en: 'Lives are full' },
  nextLifeIn: { tr: 'Sonraki can', en: 'Next life in' },
  // win modal
  levelComplete: { tr: 'Bölüm Tamam!', en: 'Level Complete!' },
  reward: { tr: 'Ödül', en: 'Reward' },
  doubleWithAd: { tr: 'Reklam İzle 2x Altın', en: 'Watch Ad for 2x Gold' },
  nextLevel: { tr: 'Sonraki Bölüm', en: 'Next Level' },
  shareResult: { tr: 'Sonucu Paylaş', en: 'Share Result' },
  shareCopied: { tr: 'Sonuç kopyalandı', en: 'Result copied' },
  // lives modal
  lives: { tr: 'Canlar', en: 'Lives' },
  outOfLives: { tr: 'Canın kalmadı. Bekle veya doldur.', en: 'Out of lives. Wait or refill.' },
  // misc
  close: { tr: 'Kapat', en: 'Close' },
  cancel: { tr: 'İptal', en: 'Cancel' },
  ok: { tr: 'Tamam', en: 'OK' },
  noUndoUsed: { tr: 'Geri almadan', en: 'No undo' },
  purchased: { tr: 'Satın alındı', en: 'Purchase complete' },
  simPurchase: { tr: 'Simüle edilmiş satın alma', en: 'Simulated purchase' },
  seasonRank: { tr: 'Sıralaman', en: 'Your rank' },
  // reklam fallback
  adFallbackReward: {
    tr: 'Reklam şu an yüklenemedi, lütfen tekrar dene.',
    en: 'The ad could not load right now, please try again.',
  },
  adClosedEarly: {
    tr: 'Ödül için reklamı sonuna kadar izlemelisin.',
    en: 'Watch the ad to the end to get the reward.',
  },
  // lig (yerel mod / bağlantı hataları)
  leagueSoon: { tr: 'Çevrimiçi lig yakında', en: 'Online league coming soon' },
  leagueLocalNote: {
    tr: 'Sıralama şimdilik yalnızca bu cihazda tutuluyor. Haftalık puanın aşağıda.',
    en: 'Ranking is currently stored on this device only. Your weekly score is below.',
  },
  leagueOfflineStatus: {
    tr: 'Bağlantı kurulamadı · yalnızca senin puanın gösteriliyor',
    en: 'Could not connect · showing only your score',
  },
  leagueRetry: { tr: 'Tekrar Dene', en: 'Try Again' },
  leagueLiveNote: {
    tr: 'Canlı sıralama • 20 saniyede bir yenilenir',
    en: 'Live ranking • refreshes every 20 seconds',
  },
  leagueLiveEmpty: {
    tr: 'Bu hafta henüz kimse yok. İlk sen ol!',
    en: 'Nobody is on the board this week yet. Be the first!',
  },
  // mağaza
  obsidianRewardOnly: { tr: '7. gün giriş ödülü', en: 'Day 7 login reward' },
  rewardOnly: { tr: 'Ödülle', en: 'Reward only' },
  privacyBody: {
    tr: 'Son Güncelleme: Aralık 2026\n\nColor Sort Pro; oyun ilerlemenizi, altın bakiyenizi, temalarınızı ve dil tercihinizi cihazınızda yerel olarak (AsyncStorage) saklar. Liderlik tablosuna katıldığınızda takma adınız, ülke kodunuz, haftalık puanınız ve cihazınıza atanmış anonim kullanıcı kimliğiniz Supabase (leaderboard_weekly tablosu) üzerinde saklanır. Takma adlar küfür/hakaret filtresinden geçirilir.\n\nReklamlı sürümlerde Google AdMob ödüllü ve geçiş reklamları yalnızca kişiselleştirilmemiş (non-personalized) olarak gösterilir; bu sürümde kullanıcı takibi yapılmaz, ATT izni istenmez ve cihaz reklam kimliği (IDFA) kullanılmaz. Uygulama içi satın alma ve abonelikler RevenueCat ve Apple/Google IAP üzerinden işlenir; ödeme bilgileriniz bize ulaşmaz, satın alma durumu RevenueCat tarafından doğrulanır.\n\nSupabase sunucuları ve üçüncü taraf servis sağlayıcıları (Google, Apple, RevenueCat) yurt dışında bulunabileceğinden verileriniz yurt dışına aktarılabilir; aktarım yalnızca hizmetin sunulması için gerekli asgari verilerle sınırlıdır.\n\nVerileriniz, hesabınızı/profilinizi silene veya uygulamayı kaldırana kadar saklanır. Ayarlar/Mağaza ekranındaki "Verilerimi Sil" butonu ile Supabase liderlik kaydınızı ve cihazdaki tüm yerel oyun verilerinizi kalıcı olarak silebilirsiniz. 13 yaşın altındaki çocuklardan bilerek kişisel veri toplanmaz.\n\nİletişim: iletisim.colorsortpro@gmail.com',
    en: 'Last Updated: December 2026\n\nColor Sort Pro stores your game progress, coin balance, themes, and language preference locally on your device (AsyncStorage). When you join the leaderboard, your nickname, country code, weekly score and an anonymous user identifier assigned to your device are stored on Supabase (leaderboard_weekly table). Nicknames pass through a profanity filter.\n\nAd-supported builds show rewarded and interstitial ads via Google AdMob in non-personalized mode only; this build does not track users, does not request ATT permission and does not use the device advertising identifier (IDFA). In-app purchases and subscriptions are processed through RevenueCat and Apple/Google IAP; your payment details never reach us and purchase status is verified by RevenueCat.\n\nSupabase servers and third-party providers (Google, Apple, RevenueCat) may be located outside your country, so your data may be transferred abroad, limited to the minimum necessary to provide the service.\n\nData is retained until you delete your profile/account or uninstall the app. The "Delete My Data" button on the Shop/Settings screen permanently deletes your Supabase leaderboard record and all local game data. We do not knowingly collect personal data from children under 13.\n\nContact: iletisim.colorsortpro@gmail.com',
  },
  kvkkBody: {
    tr: 'Son Güncelleme: Aralık 2026\n\n6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında veri sorumlusu olarak; oyun içi ilerleme, altın ve tema verileriniz cihazınızda yerel olarak tutulur. Liderlik için takma ad, ülke kodu, haftalık puan ve anonim kullanıcı kimliği Supabase (leaderboard_weekly) üzerinde işlenir. Hukuki sebep, hizmetin ifası ve meşru menfaattir.\n\nGoogle AdMob (ödüllü/geçiş reklamları yalnızca kişiselleştirilmemiş; takip/IDFA yok), RevenueCat ve Apple/Google IAP (satın alma doğrulaması) ile Supabase (liderlik tablosu) hizmet sağlayıcıları veri işleyen olarak sınırlı teknik veriyi işler. Bu sağlayıcıların sunucuları yurt dışında olabileceğinden KVKK m.9 kapsamında verileriniz yurt dışına aktarılabilir; aktarım asgari veriyle sınırlıdır.\n\nVerileriniz, silme talebinize veya uygulamanın kaldırılmasına kadar saklanır. Mağaza/Ayarlar ekranındaki "Verilerimi Sil" butonu ile Supabase liderlik kaydınızı ve yerel verilerinizi silebilirsiniz. KVKK m.11 kapsamında erişme, düzeltme, silme, işlemeye itiraz ve aktarım hakkında bilgi alma haklarına sahipsiniz.\n\nBaşvuru ve İletişim: iletisim.colorsortpro@gmail.com',
    en: 'Last Updated: December 2026\n\nUnder Turkish Law No. 6698 (KVKK), we store game progress, gold and theme data locally on your device. For the leaderboard, nickname, country code, weekly score and an anonymous user identifier are processed on Supabase (leaderboard_weekly). Legal bases are performance of the service and legitimate interest.\n\nGoogle AdMob (rewarded/interstitial ads, non-personalized only; no tracking/IDFA), RevenueCat and Apple/Google IAP (purchase verification) and Supabase (leaderboard) process limited technical data as data processors. Their servers may be outside Turkey, so data may be transferred abroad under KVKK Art. 9, limited to the minimum necessary.\n\nData is retained until you request deletion or uninstall the app. The "Delete My Data" button on the Shop/Settings screen deletes your Supabase leaderboard record and local data. Under KVKK Art. 11 you have rights to access, rectify, erase, object to processing and learn about transfers.\n\nContact: iletisim.colorsortpro@gmail.com',
  },
  termsBody: {
    tr: 'Son Güncelleme: Aralık 2026\n\nColor Sort Pro içindeki altın, temalar ve diğer sanal öğeler yalnızca uygulama içinde kullanım içindir; gerçek paraya çevrilemez ve devredilemez.\n\nUygulama içi satın almalar doğrudan Apple App Store veya Google Play üzerinden işlenir. Ödeme, iptal ve iade talepleri ilgili mağazanın kendi koşullarına tabidir.\n\nUygulama üzerinde hile, tersine mühendislik veya otomatikleştirilmiş avantaj sağlama yasaktır; bu tür durumlarda sanal bakiyeler sıfırlanabilir.\n\nİletişim: iletisim.colorsortpro@gmail.com',
    en: 'Last Updated: December 2026\n\nGold, themes, and other virtual items in Color Sort Pro are for in-app use only and cannot be exchanged for real money or transferred.\n\nIn-app purchases are processed directly through the Apple App Store or Google Play. Payments, cancellations, and refund requests are subject to the respective store\'s policies.\n\nCheating, reverse engineering, or automated advantage is prohibited and may result in the forfeiture of virtual balances.\n\nContact: iletisim.colorsortpro@gmail.com',
  },
};

export function t(lang: Lang | undefined | null, key: string): string {
  const entry = STR[key];
  if (!entry) return key;
  // Dil bağlamdan gelmediyse (undefined) boş metin göstermek yerine Türkçeye düş.
  const l: Lang = lang === 'en' ? 'en' : 'tr';
  return entry[l] ?? entry.tr;
}