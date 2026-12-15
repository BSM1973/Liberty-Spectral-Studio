# Standalone application icon

`app-icon.svg` is the editable vector master, adapted from Liberty Spectral
Studio's existing five-bar Liberty Music Software emblem in `web/icons.mjs`.
It uses the same cyan and dark blue palette, a transparent outer canvas and
no small lettering, so it remains recognisable in the Dock and shortcuts.

The checked-in PNG inputs are rendered from that master:

- `app-icon.png`: 1024 × 1024 RGBA, used as the large native application icon.
- `app-icon-small.png`: 256 × 256 RGBA, used as the small native icon input.

JUCE generates the native macOS ICNS and Windows icon resources during the
normal build. The Release Center preserves those resources when packaging
the qualified application; it does not rebuild the application to sign it.

To regenerate the two PNG files with Inkscape:

```bash
inkscape assets/app-icon.svg --export-filename=assets/app-icon.png --export-width=1024 --export-height=1024
inkscape assets/app-icon.svg --export-filename=assets/app-icon-small.png --export-width=256 --export-height=256
```

The original application artwork and this adaptation belong to Liberty
Music Software. No external icon pack or font is used.
