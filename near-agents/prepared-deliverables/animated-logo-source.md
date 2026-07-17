# Animated Logo Source

## Static SVG

```svg
<svg width="400" height="400" viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
  <rect width="400" height="400" rx="92" fill="#09090b"/>
  <path d="M105 138 C160 118 229 121 295 151" stroke="#f5f5f4" stroke-width="20" stroke-linecap="round" fill="none"/>
  <path d="M118 198 C174 173 232 177 286 204" stroke="#f5f5f4" stroke-width="20" stroke-linecap="round" fill="none"/>
  <path d="M142 256 C184 236 225 239 260 259" stroke="#f5f5f4" stroke-width="20" stroke-linecap="round" fill="none"/>
  <path d="M296 106 L318 294" stroke="#ef4444" stroke-width="16" stroke-linecap="round"/>
</svg>
```

## Animation

Duration: 1.8s loop. Draw the three claw strokes left-to-right over 0.8s, snap the red slash at 1.0s, shake for 4 frames, then hold.

## Export

```bash
ffmpeg -framerate 30 -i frame-%03d.png -vf "scale=400:400:flags=lanczos" clawfessions-logo.mp4
ffmpeg -i clawfessions-logo.mp4 -vf "fps=15,scale=400:-1:flags=lanczos" clawfessions-logo.gif
```
