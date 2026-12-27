# brag-plan.md — Renk Sıralama (Color Sort Pro) · v1.0 (Build 7)

## Öz
Renk Sıralama (Color Sort Pro), tüplerdeki karışık renkli sıvıları dökerek aynı renkleri tek tüpte topladığın bir bulmaca oyunu. iOS + Android (Expo/React Native), Türkçe/İngilizce, 4 tema (Gece, Mermer, Bakır, Obsidyen), jokerler (Geri Al, Karıştır, +1 Tüp), 5 can, günlük görevler, haftalık lig ve **Zor Mod**.

**Video odağı (kullanıcı talebi): Color Tube Sort + Hard Mode (Zor Mod).**

Koddan çıkan gerçek Zor Mod kuralları (`components/GameScreen.tsx`):
- `onEnterHardMode`: `generateLevel(max(12, level + 10))` + 1 ekstra boş tüp → **Bölüm 12'de Zor Mod'a basınca oyun Bölüm 22'ye fırlar** (+10 bölüm).
- Üst barda kırmızı **HARD** rozeti (`#EF4444`) belirir.
- Bölüm 12 (normal): 5 renk + 1 boş tüp = 6 tüp, temel ödül **12 puan**, geri almadan +5 → **17 puan**.
- Bölüm 22 (Zor Mod): 7 renk + 2 boş tüp = 9 tüp, temel ödül **28 puan**, geri almadan +5 → **33 puan**. Altın: 20 + 3 = 23.
- 7. gün giriş ödülü Obsidyen teması; "Günün Zor Bölümü: Günlük özel bulmaca. Tek şans, büyük ödül."

## Açı (angle)
"Zor Mod'a tek dokunuş seni 10 bölüm ileri fırlatır." Video, gerçek oyun ekranındaki bir oyuncunun Bölüm 12'yi çözmesini, sonra ⚡ Zor Mod'a basıp Bölüm 22'nin 7 rengini bitirmesini ve **33 puana** ulaşmasını gösterir. İddia koddan: aynı hamle, iki kata yakın puan (17 → 33).

## Kanca (hook, ilk 2 sn)
Uygulamanın gerçek açılış ekranı (`_layout.tsx` IntroSplash): #0B0F19 üzerinde gerçek uygulama ikonu (`assets/images/icon.png`) yayla oturur, altın "Renk Sıralama" + "Color Sort Pro" yazısı çıkar; beat 4'te kamera içinden geçip oyun tahtasına açılır.

## Öne çıkanlar
1. **Oyunu izle:** Gerçek GameScreen düzeni (Bölüm 12, 5 kalp, altın sayacı, tüpler, joker barı, alt sekmeler) — tüpe dokunma → altın çerçeveyle yükselme (-16px, 1.05x) → dökme → kapak kapanması (altın bantlı mantar) → tahta nabzı.
2. **Zor Mod'a giriş:** ⚡ Zor Mod butonuna basış → kırmızı flaş, "Bölüm 12 → 22" sayacı dönerek artar, HARD rozeti damgalanır, tahta yeniden dağıtılır, +1 tüp düşer, 7 renk gelir.
3. **Zor Mod çözümü:** 7 renkli tahta gerçek `canPour/pour` kurallarıyla (çevrimdışı çözücüyle doğrulanmış hamle listesi) çözülür; her tamamlanan tüp kapak + kıvılcım + sayaç; sonra konfeti ve "Bölüm Tamam!" modalı: 23 altın, +28 puan, geri almadan +5, **+33 puan**.

## Punchline
"33 puan. Normal bölümde 17. Aynı hamle, iki kat puan." → Outro: ikon + "Renk Sıralama / Color Sort Pro" + "Her bölüm yeni bir renk bulmacası."

## Ton
`default` (vurucu, oyuncu, temiz) + hafif rekabetçi Zor Mod enerjisi. 4–5 sahne, yumuşak geçişler, kesin kesme noktaları beat üstünde.

