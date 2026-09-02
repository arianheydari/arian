# Fonts

Self-hosted so the type works offline with the rest of the PWA shell, and so
no request leaves for a font CDN. `next/font/local` in `src/app/layout.tsx`
hashes these into `/_next/`, which the service worker already caches.

| File | Family | Source |
| --- | --- | --- |
| `Switzer-{400,500,600,700}.woff2` | Switzer, Indian Type Foundry | https://www.fontshare.com/fonts/switzer |
| `ClashDisplay-{600,700}.woff2` | Clash Display, Indian Type Foundry | https://www.fontshare.com/fonts/clash-display |

Downloaded from the Fontshare CSS API on 2026-09-02. Licence terms are on the
family pages linked above; check them there before shipping anywhere new.
