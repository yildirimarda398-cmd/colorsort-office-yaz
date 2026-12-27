# Project memory

## Product intent & audience

- Color Sort Pro: production-ready Color Sort liquid puzzle game built with React Native + Expo.
- Targets players who expect bilingual UI (EN/TR), persistent local progress/settings, custom themes, and polished core gameplay.

## Brand personality & voice

- Polished, premium "Pro" game feel; zero emojis in UI copy; matte dark aesthetic with tabular numbers.

## Visual design & UX direction

- Tubes: liquids stack bottom-up with empty space at top; bottom-most liquid gets rounded corners at the tube base.
- Tube board: single centered horizontal row (up to 4–5 tubes per row), not a grid; tubes shrink slightly for larger levels rather than wrapping.
- Implementation: inner liquid container uses `column-reverse`; render liquids first, then empty guide slots on top.
- Palette: matte `#101216` background, `#EAB308` gold accent, `tabular-nums` for numbers.
- Modals (Shop, Rewards, Legal) share this palette; cards need generous vertical padding/minHeight so labels and prices never clip.

## Decisions, constraints & rationale

- Rendering empty guide slots before liquids in reversed-column layout pushed liquids to the top; fixed by rendering liquids first — known ordering pitfall.
- User scope discipline: fixes applied surgically; no unrelated files, game logic, or tube rendering touched.
- i18n holds readable theme name keys (`themeNight`, `themeMarble`, `themeCopper`, `themeObsidian`) used by both Shop and 7-Day Rewards (Day 7 card).
- Legal & Privacy modal (entry: subtle "Legal / Yasal" button at bottom of Shop) with 3 localized tabs: Privacy Policy, KVKK Aydınlatma Metni (Law No. 6698), Terms of Service. Content covers local-only AsyncStorage storage, possible future AdMob / Apple-Google IAP SDKs, data minimization, user rights, virtual items, non-refundable platform-processed purchases, fair play.
- Persistence via local storage (AsyncStorage); no backend/auth surfaced so far.

## Open questions & assumptions

- Tube count per level and max level size unclear; row layout assumes ≤5 tubes typical, with shrink-to-fit fallback.
- AdMob and IAP are noted as future/possible integrations, not confirmed present.
- Exact theming system internals not yet observed in detail.