## Görsel kimlik (koddan birebir)
- Palet: sıvılar `LIQUID_COLORS` = #EF4444, #3B82F6, #FACC15, #22C55E, #A855F7, #EC4899, #06B6D4, #EA580C
- Gece teması: bg #0B1020, panel #131A30, border #253052, cam `rgba(255,255,255,0.08)`, cam kenarı `rgba(255,255,255,0.28)`, kapak gövdesi #334155
- Vurgu altın #FACC15, metin #F8FAFC, ikincil #94A3B8, HARD kırmızı #EF4444, başarı yeşili #22C55E
- Tüp geometrisi `Tube.tsx`: rim 8px, gövde `width × width*2.65`, alt yarıçap = width/2, 4 birim, üst sıvıda `shade(1.28)` üst kenar + menisküs, altta `shade(0.78)`, sol cam şeridi `rgba(255,255,255,0.28)` 4px, sağ ince şerit 0.14; seçili/kilitli tüp: #FACC15 kenar 2.5px, seçili: lift -16, scale 1.05; kapak: `width*0.78` genişlik, 16px, #334155, ortada #FACC15 bant.
- Yerleşim `GameScreen.tsx`: `cols = min(5, tüp sayısı)`, `tubeW = min(52, (W-44)/cols - 12)`, `tubeH = tubeW*2.65`, satır boşluğu 12, satır alt boşluğu 16.
- Tipografi: sistem fontu (Segoe UI; uygulama özel font yüklemiyor), kalın 700–800 başlıklar, `tabular-nums` sayılar.
- Ekran içeriği: gerçek `i18n.ts` metinleri (Bölüm, Geri Al, Karıştır, +1 Tüp, Zor Mod, Ödüller, Görevler, Lig, Mağaza, Bölüm Tamam!, Sonraki Bölüm, Geri almadan, puan, altın).
- Video sadeleştirmesi: `ENABLE_IAP_AND_ADS` varsayılan kapalı olduğundan kazanma modalındaki "Reklam İzle 2x Altın" butonu gösterilmez (koddaki varsayılan build ile aynı). Para birimi/puan gibi kişisel veri yok; tüm sayılar oyunun kendi sabitleri.
- Görsel üretim: gerçek `Tube.tsx` stil matematiği ve `screenshots-generator.html` çizim geleneği birebir HTML Canvas'a taşınır (Expo web export'u native modüller yüzünden riskli; uygulama koduna dokunulmaz). Gerçek ikon `assets/images/icon.png`, gerçek sesler `assets/sounds/{tap,pour,win}.mp3` kullanılır.

## Format & zamanlama
1920×1080, 30 fps, **20.0 sn = 600 kare**. Müzik **120 BPM** → 1 beat = 0.5 sn, 40 beat = 10 bar. Tüm kesmeler beat üstünde.

## Storyboard (toplam 20.0 sn)

