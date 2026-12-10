# Browser Tools

A suite of browser tools for images, PDFs, text, data, code, audio and video. Everything runs on the device; no file is uploaded. No brand name has been chosen yet. The label shown in the app is set in one place: `APP_NAME` in `src/tools/registry.ts`.

## Run it

```
npm install
npm run dev      # http://localhost:5173
npm test         # logic tests (Vitest)
npm run build    # type-check, then build to dist/
```

## How it is organised

| Path | What lives there |
| --- | --- |
| `src/tools/registry.ts` | The catalogue: every tool, the categories, search, and the same-function entries |
| `src/tools/defs/` | Tools defined as data: text transforms, calculators, unit converters |
| `src/tools/custom/` | Tools with their own interface: image, PDF, audio, video, editors |
| `src/components/` | Shared pieces: the three runners, file drop, annotation layer, error boundary |
| `src/lib/` | Plain logic with no interface: CSV, colour, diff, audio, GIF, image helpers |
| `src/__tests__/` | Known-answer tests for the logic |

## Adding a tool

Most tools are a few lines of data. A text tool is one entry in a `defs` file:

```ts
t('reverse-text', 'Reverse Text', 'Reverse the characters in text', (s) => [...s].reverse().join('')),
```

A calculator lists its fields and returns labelled results. A tool that needs its own screen is a component in `src/tools/custom/`, registered with `lazy()` so it loads only when opened.

Write descriptions in your own words. Do not copy text from other sites.

## Things to know

- **Video** is re-encoded in real time by the browser recorder and saved as WebM (MP4 where the browser supports it).
- **Audio** exports as WAV. The browser cannot write MP3.
- **PDF text stamping and generated documents** use the standard PDF fonts, which cover Latin characters only.
- **Redacting or deleting PDF pages** rebuilds the file so removed content cannot be recovered. Links, comments and fillable fields are not carried over.
- **Recorders** need camera, microphone or screen permission from the person using the app.
- About half the tools rely on browser features (canvas, Web Audio, MediaRecorder) and need native replacements in a React Native port.

## Hosting

This is a single-page app. The host must serve `index.html` for any path, or a direct link such as `/t/merge-pdf` returns "not found".

**GitHub Pages.** Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes the site. In the repository, set Settings, Pages, Source to "GitHub Actions" once. The workflow sets the base path from the repository name and copies `index.html` to `404.html` so direct links work.

**Other hosts.** `public/_redirects` (Netlify, Cloudflare Pages) and `vercel.json` (Vercel) do the same job there. To build for a sub-path by hand, set `BASE_PATH`, for example `BASE_PATH=/my-repo/ npm run build`.
