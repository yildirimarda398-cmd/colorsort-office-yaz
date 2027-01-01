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
  // 1.1.2 çekirdek akış: Anında Tekrar / Ramak Kala / Kombo & Seri
  instantRetry: { tr: 'Anında Tekrar', en: 'Instant Retry' },
  instantRetrySub: { tr: 'Aynı tahta, beklemeden', en: 'Same board, no waiting' },
  replaySameBoard: { tr: 'Tekrar Oyna', en: 'Play Again' },
  attempt: { tr: 'Deneme', en: 'Attempt' },
  nearMiss: { tr: 'Ramak Kala!', en: 'So Close!' },
  remainingGoal: { tr: 'Kalan hedef', en: 'Remaining goal' },
  remainingGoalHint: {
    tr: 'Son tüpü tamamla, bölümü bitir.',
    en: 'Finish the last tube to clear the level.',
  },
  completedTubesLabel: { tr: 'Tamamlanan', en: 'Completed' },
  tubeOne: { tr: 'tüp', en: 'tube' },
  tubeMany: { tr: 'tüp', en: 'tubes' },
  unitOne: { tr: 'birim', en: 'unit' },
  unitMany: { tr: 'birim', en: 'units' },
  comboStreak: { tr: 'Seri', en: 'Streak' },
  comboScore: { tr: 'Kombo puanı', en: 'Combo score' },
  comboMaxLabel: { tr: 'En yüksek çarpan', en: 'Best multiplier' },
  streakRecovery: { tr: 'Kurtarma penceresi', en: 'Recovery window' },
  streakProtectedHint: {
    tr: 'Seri kırılmadı. Geri Al ile devam et; süre dolarsa sıfırlanır.',
    en: 'Streak is safe. Undo to continue; it resets when time runs out.',
  },
  streakRecoveryInvalidHint: {
    tr: 'Yanlış dokunuş seriyi sıfırlamadı. Seriyi Kurtar ile devam et.',
    en: 'The wrong tap did not break your streak. Save Streak to continue.',
  },
  streakWillReset: { tr: 'Süre dolarsa sıfırlanacak', en: 'Resets if time runs out' },
  streakBroken: { tr: 'Seri kırıldı', en: 'Streak broken' },
  streakResetDetail: { tr: 'Sıfırlanan', en: 'Reset' },
  streakKept: { tr: 'Seri korundu', en: 'Streak saved' },
  rescueStreak: { tr: 'Seriyi Kurtar', en: 'Save Streak' },
  undoAndSaveStreak: { tr: 'Geri Al · Seriyi Kurtar', en: 'Undo · Save Streak' },
  // 1.1.2 Faz 2: "1 Kişi Önümde" çizgisi
  oneAboveTitle: { tr: '1 Kişi Önümde', en: '1 Player Ahead' },
  oneAboveRivalLine: { tr: 'Hemen üstündeki rakip', en: 'The player just above you' },
  oneAboveGapLabel: { tr: 'Puan farkı', en: 'Points gap' },
  oneAboveNeedToPass: { tr: 'Geçmek için', en: 'To pass' },
  oneAboveYourScore: { tr: 'Senin skorun', en: 'Your score' },
  oneAboveRankLabel: { tr: 'Sıralaman', en: 'Your rank' },
  oneAbovePersonalBestTitle: {
    tr: 'Zirvedesin · kişisel en iyi çizgin',
    en: "You're on top · your personal best line",
  },
  oneAbovePersonalBestGap: { tr: 'En iyi skoruna kalan', en: 'To your personal best' },
  oneAboveRecordLine: { tr: 'Rekor çizgin', en: 'Your record line' },
  oneAboveTopHint: {
    tr: 'Üstte rakip yok; hedef kendi en iyi skorun.',
    en: 'No rival above; your goal is your own best score.',
  },
  oneAbovePoints: { tr: 'puan', en: 'points' },
  // 1.1.2 Faz 2: Günlük Seri (Wordle)
  dailyStreakTitle: { tr: 'Günlük Seri', en: 'Daily Streak' },
  dailyStreakCurrentLabel: { tr: 'Güncel seri', en: 'Current streak' },
  dailyStreakBestLabel: { tr: 'En iyi seri', en: 'Best streak' },
  dailyStreakShieldLabel: { tr: 'Koruma kalkanı', en: 'Streak shield' },
  dailyStreakDayOne: { tr: 'gün', en: 'day' },
  dailyStreakDayMany: { tr: 'gün', en: 'days' },
  dailyStreakStatusDone: {
    tr: 'Bugün tamamlandı · seri güvende',
    en: 'Completed today · streak safe',
  },
  dailyStreakStatusAtRisk: {
    tr: 'Bugün henüz tamamlanmadı · kırılma riski',
    en: 'Not completed today · at risk of breaking',
  },
  dailyStreakStatusProtected: {
    tr: 'Kalkan devrede · kaçırılan gün kurtarıldı',
    en: 'Shield active · missed day recovered',
  },
  dailyStreakWillBreak: {
    tr: 'Kalkanın yok: bugün bitmezse seri sıfırlanır',
    en: 'No shield: streak resets if today ends incomplete',
  },
  dailyStreakShieldProtects: {
    tr: 'Kalkanın var: bugün kaçırılsa bile seri korunur',
    en: 'You have a shield: streak survives even if you miss today',
  },
  dailyStreakShieldHint: {
    tr: 'Kaçırılan her gün için 1 kalkan otomatik kullanılır · her 7 günde +1 kalkan',
    en: 'A shield auto-recovers each missed day · +1 shield every 7 days',
  },
  dailyStreakStatusBroken: {
    tr: 'Seri kırıldı · en iyi serin korunuyor',
    en: 'Streak broken · your best is safe',
  },
  dailyStreakStatusIdle: {
    tr: 'Bugünkü görevi tamamla ve seriyi başlat',
    en: "Complete today's goal to start a streak",
  },
  // 1.1.2 Faz 2: Geri sayım + tek seferlik bildirimler
  livesFullCountdown: { tr: 'Canlar dolu', en: 'Lives full' },
  nextLifeTimerLabel: { tr: 'Sonraki can', en: 'Next life' },
  notifyLifeReadyTitle: { tr: 'Canın hazır!', en: 'Your life is ready!' },
  notifyLifeReadyBody: {
    tr: '1 canın yenilendi. Hemen oynamaya devam edebilirsin.',
    en: '1 life has regenerated. Jump back in!',
  },
  notifyLivesFullTitle: { tr: 'Canların doldu!', en: 'Lives full!' },
  notifyLivesFullBody: {
    tr: 'Tüm canların yenilendi. Yeni bölümlere hazırsın.',
    en: 'All your lives are full. Ready for new levels.',
  },
  notifyStreakRiskTitle: { tr: 'Seri kırılma riski!', en: 'Streak at risk!' },
  notifyStreakRiskBody: {
    tr: 'Bugünkü görevini tamamla; günlük serin sıfırlanmasın.',
    en: "Complete today's goal so your daily streak doesn't reset.",
  },
  // 1.1.2 Faz 3: Koleksiyon Yuvaları (Pokémon GO)
  collectionTitle: { tr: 'Koleksiyon', en: 'Collection' },
  collectionSub: {
    tr: 'Temalar ve rozetler · sahip olunan, kilitli önizleme ve toplam',
    en: 'Themes and badges · owned, locked preview and total',
  },
  collectionOwnedCount: { tr: 'Sahip olunan', en: 'Owned' },
  collectionLockedCount: { tr: 'Kilitli', en: 'Locked' },
  collectionTotalCount: { tr: 'Toplam', en: 'Total' },
  collectionBadgesLabel: { tr: 'Rozet', en: 'Badges' },
  collectionOwned: { tr: 'Sahipsin', en: 'Owned' },
  collectionEquipped: { tr: 'Kullanımda', en: 'Equipped' },
  collectionLocked: { tr: 'Kilitli', en: 'Locked' },
  collectionPreview: { tr: 'Önizle', en: 'Preview' },
  collectionPreviewClose: { tr: 'Önizlemeyi Kapat', en: 'Close Preview' },
  collectionPreviewNote: { tr: 'Sadece önizleme — açmak için:', en: 'Preview only — to unlock:' },
  collectionUnlockCoins: { tr: 'altın', en: 'coins' },
  collectionUnlockReward: { tr: '7. gün giriş ödülü', en: 'Day 7 login reward' },
  collectionPreviewBoardHint: { tr: 'Tema renk önizlemesi', en: 'Theme color preview' },
  // 1.1.2 Faz 3: Şeffaf Ödül / Garanti Sayacı (Genshin Impact)
  rewardBoxTitle: { tr: 'Şans Kutusu', en: 'Reward Box' },
  rewardBoxSub: {
    tr: 'Tüm oranlar açıkça gösterilir. Gizli oran yok.',
    en: 'All odds are shown openly. No hidden rates.',
  },
  rewardBoxOpenBtn: { tr: 'Kutuyu Aç', en: 'Open Box' },
  rewardBoxCost: { tr: 'Ücret', en: 'Cost' },
  rewardBoxOddsTitle: { tr: 'Ödül Oranları', en: 'Drop Rates' },
  rewardBoxRarityCommon: { tr: 'Yaygın', en: 'Common' },
  rewardBoxRarityRare: { tr: 'Nadir', en: 'Rare' },
  rewardBoxRarityGrand: { tr: 'Efsanevi', en: 'Grand' },
  rewardBoxGuaranteeTitle: { tr: 'Garanti Sayacı', en: 'Guarantee Counter' },
  rewardBoxGuaranteeProgress: { tr: 'Garantiye kalan', en: 'Until guarantee' },
  rewardBoxGuaranteeHint: {
    tr: '10. açılışta garanti nadir ödül. Nadir ödül erken çıkarsa sayaç hemen sıfırlanır.',
    en: 'Guaranteed rare reward on the 10th open. If a rare drops early, the counter resets immediately.',
  },
  rewardBoxGuaranteeNow: { tr: 'Garanti ödülü!', en: 'Guarantee reward!' },
  rewardBoxEarlyReset: {
    tr: 'Nadir ödül erken çıktı — sayaç sıfırlandı.',
    en: 'Rare reward dropped early — counter reset.',
  },
  rewardBoxWon: { tr: 'Kazandın', en: 'You won' },
  rewardBoxNotEnough: { tr: 'Yeterli altın yok', en: 'Not enough coins' },
  rewardBoxPityLabel: { tr: 'Sayaç', en: 'Counter' },
  rewardBoxTotalOpens: { tr: 'Toplam açılış', en: 'Total opens' },
  rewardBoxExpected: { tr: 'Ortalama getiri', en: 'Average return' },
  // 1.1.2 Faz 3: Kilitli Önizleme / Ödül Yolu (Clash Royale)
  loginRoadTitle: { tr: 'Giriş Ödül Yolu', en: 'Login Reward Road' },
  loginRoadNext: { tr: 'Sıradaki ödül', en: 'Next reward' },
  loginRoadClaimableNow: { tr: 'Şimdi alınabilir', en: 'Available now' },
  loginRoadClaimLater: { tr: 'Yarın açılır', en: 'Opens tomorrow' },
  loginRoadCoinsReward: { tr: 'altın', en: 'coins' },
  loginRoadLockedHint: { tr: 'Kilitli önizleme', en: 'Locked preview' },
  loginRoadProgress: { tr: 'Tamamlanan', en: 'Completed' },
  // 1.1.2 Faz 3: Gerçek Süreli Etkinlik Kartları (Fortnite)
  timedEventsTitle: { tr: 'Süreli Etkinlikler', en: 'Timed Events' },
  timedEventsSub: {
    tr: 'Gerçek zamanlı kalan süre — sahte geri sayım yok',
    en: 'Real-time remaining time — no fake countdown',
  },
  eventDailyPuzzleDesc: {
    tr: 'Günün bulmacası yerel gece yarısı yenilenir.',
    en: 'Daily puzzle resets at local midnight.',
  },
  eventWeeklyLeagueDesc: {
    tr: 'Haftalık lig pazartesi 00:00’da sona erer.',
    en: 'Weekly league ends Monday 00:00.',
  },
  timedEventEndsIn: { tr: 'Kalan süre', en: 'Time left' },
  timedEventEnded: { tr: 'Sona erdi', en: 'Ended' },
  timedEventEndsAt: { tr: 'Bitiş', en: 'Ends' },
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
    tr: 'Reklam şu an yüklenemedi. Lütfen birkaç saniye sonra tekrar dene.',
    en: 'The ad could not load right now. Please try again in a few seconds.',
  },
  adRetry: { tr: 'Reklamı Yeniden Dene', en: 'Retry Ad' },
  noMovesSubAdFailed: {
    tr: 'Reklam şu an yüklenemedi. Tekrar deneyebilir veya bölümü yeniden başlatabilirsin.',
    en: 'The ad could not load right now. You can retry or restart the level.',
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
  leagueNameNotice: {
    tr: 'Takma adın, haftalık puanın ve seviyen herkese açık lig tablosunda gösterilir. Takma ad olarak gerçek adını kullanma.',
    en: 'Your nickname, weekly score and level are shown on the public league board. Do not use your real name as a nickname.',
  },
  // UGC moderasyonu (rapor / engelle / ad değiştir)
  leagueReport: { tr: 'Bildir', en: 'Report' },
  leagueBlock: { tr: 'Engelle', en: 'Block' },
  leagueReported: { tr: 'Takma ad bildirildi. Teşekkürler.', en: 'Nickname reported. Thank you.' },
  leagueReportFailed: { tr: 'Bildirim gönderilemedi, tekrar dene.', en: 'Could not send report, try again.' },
  leagueBlocked: { tr: 'Oyuncu engellendi.', en: 'Player blocked.' },
  leagueUnblockAll: { tr: 'Engellenenleri kaldır', en: 'Unblock all' },
  leagueUnblockedAll: { tr: 'Engellenen oyuncular kaldırıldı.', en: 'Blocked players cleared.' },
  leagueChangeName: { tr: 'Adı Değiştir', en: 'Change Name' },
  leagueNameUpdated: { tr: 'Takma ad güncellendi.', en: 'Nickname updated.' },
  leagueRenameFailed: {
    tr: 'Takma ad sunucuda güncellenemedi; sonraki puanla yansır.',
    en: 'Nickname could not be updated on the server; it will apply with your next score.',
  },
  // veri silme
  deleteMyData: { tr: 'Verilerimi Sil', en: 'Delete My Data' },
  deleteDataTitle: { tr: 'Verilerini sil?', en: 'Delete your data?' },
  deleteDataConfirm: {
    tr: 'Cihazındaki tüm oyun verileri ve buluttaki lig kaydın kalıcı olarak silinecek. Bu işlem geri alınamaz.',
    en: 'All game data on your device and your cloud league record will be permanently deleted. This cannot be undone.',
  },
  deleteDataDone: { tr: 'Verileriniz silindi.', en: 'Your data has been deleted.' },
  deleteDataError: {
    tr: 'Veriler silinemedi, tekrar deneyin.',
    en: 'Could not delete data, try again.',
  },
  // mağaza
  obsidianRewardOnly: { tr: '7. gün giriş ödülü', en: 'Day 7 login reward' },
  rewardOnly: { tr: 'Ödülle', en: 'Reward only' },
  coins: { tr: 'Altın', en: 'Coins' },
  storeUnavailable: {
    tr: 'Mağaza şu an kullanılamıyor. Lütfen daha sonra tekrar deneyin.',
    en: 'The store is currently unavailable. Please try again later.',
  },
  oneTimePurchaseNote: {
    tr: 'Altın paketleri ve Reklamları Kaldır tek seferlik satın alımlardır; abonelik değildir. Ödemeler Apple App Store üzerinden alınır; iade ve iptal talepleri App Store kurallarına tabidir.',
    en: 'Coin packs and Remove Ads are one-time purchases, not subscriptions. Payments are processed by the Apple App Store; refunds and cancellations follow App Store rules.',
  },
  privacyBody: {
    tr: 'Son Güncelleme: Aralık 2026\n\nColor Sort Pro; oyun ilerlemenizi, altın bakiyenizi, temalarınızı, dil ve ses tercihlerinizi, günlük hatırlatma ayarınızı ve cihazda tutulan yerel kullanım sayaçlarını (ilk açılış, bölüm bitirme, paylaşım, ertesi gün dönüş gibi olaylar) yalnızca cihazınızda (AsyncStorage) saklar; bu yerel veriler hiçbir sunucuya gönderilmez.\n\nCanlı haftalık lige katıldığınızda (takma ad seçip puan gönderdiğinizde) takma adınız, haftalık puanınız, seviyeniz, hafta anahtarı ve cihazınıza atanmış anonim kullanıcı kimliğinizden türetilen bir kimlik Supabase üzerindeki herkese açık league_entries tablosunda saklanır ve diğer oyuncular tarafından görüntülenir. Ülke kodu tercihiniz yalnızca cihazınızda kalır; sunucuya gönderilmez. Takma adlar cihazda ve sunucuda küfür/hakaret filtresi ile karakter ve uzunluk kurallarından geçirilir. Uygunsuz bulunan takma adlar diğer kullanıcılar tarafından bildirilebilir; birkaç bağımsız bildirimden sonra kayıt listede gizlenir.\n\nReklamlı sürümlerde Google AdMob ödüllü ve geçiş reklamları yalnızca kişiselleştirilmemiş (non-personalized) olarak gösterilir; bu sürümde kullanıcı takibi yapılmaz, ATT izni istenmez ve cihaz reklam kimliği (IDFA) kullanılmaz. Uygulama içi satın almalar (altın paketleri, Reklamları Kaldır) Apple App Store veya Google Play üzerinden işlenir; ödeme bilgileriniz bize ulaşmaz. Abonelik satılmamaktadır.\n\nGünlük hatırlatma bildirimleri cihazınızda yerel olarak zamanlanır; bildirim içeriği ve zamanlaması hiçbir sunucuya gönderilmez ve Ayarlar\'dan kapatılabilir.\n\nSupabase sunucuları ve üçüncü taraf hizmet sağlayıcıları (Google AdMob, Apple, Google Play) yurt dışında bulunabileceğinden verileriniz yurt dışına aktarılabilir; aktarım yalnızca hizmetin sunulması için gerekli asgari verilerle sınırlıdır.\n\nVerileriniz, hesabınızı/profilinizi silene veya uygulamayı kaldırana kadar saklanır. Ayarlar/Mağaza ekranındaki "Verilerimi Sil" butonu (onay penceresiyle) Supabase\'deki lig kaydınızı ve cihazdaki tüm yerel oyun verilerinizi (ilerleme, altın, temalar, ayarlar ve yerel kullanım sayaçları) kalıcı olarak siler; uygulamayı kaldırmak yalnızca cihazdaki verileri siler, lig kaydınız için uygulama içi silmeyi kullanın veya bize e-posta yazın. 13 yaşın altındaki çocuklardan bilerek kişisel veri toplanmaz.\n\nİletişim: iletisim.colorsortpro@gmail.com',
    en: 'Last Updated: December 2026\n\nColor Sort Pro stores your game progress, coin balance, themes, language and sound preferences, daily reminder setting and device-only usage counters (such as first open, level completion, sharing and next-day return events) locally on your device (AsyncStorage); this local data is never sent to any server.\n\nWhen you join the live weekly league (choose a nickname and submit a score), your nickname, weekly score, level, week key and an identifier derived from the anonymous user ID assigned to your device are stored in the public league_entries table on Supabase and are visible to other players. Your country preference stays on your device only and is not sent to the server. Nicknames pass through profanity and character/length filters on the device and on the server. Objectionable nicknames can be reported by other users; after several independent reports the entry is hidden from the board.\n\nAd-supported builds show rewarded and interstitial ads via Google AdMob in non-personalized mode only; this build does not track users, does not request ATT permission and does not use the device advertising identifier (IDFA). In-app purchases (coin packs, Remove Ads) are processed through the Apple App Store or Google Play; your payment details never reach us. No subscriptions are sold.\n\nDaily reminder notifications are scheduled locally on your device; their content and timing are never sent to any server and they can be turned off in Settings.\n\nSupabase servers and third-party providers (Google AdMob, Apple, Google Play) may be located outside your country, so your data may be transferred abroad, limited to the minimum necessary to provide the service.\n\nData is retained until you delete your profile/account or uninstall the app. The "Delete My Data" button (with a confirmation dialog) on the Shop/Settings screen permanently deletes your Supabase league record and all local game data on the device (progress, coins, themes, settings and local usage counters). Uninstalling the app removes device data only; use the in-app delete option or email us to remove your league record. We do not knowingly collect personal data from children under 13.\n\nContact: iletisim.colorsortpro@gmail.com',
  },
  kvkkBody: {
    tr: 'Son Güncelleme: Aralık 2026\n\n6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında veri sorumlusu olarak; oyun içi ilerleme, altın, tema, ayar verileriniz ve yerel kullanım sayaçlarınız cihazınızda yerel olarak tutulur; sunucuya gönderilmez. Canlı lige katıldığınızda takma ad, haftalık puan, seviye, hafta anahtarı ve anonim kullanıcı kimliğinden türetilen kimlik Supabase (league_entries tablosu) üzerinde herkese açık olarak işlenir. Ülke kodu tercihiniz yalnızca cihazınızda kalır. Hukuki sebep, hizmetin ifası ve meşru menfaattir.\n\nGoogle AdMob (ödüllü/geçiş reklamları yalnızca kişiselleştirilmemiş; takip/IDFA yok), Apple App Store / Google Play (satın alma ve faturalandırma) ile Supabase (lig tablosu) hizmet sağlayıcıları veri işleyen olarak sınırlı teknik veriyi işler. Bu sağlayıcıların sunucuları yurt dışında olabileceğinden KVKK m.9 kapsamında verileriniz yurt dışına aktarılabilir; aktarım asgari veriyle sınırlıdır.\n\nGünlük hatırlatma bildirimleri cihazınızda yerel olarak çalışır, sunucuya veri gönderilmez.\n\nVerileriniz, silme talebinize veya uygulamanın kaldırılmasına kadar saklanır. Mağaza/Ayarlar ekranındaki "Verilerimi Sil" butonu (onay penceresiyle) Supabase\'deki lig kaydınızı ve cihazınızdaki tüm yerel verilerinizi kalıcı olarak siler. KVKK m.11 kapsamında erişme, düzeltme, silme, işlemeye itiraz ve aktarım hakkında bilgi alma haklarına sahipsiniz.\n\nBaşvuru ve İletişim: iletisim.colorsortpro@gmail.com',
    en: 'Last Updated: December 2026\n\nUnder Turkish Law No. 6698 (KVKK), we store game progress, gold, themes, settings and local usage counters locally on your device; they are not sent to any server. When you join the live league, your nickname, weekly score, level, week key and an identifier derived from your anonymous user ID are processed publicly on Supabase (league_entries table). Your country preference stays on your device only. Legal bases are performance of the service and legitimate interest.\n\nGoogle AdMob (rewarded/interstitial ads, non-personalized only; no tracking/IDFA), Apple App Store / Google Play (purchases and billing) and Supabase (league table) process limited technical data as data processors. Their servers may be outside Turkey, so data may be transferred abroad under KVKK Art. 9, limited to the minimum necessary.\n\nDaily reminder notifications run locally on your device and send no data to a server.\n\nData is retained until you request deletion or uninstall the app. The "Delete My Data" button (with a confirmation dialog) on the Shop/Settings screen permanently deletes your Supabase league record and all local data on the device. Under KVKK Art. 11 you have rights to access, rectify, erase, object to processing and learn about transfers.\n\nContact: iletisim.colorsortpro@gmail.com',
  },
  termsBody: {
    tr: 'Son Güncelleme: Aralık 2026\n\nColor Sort Pro içindeki altın, temalar ve diğer sanal öğeler yalnızca uygulama içinde kullanım içindir; gerçek paraya çevrilemez ve devredilemez.\n\nAltın paketleri ve Reklamları Kaldır tek seferlik satın alımlardır; abonelik satılmaz. Uygulama içi satın almalar doğrudan Apple App Store veya Google Play üzerinden işlenir; ödeme, iptal ve iade talepleri ilgili mağazanın kendi koşullarına tabidir.\n\nUygulama üzerinde hile, tersine mühendislik veya otomatikleştirilmiş avantaj sağlama yasaktır; bu tür durumlarda sanal bakiyeler sıfırlanabilir.\n\nİletişim: iletisim.colorsortpro@gmail.com',
    en: 'Last Updated: December 2026\n\nGold, themes, and other virtual items in Color Sort Pro are for in-app use only and cannot be exchanged for real money or transferred.\n\nCoin packs and Remove Ads are one-time purchases; no subscriptions are sold. In-app purchases are processed directly through the Apple App Store or Google Play. Payments, cancellations, and refund requests are subject to the respective store\'s policies.\n\nCheating, reverse engineering, or automated advantage is prohibited and may result in the forfeiture of virtual balances.\n\nContact: iletisim.colorsortpro@gmail.com',
  },
};

export function t(lang: Lang | undefined | null, key: string): string {
  const entry = STR[key];
  if (!entry) return key;
  // Dil bağlamdan gelmediyse (undefined) boş metin göstermek yerine Türkçeye düş.
  const l: Lang = lang === 'en' ? 'en' : 'tr';
  return entry[l] ?? entry.tr;
}