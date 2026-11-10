# Turbo Launcher

Standalone macOS launcher for **Turbo Client** (Forge 1.8.9). Electron is **bundled inside the app** — players never install Electron, Node, or npm.

Brand: black + red `#FF2B2B`. Data dir: `~/Library/Application Support/TurboLauncher/` (never the real Minecraft folder).

---

## For players

1. Download the **Turbo Launcher** `.dmg` from a release (built with `npm run dist`).
2. Open the DMG and drag **Turbo Launcher** to Applications (or run it directly).
3. Launch the app and press **Play**.

You do **not** need Electron, Node.js, npm, or a terminal. The packaged `.app` already contains everything required to run the launcher UI.

First Play may download Java 8, Minecraft 1.8.9, and Forge into the TurboLauncher data folder.

---

## For developers

```bash
cd "turbo-launcher"
export PATH="$PWD/.tools/node/bin:$PATH"   # optional bundled Node 22
npm install
npm run dev          # Vite + Electron window
```

| Command | Purpose |
|---|---|
| `npm run dev` | Hot-reload launcher UI + Electron main |
| `npm run build` | Typecheck + production renderer/main build |
| `npm run dist` | Build + package macOS **DMG** and **.app** into `dist/` |
| `npm test` | Vitest unit tests |
| `npm run launch:offline` | Headless install + offline launch (dev) |

Packaged artifacts (after `npm run dist`):

- `dist/Turbo Launcher-0.1.0-<arch>.dmg`
- `dist/mac*/Turbo Launcher.app`

App id: `com.turboclient.launcher`.

---

## What it installs (on Play)

1. **Java 8 x64** Temurin JRE → `TurboLauncher/runtime/java8-x64` (Rosetta on Apple Silicon)
2. **Minecraft 1.8.9** client, libraries, assets
3. **Forge** `1.8.9-11.15.1.2318`
4. Copies `../turbo-client/build/libs/TurboClient-0.1.0.jar` into the game `mods/` folder when present

## Product UI

Sidebar: Home, News, Cosmetics (teaser), Performance (teaser), Accounts, Settings, Logs, Updates.  
Home: hero Play button, avatar/username, Turbo 1.8.9 pill, featured news, download progress %.  
Settings: RAM slider, resolution, JVM args, close-on-launch / keep-open, versions panel, mods folder open.

## Microsoft login (scaffolded)

Online auth supports **device code** and **PKCE** once you configure your **own** Azure AD app and Mojang Minecraft Services API access. Until then, keep **Offline / Dev**.

## Layout

```
turbo-launcher/
  electron/          main process, install, launch, auth
  src/               React UI
  resources/         news.json, changelog.json (bundled into the app)
  build/             icon + electron-builder resources
  dist/              packaged .dmg / .app (after npm run dist)
  out/               Vite renderer build
  dist-electron/     compiled Electron main/preload
```
