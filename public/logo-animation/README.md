# SaaSTaxCalc logo reveal

The animated brand moment shown to signed-in and signed-up users.

| File | What it is |
| --- | --- |
| `../logo-animation.html` | Self-contained preview page (`/logo-animation.html`) — plays the reveal in place, safe for a noindex public URL. |
| `saastaxcalc-logo-reveal.mp4` | 3.2 s, 1200×676, 30 fps export of the login variant. |
| `saastaxcalc-logo-reveal.gif` | Same clip as a GIF for slides, email, and social. |
| `brand-reveal.css` | Copy of `components/SaaSTaxBrandReveal.css` used by the preview page only. |
| `logo-square.webp`, `source-serif-4.woff2` | Assets the preview page needs, so it stands alone. |

The real implementation lives in `components/SaaSTaxBrandReveal.tsx` + `.css` and renders in the app:

- **Sign-in** (`/exemptions/login/`): compact logo animation above “Welcome Back”, then a full-screen
  reveal (“Welcome back!”) that covers the redirect to the dashboard.
- **Sign-up** (`/exemptions/signup/`): same inline logo, and after verification the reveal plays
  (“Welcome aboard, <first name>!” / “Setting up your workspace”) over the hand-off into the workspace.

## Timing

`BRAND_REVEAL_MS = 3200` in both pages must stay in sync with the CSS. The overlay's single circle
mask wipes in (0–0.66 s), holds, the copy fades at 2.2 s, and the circle closes through 3.1 s, so the
nav happens against the page underneath, never against a half-faded logo.

`brandRevealDelayMs()` returns `0` when the visitor prefers reduced motion — the overlay is hidden by
CSS in that case and navigation is not delayed.

## Regenerating the exports

The clip was captured frame-by-frame from the running app (paused Web Animations API) and encoded
with ffmpeg:

```bash
ffmpeg -framerate 30 -i frames/f%04d.png -c:v libx264 -pix_fmt yuv420p -crf 18 \
  -movflags +faststart -vf "scale=1200:-2" saastaxcalc-logo-reveal.mp4
ffmpeg -i saastaxcalc-logo-reveal.mp4 -vf "fps=15,scale=800:-2:flags=lanczos,\
split[a][b];[a]palettegen=max_colors=200[p];[b][p]paletteuse=dither=sierra2_4a" \
  saastaxcalc-logo-reveal.gif
```
