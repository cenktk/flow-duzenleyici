import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { controls } from "../src/engines/flow-controls.mjs";
import { flowPriceLabel } from "../src/engines/flow-price.mjs";
import { macScript } from "../src/engines/flow-mac-ui.mjs";

test("Turkish Flow controls match live Turkish UI labels", () => {
  assert.match("Ayarlar tetikleyicisi", controls.trigger);
  assert.match("Oluşturmaya başla", controls.start);
  assert.match("Ne oluşturmak istiyorsunuz?", controls.prompt);
  assert.match("Flow ajanı", controls.agent);
  assert.match("Hesap ayrıntıları", controls.details);
  assert.match("Hesap ayarları", controls.account);
  assert.match("Hesap panelini kapat", controls.close);
  assert.match("Hesap değiştir", controls.switch);
  assert.match("Model ailesi seç", controls.family);
  assert.match("Model ailesi seçin", controls.family);
  assert.match("İndir", controls.download);
  assert.match("Orijinal boyut", controls.original);
  assert.match("1K Orijinal boyut (1K)", controls.original);
  assert.match("Yeni proje", controls.newProject);
  assert.match("Başlayın", controls.welcome);
  assert.match("Sırada", controls.queued);
  assert.match("Oluşturulan video", controls.movie);
  assert.match("Oluşturulan video küçük resmi", controls.videoTile);
  assert.match("Kullanıcının görselini gösteren kutucuk", controls.imageTile);
  assert.match("Kullanıcının resmini gösteren kutu", controls.imageTile);
  assert.match("En boy oranı: 16:9", controls.aspect);
  assert.match("En-boy oranı: 9:16", controls.aspect);
  assert.match("Resimler", controls.imageMode);
  assert.match("Videolar", controls.videoMode);
  assert.match("Bir sorun oluştu. Lütfen tekrar deneyin.", controls.siteError);
  assert.match("Tekrar dene", controls.retry);
  assert.match("Komutu kaldır", controls.remove);
  assert.match("İstemi temizle", controls.clear);
  assert.match("Sohbetler", controls.chats);
  assert.match("Tüm medya", controls.media);
  assert.match("Komutlar", controls.commands);

  const balanceMatch = controls.balance.exec("1.200 Google Flow kredisi");
  assert.ok(balanceMatch);
  assert.equal(Number(balanceMatch[1].replace(/[.,]/g, "")), 1200);
});

test("flowPriceLabel supports Turkish credit labels while rejecting decimals and ranges", () => {
  assert.match("20 kredi", flowPriceLabel);
  assert.match("1.200 AI kredi", flowPriceLabel);
  assert.match("20 credits", flowPriceLabel);
  assert.doesNotMatch("1.5 credits", flowPriceLabel);
  assert.doesNotMatch("10-20 kredi", flowPriceLabel);
});

test("macScript uses $(true) for Chrome accessibility and supports Turkish Chrome menus", () => {
  assert.ok(macScript.includes("$(attribute),$(true)"));
  assert.ok(!macScript.includes("$.kCFBooleanTrue"));
  assert.ok(macScript.includes("Dosya"));
  assert.ok(macScript.includes("Yeni Pencere"));
  assert.ok(macScript.includes("Yeni Sekme"));
  assert.ok(macScript.includes("Gizli"));
});

test("UI i18n supports Turkish locale detection, switching, dictionary lookup, and dynamic patterns", () => {
  const bundle = buildSync({
    stdin: {
      contents: 'export * from "./i18n"; export { translateToTr } from "./tr-dict";',
      resolveDir: fileURLToPath(new URL("../src/ui", import.meta.url)),
    },
    bundle: true,
    globalName: "i18nMod",
    format: "iife",
    write: false,
  }).outputFiles[0].text;

  const doc = { documentElement: { lang: "" } };
  const mod = runInNewContext(bundle + "\ni18nMod", {
    document: doc,
    navigator: { language: "en-US" },
  });

  // Host locale tr-TR resolves to tr
  assert.equal(mod.initLocale("tr-TR"), "tr");
  assert.equal(mod.getLang(), "tr");
  assert.equal(mod.isTr(), true);
  assert.equal(mod.isEn(), true);
  assert.equal(doc.documentElement.lang, "tr");

  // Core UI strings translate to Turkish
  assert.equal(mod.t("登录 Google Flow", "Sign in to Google Flow"), "Google Flow'a Giriş Yap");
  assert.equal(mod.t("任务", "Tasks"), "Görevler");
  assert.equal(mod.t("设置", "Settings"), "Ayarlar");
  assert.equal(mod.t("查看所需积分", "Check credits"), "Krediyi kontrol et");

  // Explicit 3rd arg overrides dictionary
  assert.equal(mod.t("Craft Flow", "Craft Flow", "Flow Düzenleyici"), "Flow Düzenleyici");

  // Dynamic patterns translate cleanly
  assert.equal(mod.translateToTr("Recent Projects (3)"), "Son Projeler (3)");
  assert.equal(mod.translateToTr("5 layers"), "5 katman");
  assert.equal(mod.translateToTr("20 credits"), "20 kredi");

  // Unknown string falls back to English (never Chinese)
  assert.equal(mod.t("未知文本", "Some untranslated label"), "Some untranslated label");

  // Switching to en and zh works as expected
  mod.setUserLocalePref("en");
  assert.equal(mod.getLang(), "en");
  assert.equal(mod.t("任务", "Tasks"), "Tasks");

  mod.setUserLocalePref("zh");
  assert.equal(mod.getLang(), "zh");
  assert.equal(mod.isEn(), false);
  assert.equal(mod.t("任务", "Tasks"), "任务");
});

