Status: active - Live Turkish Flow image tile detection & download menu verified, built, tested (263/263), and deployed to ~/.gemini/config/plugins/flow-duzenleyici

# Flow Düzenleyici (Turkish Craft Flow Fork)

Local fork of `ZSeven-W/craft-flow` (MIT License) on branch `feat/turkish-support`.

## What Changed
- `src/engines/flow-mac-ui.mjs`:
  - Fixed `AXEnhancedUserInterface` / `AXManualAccessibility` JXA call (`$.kCFBooleanTrue` -> `$(true)`) so Chrome reliably publishes `AXWebArea` on fresh launch.
  - Added Turkish Chrome menu/window/incognito patterns (`Dosya`, `Yeni Pencere`, `Yeni Sekme`, `Gizli`).
  - Added Turkish Flow home (`Projeler`), video duration (`sn`, `saniye`), and thousand-separator balance parsing (`[.,]`).
- `src/engines/flow-controls.mjs` & `src/engines/flow-price.mjs`:
  - Added Turkish Google Flow accessibility labels verified against a live Turkish Flow project (`Ayarlar tetikleyicisi`, `Oluşturmaya başla`, `Ne oluşturmak istiyorsunuz?`, `Flow ajanı`, `Hesap ayrıntıları`, `İndir`, `Tüm medya`, `kredi`/`kredisi`, etc.).
- `src/engines/gemini.mjs`, `src/server.mjs`:
  - Extended `uiLocale` persistence and validation to support `"tr"` alongside `"en"`, `"zh"`, and `"auto"`.
- `src/ui/i18n.ts`, `src/ui/tr-dict.ts`, `src/ui/tr-dict-extra.ts`, `src/ui/app.ts`, `src/ui/modules/flows-panel.ts`, `src/ui/modules/audio-panel.ts`:
  - Added full Turkish UI translation engine (`t()`, module/category/pack/voice pickers, 1,288 dictionary keys, and dynamic pattern rules for all interpolated templates) plus `TR / EN / 中` toggle cycling `tr -> en -> zh -> tr`.
  - Localized header brand (`Flow Düzenleyici` in Turkish mode).
- `tests/turkish-flow-support.test.mjs`:
  - Added unit tests for Turkish controls, credit labels, JXA script fixes, and UI i18n/dictionary translation.
- `scripts/deploy-to-local-plugin.sh`:
  - Helper script to back up `~/.gemini/config/plugins/flow-duzenleyici/dist` and deploy updated `dist/` artifacts.
- Installed standalone Antigravity plugin:
  - Location: `~/.gemini/config/plugins/flow-duzenleyici/`
  - MCP server: `flow-duzenleyici_flow-duzenleyici-studio`
  - Skill: `flow-duzenleyici`
  - Verified via `GetAllPlugins` RPC (`disabled: false`).

## Verification
- `npm run build`: passed (`dist/server.cjs`, `dist/app.html`, `dist/workflows`, `dist/plaza`).
- Flow & Turkish tests (`tests/turkish-flow-support.test.mjs`, `tests/flow-*.test.mjs`): 263/263 passed (including live Turkish `Kullanıcının resmini gösteren kutu`, `İndir`, and `1K Orijinal boyut (1K)` checks).
- Live Chrome Turkish Flow verification (0 credits spent): `op: "connect"` (`Ara 17 - 19:38`) returned `items: [{ title: "Tekne sislibir gölde süzülür", mode: "image" }]`, `op: "account"` (`975` credits), `op: "quote"` (`mode: "image"` -> `0` credits; `mode: "video"` -> `9` credits) all succeeded. Live right-click menu confirmed `İndir` -> `1K Orijinal boyut (1K)`.
- Deployed updated `dist/` to `~/.gemini/config/plugins/flow-duzenleyici/dist` (backup in `~/.gemini/config/flow-duzenleyici-backups/`) and set `uiLocale: "tr"` in `~/.gemini/antigravity/plugin_data/flow-duzenleyici/config.json`.
- Baseline note: full `npm test` ran 340 tests (337 pass, 1 skip, 2 pre-existing Pillow missing errors in `tests/craft-flow.test.mjs` because `/opt/homebrew/bin/python3` lacks `pillow`).
- Live JXA `op: "support"` returned `{"mac":"ready"}`. Live `op: "connect"` returned `{"error":"CONNECT"}` because Chrome's front window at test time was Meta settings rather than a `Google Flow` tab.

## Next
- Restart `flow-duzenleyici-studio` MCP server under Customizations -> Flow Düzenleyici -> MCP and reopen the panel to use the Turkish UI.
