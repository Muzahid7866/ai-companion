Keep approved icons, typography and other locally owned assets here. Do not add client photos or secrets without permission.

## 3D art

Our own renders, made with Blender 5.3 from the scripts in `scripts/art`. No third-party models or images.

- `logo3d/` – the Companion mark turning around, 42 frames. Made from `companion-v2.png`.
- `companion-3d.png` – the app icon.
- `icons3d/` – one object per feature. The same name is used in `photos/` and `src/theme/icons3d.ts`.

```powershell
blender -b -P scripts/art/logo.py -- frames
blender -b -P scripts/art/logo.py -- icon
blender -b -P scripts/art/icons.py -- <full path to assets/icons3d> bell mood
```

Leave out the names to render every icon. Movement is in `src/components/Motion.tsx` and stops when the
phone's "Remove animations" setting is on.

## Typeface

`fonts/` holds Figtree (SIL Open Font License, see `fonts/LICENSE.txt`). `app.json` bundles it into the Android build. Use `Text` and `TextInput` from `src/components/Text.tsx` so screens pick it up.