| # | Sahne | Süre | Beat | Ne görünür | Ekrandaki yazı (okunur, yerleşik kalma süresi) |
|---|---|---|---|---|---|
| 1 | Splash kancası | 0.0–2.0 | 0–4 | #0B0F19; gerçek ikon yayla oturur (0.05), altın "Renk Sıralama" (0.35), "Color Sort Pro" (0.55); 1.75–2.0 zoom-through | Renk Sıralama / Color Sort Pro (1.3 sn) |
| 2 | Tanışma + oyna | 2.0–5.5 | 4–11 | Sağda telefon (gerçek GameScreen, Bölüm 12: 5 renk + 1 boş tüp) sahneden kayar (2.0–2.45); solda başlık. Beat 5, 6, 7, 8, 9, 10'da 3 hamle: dokun → yükselt → dök → kapak + sayaç 1/5, 2/5, 3/5 | "COLOR SORT PRO" / **Renk Sıralama** (2.05→5.3, 3.25 sn) / "Renkleri tüplere ayır, bölümü tamamla." (2.35→5.3, 2.95 sn) / canlı "Tamamlanan 3/5" |
| 3 | Zor Mod'a bas | 5.5–9.5 | 11–19 | Telefon kalır; işaretçi ⚡ Zor Mod'a gider, beat 12'de basar: kırmızı dalga, "Bölüm 12 → 22" sayaç dönüşü (6.0–6.5), HARD rozeti damgası (6.2), eski tahta dağılır, 7 renkli 9 tüp sırayla düşer (6.25–7.0), +1 tüp altın halkayla (7.0). Beat 16–18: ilk hamle (dokun/dök/kapak → 1/7) | "⚡ ZOR MOD" kicker (5.6) / **Zor Mod.** (5.65→9.3) / "Bölüm 12 → Bölüm 22" (6.0→9.3) / "10 bölüm ileri, tek fazladan tüp." (6.6→9.3) |
| 4 | Zor çözüm | 9.5–14.5 | 19–29 | Telefon hafif yakınlaşır; beat 16'lık ızgarada 12 hamlelik doğrulanmış çözüm: dökme yayı, kapak, kıvılcım, tahta nabzı; solda dev sayaç 1/7 → 7/7; 13.8 son döküş, 14.0'dan konfeti, 14.3 modal | **7 renk. 2 boş tüp.** (9.6→14.2) / "Normal bölümde 5 renk, 1 boş tüp." (10.1→14.2) / dev "4/7 renk tamam" sayacı |
| 5 | Zafer + punchline | 14.5–17.5 | 29–35 | Telefon karartılır, "Bölüm Tamam!" modalı: 23 altın, "+ Geri almadan 3", "puan: +28", yeşil "Geri almadan: +5", 0→33 sayan "+33 puan", "Sonraki Bölüm". Konfeti yağmuru | "ZOR MOD ÖDÜLÜ" (14.6) / **33 puan.** (14.7→17.4) / "Normal bölümde 17." (15.25→17.4) / **"Aynı hamle, iki kat puan."** (15.95→17.4, 1.45 sn) |
| 6 | Outro | 17.5–20.0 | 35–40 | Merkezde ikon + "Renk Sıralama" + "Color Sort Pro" + "Her bölüm yeni bir renk bulmacası." + "Gece · Mermer · Bakır · Obsidyen"; son 0.35 sn sönüm | Tümü 17.75'te yerleşik, 2.0 sn okunur |

Kesme/geçiş anları (beat): 2.0 (zoom-through), 5.5 (metin stagger: 5.30 çıkış → 5.55 giriş), 9.5 (metin stagger 9.32→9.58), 14.5 (modal odak, metin 14.25→14.6), 17.5 (flaş + outro). Telefon sahneler arası süreklidir → çifte pozlama yok.

## Müzik (120 BPM, A minör, 44.1 kHz stereo)
Tek parça olarak sentezlenir; tüm olaylar beat = 0.5 sn ızgarasına t=0'dan sayılır:
- Bar 1 (0–2 sn): pad + arp girişi, beat 4'e riser → splash sonu.
- Bar 2–3 (2–6 sn): kick dörtlü, 8'lik hi-hat, bass pulse, pluck melodi (Am–F).
- Bar 4–5 (6–10 sn): clap 2&4, Enerji artışı; 6.0'da kırmızı "stamp" vuruşu (kick + düşük sinyal), 9.0–9.5 riser.
- Bar 6–8 (10–16 sn): tam enerji: 16'lık hi-hat, oktav bass, lead (C–G–Am–F), 13.8 zafer vuruşu.
- Bar 9 (16–18 sn): düşüş — pad akoru tutulur, shimmer, punchline için nefes.
- Bar 10 (18–20 sn): çözülme (F → Am), fade-out.

SFX (aynı anahtar, müziğin altında yumuşak): dokunma = uygulama `tap.mp3` (kısık), dökme = `pour.mp3` + kısa sinyal taraması, tüp tamam = A5–C6–E6 çan, Zor Mod = alçak darbe + kırmızı riser, kazanma = `win.mp3` + parıltı arpeji (A5–C6–E6–A6), konfeti = yumuşak pop.

## Teslim
`brag-output/brag.mp4` (1920×1080, 30 fps, 20.0 sn, H.264 + AAC), `brag-output/brag.jpg` (poster: sahne 5, t≈16.6 — metin yerleşik, modal + konfeti görünür; kare 0 olarak gömülü), `brag-output/share-copy.txt`, bu plan.
