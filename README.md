# AURELIA — Virtual Ring Atelier

Photorealistic virtual ring try-on web application that runs entirely in the browser. Upload a hand photo and a ring photo (or try built-in studio samples) to preview rings with realistic cylindrical wrapping, contact shadows, and skin-matched lighting.

**Live Demo:** [https://ysnogit.github.io/aurelia-ring-tryon/](https://ysnogit.github.io/aurelia-ring-tryon/)

## Features

- **On-Device Hand Landmarking & Finger Measurement**: Uses MediaPipe Tasks Vision (`@mediapipe/tasks-vision`) to detect 21 hand landmarks locally and measure perpendicular finger width across the target phalanx for accurate ring sizing and orientation.
- **Zero-Download Ring Background Removal**: Client-side image segmentation and edge refinement isolate uploaded ring photos with no external model downloads or server uploads.
- **Photorealistic 3D Cylindrical Compositing**: Warps the ring band around the finger's cylindrical geometry with contact ambient-occlusion (AO) shadows, specular highlights, and skin-matched ambient lighting.
- **Interactive Before / After Comparison**: Split-view slider and fine-grained fit controls (finger selection, scale, position, rotation, and lighting adjustments) for side-by-side inspection.
- **Optional BYOK Gemini AI Studio Enhancement**: Bring your own Gemini API key (stored only in your browser session) to generate studio-grade photorealistic blending and lighting polish.

## Local Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Type-check TypeScript
npm run typecheck

# Build production bundle
npm run build

# Preview production build locally
npm run preview
```

## Tech Stack

- React 19, TypeScript, Vite 6, Tailwind CSS 4
- MediaPipe Tasks Vision (`@mediapipe/tasks-vision`)
- HTML5 Canvas 2D compositing pipeline
- GitHub Actions + GitHub Pages static deployment