test("Turkish dictionary covers 100% of static UI t() calls, module metadata, and key dynamic templates", () => {
  const bundle = buildSync({
    stdin: {
      contents: 'export { TR_DICT, translateToTr } from "./tr-dict";',
      resolveDir: fileURLToPath(new URL("../src/ui", import.meta.url)),
    },
    bundle: true,
    globalName: "trMod",
    format: "iife",
    write: false,
  }).outputFiles[0].text;
  const { TR_DICT, translateToTr } = runInNewContext(bundle + "\ntrMod");

  const uiDir = fileURLToPath(new URL("../src/ui", import.meta.url));
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".ts")) files.push(p);
    }
  };
  walk(uiDir);

  const missingStatic = [];
  const re = /\bt\(\s*(["'`])((?:\\.|(?!\1).)*)\1\s*,\s*(["'`])((?:\\.|(?!\3).)*)\3\s*(?:,[^)]*)?\)/gs;
  for (const f of files) {
    const txt = fs.readFileSync(f, "utf8");
    let m;
    while ((m = re.exec(txt)) !== null) {
      const raw = m[4];
      if (raw.includes("${")) continue;
      let en;
      try {
        en = JSON.parse('"' + raw.replace(/\\"/g, '"').replace(/"/g, '\\"').replace(/\n/g, "\\n") + '"');
      } catch {
        en = raw;
      }
      if (!TR_DICT[en] && translateToTr(en) === en && /[A-Za-z]{2,}/.test(en)) {
        missingStatic.push(`${path.basename(f)}: ${en}`);
      }
    }
  }
  assert.deepEqual(missingStatic, []);

  const regPath = fileURLToPath(new URL("../src/engines/registry.mjs", import.meta.url));
  const regTxt = fs.readFileSync(regPath, "utf8");
  const missingReg = [];
  for (const m of regTxt.matchAll(/en(?:ShortLabel|Label|Engine|Summary|UseCase|Badge):\s*"([^"]+)"/g)) {
    if (!TR_DICT[m[1]] && translateToTr(m[1]) === m[1]) missingReg.push(m[1]);
  }
  assert.deepEqual(missingReg, []);

  // Verify representative dynamic templates across all modules
  const dynamicSamples = [
    ["Connected · 3 images and 1 videos in view.", "Bağlı · görünümde 3 görsel ve 1 video var."],
    ["Next check in 12s", "Sonraki kontrol 12 sn sonra"],
    ["~25 min left for automatic checks", "Otomatik kontroller için ~25 dk kaldı"],
    ["My Flows (4)", "Akışlarım (4)"],
    ["Workflow Plaza (8)", "İş Akışı Plaza (8)"],
    ["Extracted 4 independent RGBA layers", "4 bağımsız RGBA katman ayrıştırıldı"],
    ["Layer \"Hero\" updated", "\"Hero\" katmanı güncellendi"],
    ["Use active Ingredients (3 / 6)", "Etkin Öğeleri Kullan (3 / 6)"],
    ["Video Track (2 clips · 0.4s crossfade)", "Video İzleri (2 klip · 0.4 sn geçiş)"],
    ["Captions burned (14 cues)!", "Altyazılar yakıldı (14 satır)!"],
    ["Generated and sliced 4 transparent PNG stickers", "4 adet şeffaf PNG çıkartma üretildi ve dilimlendi"],
    ["Detected 5 draggable furniture items", "5 sürüklenebilir mobilya öğesi algılandı"],
  ];
  for (const [en, expected] of dynamicSamples) {
    assert.equal(translateToTr(en), expected);
  }
});
