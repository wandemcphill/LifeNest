# LifeNest brand assets

The LifeNest mark: a white **heart cradled in a woven nest** on a teal-to-green
tile. The nest is shelter, home and community; the heart is life and care — the
human core that runs through the social, healthcare and creator features.

## Palette

| Token            | Hex       | Use                                  |
|------------------|-----------|--------------------------------------|
| Teal (primary)   | `#12B5A3` | Gradient start, `theme_color`        |
| Green (primary)  | `#2BA84A` | Gradient end, wordmark accent        |
| Deep teal        | `#0B7C6F` | Nest weave lines                     |
| Cream            | `#FFF7ED` | Nest bowl                            |
| White            | `#FFFFFF` | Heart                                |
| Wordmark teal    | `#0FA38E` | "Life"                               |

## Files (vector masters — edit these, never the PNGs)

| File                         | Purpose                                                        |
|------------------------------|----------------------------------------------------------------|
| `lifenest-icon.svg`          | Full-bleed square master. Use for Android **maskable** icons.  |
| `lifenest-icon-rounded.svg`  | Rounded-square app tile (iOS / general app icon).              |
| `favicon.svg`                | Compact mark for browser tabs.                                 |
| `lifenest-mark-mono.svg`     | Single-colour mark (`currentColor`) for stamps / dark surfaces.|
| `lifenest-wordmark.svg`      | Horizontal lockup: tile + "LifeNest".                          |
| `site.webmanifest`           | PWA manifest referencing the generated PNG icon set.           |

## Generating PNG / ICO

The SVGs are dependency-free. To produce raster assets:

```bash
npm i -D sharp png-to-ico        # dev-only, one time
node assets/branding/rasterize.mjs
```

Outputs land in `assets/branding/dist/` (gitignored): `icon-1024/512/192.png`,
`icon-maskable-512.png`, `apple-touch-icon.png` (180), `favicon-32/16.png`,
`icon-48.png`, and `favicon.ico`. Copy what each app needs into its own
`public/` (e.g. a web app: `favicon.ico`, `apple-touch-icon.png`,
`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `site.webmanifest`).

## Usage notes

- Keep clear space around the tile equal to ~⅛ of its width.
- Don't recolour the gradient, rotate the mark, or place the colour tile on a
  busy background — use `lifenest-mark-mono.svg` there instead.
- The mark sits inside the central ~70% of the full-bleed master, so it stays
  inside the Android maskable safe zone.
