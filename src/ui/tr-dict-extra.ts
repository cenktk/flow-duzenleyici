/**
 * Extended Turkish translation dictionary covering every remaining static UI,
 * module registry, workflow pack, and voice label string in Flow Düzenleyici.
 */

export const TR_DICT_EXTRA: Record<string, string> = {
  // app.ts toasts, errors, canvas, SVG & modals
  "This project has unsaved changes or a revision conflict. Resolve or retry saving in the top bar first.":
    "Bu projede kaydedilmemiş değişiklikler veya sürüm çakışması var. Önce üst çubuktan çöz veya kaydetmeyi yeniden dene.",
  "Return to the original project to import this result.":
    "Bu sonucu içe aktarmak için asıl projeye dön.",
  "Server execution failed": "Sunucu çalıştırma hatası",
  "Media cache SHA-256 mismatch — load blocked.":
    "Medya önbelleği SHA-256 uyuşmazlığı — yükleme engellendi.",
  "Empty media asset payload.": "Boş medya varlığı verisi.",
  "Unable to load media file": "Medya dosyası yüklenemedi",
  "Agent updated the project SVG (revision conflict)":
    "Ajan proje SVG'sini güncelledi (sürüm çakışması)",
  "Failed to read pack source": "Paket kaynağı okunamadı",
  "Agent updated this project (revision conflict)":
    "Ajan bu projeyi güncelledi (sürüm çakışması)",
  "Agent updated this project. Your local draft was preserved — choose Keep Mine or Use Latest in the top bar.":
    "Ajan bu projeyi güncelledi. Yerel taslağın korundu — üst çubuktan Benimkini Tut veya En Sonunu Kullan'ı seç.",
  "Agent just updated this project. Your local draft was preserved — choose Keep Mine or Use Latest in the top bar.":
    "Ajan bu projeyi az önce güncelledi. Yerel taslağın korundu — üst çubuktan Benimkini Tut veya En Sonunu Kullan'ı seç.",
  "Save failed": "Kaydetme başarısız",
  "Stopped waiting. Submitted music requests may still be billed. Check usage before trying again.":
    "Bekleme durduruldu. Gönderilen müzik istekleri yine de ücretlendirilebilir. Tekrar denemeden önce kullanımı kontrol et.",
  "Audio cancellation requested.": "Ses iptali istendi.",
  "Cancel signal sent (if a cloud video job was already submitted, check status before retrying)":
    "İptal sinyali gönderildi (bir bulut video işi zaten gönderildiyse yeniden denemeden önce durumu kontrol et)",
  "Invalid SVG file": "Geçersiz SVG dosyası",
  "Externalized SVG image cache digest mismatch — blocked unexpected cache replacement.":
    "Dışa alınan SVG görsel önbellek özeti uyuşmadı — beklenmeyen önbellek değişimi engellendi.",
  "Failed to load image": "Görsel yüklenemedi",
  "No active project": "Etkin proje yok",
  "Canvas2D unavailable": "Canvas2D kullanılamıyor",
  "No active SVG to render": "Oluşturulacak etkin SVG yok",
  "Failed to read local file": "Yerel dosya okunamadı",
  "Load aborted: project switched while reading SVG.":
    "Yükleme durduruldu: SVG okunurken proje değiştirildi.",
  "Add layer aborted: project switched during read.":
    "Katman ekleme durduruldu: Okuma sırasında proje değiştirildi.",
  "Replace layer aborted: active project or layer changed.":
    "Katman değiştirme durduruldu: Etkin proje veya katman değişti.",
  "Layer image replaced (undoable)": "Katman görseli değiştirildi (geri alınabilir)",
  "Only PNG / JPEG / WebP / GIF images can be inserted into an SVG (no nested SVG).":
    "Bir SVG içine yalnızca PNG / JPEG / WebP / GIF görseller eklenebilir (iç içe SVG desteklenmez).",
  "Add SVG image aborted: project or canvas changed.":
    "SVG görsel ekleme durduruldu: Proje veya tuval değişti.",
  "Project changed — canceled inserting image into previous SVG.":
    "Proje değişti — önceki SVG'ye görsel ekleme iptal edildi.",
  "Added image layer to SVG": "SVG'ye görsel katmanı eklendi",
  "Load aborted: project switched during read.":
    "Yükleme durduruldu: Okuma sırasında proje değiştirildi.",
  "Load aborted: project switched during upload.":
    "Yükleme durduruldu: Yükleme sırasında proje değiştirildi.",
  "Failed to load file": "Dosya yüklenemedi",
  "Drop or pick an image, or enter a visual prompt first":
    "Önce bir görsel bırak, seç veya görsel istemi gir",
  "Nano Banana 3 is extracting RGBA layers":
    "Nano Banana 3 RGBA katmanları ayrıştırıyor",
  "Layer extraction failed": "Katman ayrıştırma başarısız",
  "Enter an SVG prompt or select an image to convert":
    "Bir SVG istemi gir veya dönüştürülecek bir görsel seç",
  "Converting image into editable layered SVG":
    "Görsel düzenlenebilir katmanlı SVG'ye dönüştürülüyor",
  "Nano Banana 3 is generating layered SVG":
    "Nano Banana 3 katmanlı SVG üretiyor",
  "Editable layered SVG ready — double-click canvas text to edit live":
    "Düzenlenebilir katmanlı SVG hazır — canlı düzenlemek için tuvaldeki metne çift tıkla",
  "SVG generation failed": "SVG üretimi başarısız",
  "Revert failed": "Geri alma başarısız",
  "Paint a mask on the canvas before running local inpaint":
    "Yerel tamamlama çalıştırmadan önce tuval üzerinde bir maske boya",
  "Processing layer": "Katman işleniyor",
  "Only the selected layer is modified — all other layers stay intact (undoable)":
    "Yalnızca seçili katman değiştirilir — diğer tüm katmanlar korunur (geri alınabilir)",
  "Single-layer AI edit failed": "Tek katmanlı YZ düzenlemesi başarısız",
  "Selected node has no editable embedded <image>":
    "Seçili düğümde düzenlenebilir gömülü <image> yok",
  "Image is inside <defs> and cannot be edited directly.":
    "Görsel <defs> içinde olduğu için doğrudan düzenlenemez.",
  "SVG canvas is not bound to this project. Sync and retry.":
    "SVG tuvali bu projeye bağlı değil. Eşitleyip tekrar dene.",
  "Agent updated this SVG. Resolve the revision conflict in the top bar first.":
    "Ajan bu SVG'yi güncelledi. Önce üst çubuktan sürüm çakışmasını çöz.",
  "Resolve unsaved changes or conflicts in the top bar first.":
    "Önce üst çubuktan kaydedilmemiş değişiklikleri veya çakışmaları çöz.",
  "Project or SVG switched during save — aborted image edit.":
    "Kaydetme sırasında proje veya SVG değişti — görsel düzenleme durduruldu.",
  "Target image was removed or replaced during save — aborted.":
    "Kaydetme sırasında hedef görsel kaldırıldı veya değiştirildi — durduruldu.",
  "Canvas changed during save — click again to edit.":
    "Kaydetme sırasında tuval değişti — düzenlemek için tekrar tıkla.",
  "Could not relocate target image — aborted.":
    "Hedef görsel yeniden bulunamadı — durduruldu.",
  "Target image changed during save — please retry.":
    "Kaydetme sırasında hedef görsel değişti — lütfen tekrar dene.",
  "Unexpanded <use> template found — assign a unique id to the target image first.":
    "Genişletilmemiş <use> şablonu bulundu — önce hedef görsele benzersiz bir id ata.",
  "Failed to hash target image — edit aborted.":
    "Hedef görsel özeti hesaplanamadı — düzenleme durduruldu.",
  "Text nodes and vector layers remain completely intact":
    "Metin düğümleri ve vektör katmanları tamamen korunur",
  "Embedded SVG image edit failed": "Gömülü SVG görsel düzenlemesi başarısız",
  "Nano Banana 3 is running Lighting Polish":
    "Nano Banana 3 Işık Cilalama çalıştırıyor",
  "Preserving layout & copy while harmonizing ambient lighting, contact shadows & edges":
    "Ortam ışığı, temas gölgeleri ve kenarları uyumlarken yerleşimi ve metni korur",
  "Embedded SVG image is still loading — Polish aborted.":
    "Gömülü SVG görseli hâlâ yükleniyor — Cilalama durduruldu.",
  "Polish aborted: project switched during render.":
    "Cilalama durduruldu: İşleme sırasında proje değişti.",
  "Agent updated project during Polish (conflict)":
    "Cilalama sırasında ajan projeyi güncelledi (çakışma)",
  "Polish complete — drag the split curtain to compare before & after":
    "Cilalama tamamlandı — öncesi/sonrası karşılaştırmak için bölme perdesini sürükle",
  "Polish failed": "Cilalama başarısız",
  "Export aborted: project switched during asset load.":
    "Dışa aktarma durduruldu: Varlık yüklenirken proje değişti.",
  "Embedded SVG image is still loading — try exporting in a moment.":
    "Gömülü SVG görseli hâlâ yükleniyor — birazdan tekrar dışa aktarmayı dene.",
  "Export aborted: project switched during render.":
    "Dışa aktarma durduruldu: İşleme sırasında proje değişti.",
  "Agent updated project during export (conflict)":
    "Dışa aktarma sırasında ajan projeyi güncelledi (çakışma)",
  "Export failed": "Dışa aktarma başarısız",
  "No active Craft Flow project.": "Etkin Flow Düzenleyici projesi yok.",
  "[Craft Flow Studio Context]": "[Flow Düzenleyici Stüdyo Bağlamı]",
  "Canvas": "Tuval",
  "Attached current canvas context to your next message":
    "Geçerli tuval bağlamı sonraki mesajına eklendi",
  "Failed to attach context": "Bağlam eklenemedi",
  "Please continue editing based on my selected layer/element state in Craft Flow.":
    "Lütfen Flow Düzenleyici'deki seçili katman/öğe durumuma göre düzenlemeye devam et.",
  "Sent current Craft Flow state to Agent":
    "Geçerli Flow Düzenleyici durumu Ajana gönderildi",
  "Failed to send to Agent": "Ajana gönderilemedi",
  "Create images and videos with your Google Flow credits. No API key needed.":
    "Google Flow kredilerinle görsel ve video üret. API anahtarı gerekmez.",
  "e.g. Minimal editorial magazine cover on dark slate with vermilion accent bar, headline CRAFT FLOW, subtitle LAYER STUDIO…":
    "örn. Koyu arduvaz üzerinde kırmızı vurgu çubuklu minimal editöryal dergi kapağı, başlık FLOW DÜZENLEYİCİ, alt başlık KATMAN STÜDYOSU…",
  " (need ≥20)": " (≥20 gerekir)",
  " (need ≥9.1)": " (≥9.1 gerekir)",
  "Uses official Google Cloud OAuth2 (<span class=\"mono\">gcloud auth application-default login</span>) with zero API key needed, billing directly to GCP and unlocking Vertex <strong>Veo 3.1 GA</strong> (<span class=\"mono\">veo-3.1-generate-001</span>).":
    "API anahtarı gerekmeden resmi Google Cloud OAuth2 (<span class=\"mono\">gcloud auth application-default login</span>) kullanır, doğrudan GCP'ye faturalandırır ve resmi Vertex <strong>Veo 3.1 GA</strong> (<span class=\"mono\">veo-3.1-generate-001</span>) modelini açar.",
  "Vertex Project ID (blank = auto from ADC/gcloud)":
    "Vertex Proje Kimliği (boş = ADC/gcloud'dan otomatik)",
  "Vertex Location (global for NB3/Omni; regional for Veo)":
    "Vertex Konumu (NB3/Omni için global; Veo için bölgesel)",
  "global (Recommended · All models)": "global (Önerilen · Tüm modeller)",
  "us-central1 (US Central)": "us-central1 (ABD Orta)",
  "europe-west4 (Europe)": "europe-west4 (Avrupa)",
  "asia-northeast1 (Tokyo)": "asia-northeast1 (Tokyo)",
  "⚠️ Legacy Base URL blocked for safety":
    "⚠️ Eski Base URL güvenlik nedeniyle engellendi",
  "Confirm discarding the legacy gateway and switching back to Google's official endpoint":
    "Eski ağ geçidini bırakıp Google'ın resmi uç noktasına dönmeyi onayla",
  "Custom GEMINI_API_KEY (powers NB3 / Omni 1.2 Flash / Lyria 4 & 3.5 / TTS)":
    "Özel GEMINI_API_KEY (NB3 / Omni 1.2 Flash / Lyria 4 & 3.5 / TTS için)",
  "Leave blank to inherit from env / .env":
    "Ortam değişkeninden / .env'den devralmak için boş bırak",
  "Base URL (HTTPS required for remote)":
    "Base URL (uzak adres için HTTPS gerekir)",
  "Enter valid HTTPS URL (blank keeps block)":
    "Geçerli bir HTTPS URL gir (boş bırakılırsa engel sürer)",
  "Official Google endpoint (default)": "Resmi Google uç noktası (varsayılan)",
  "Optional: Veo Model ID (Vertex OAuth defaults to veo-3.1-generate-001; blank uses Omni 1.2 Flash)":
    "İsteğe bağlı: Veo Model Kimliği (Vertex OAuth varsayılanı veo-3.1-generate-001; boş bırakılırsa Omni 1.2 Flash kullanılır)",
  "Veo API Key (optional separate key)":
    "Veo API Anahtarı (isteğe bağlı ayrı anahtar)",
  "Custom Veo Key saved": "Özel Veo Anahtarı kaydedildi",
  "Leave blank to reuse Gemini Key / OAuth":
    "Gemini Anahtarını / OAuth'u yeniden kullanmak için boş bırak",
  "Blank defaults to Gemini Omni 1.2 Flash":
    "Boş bırakılırsa Gemini Omni 1.2 Flash kullanılır",
  "Clear Saved Keys": "Kayıtlı Anahtarları Temizle",
  "Save Settings": "Ayarları Kaydet",
  "Export Deliverables to Local Disk": "Çıktıları Yerel Diske Dışa Aktar",
  "Output Directory": "Çıktı Klasörü",
  "Filename Prefix": "Dosya Adı Ön Eki",
  "Export Composite Image (.png)": "Birleştirilmiş Görseli Dışa Aktar (.png)",
  "Export All RGBA Layers Folder + manifest.json":
    "Tüm RGBA Katmanlar Klasörü + manifest.json Olarak Dışa Aktar",
  "Export Editable Layered .svg": "Düzenlenebilir Katmanlı .svg Dışa Aktar",
  "Export Rasterized SVG (.png)": "Rasterleştirilmiş SVG Dışa Aktar (.png)",
  "Export Latest Video / Parallax (.mp4)":
    "Son Video / Paralaks Çıktısını Dışa Aktar (.mp4)",
  "Export Latest Audio Track": "Son Ses Parçasını Dışa Aktar",
  "Studio Roadmap": "Stüdyo Yol Haritası",
  "Craft Flow uses a modular studio architecture: RGBA layers from <strong>Extract</strong> and covers from <strong>SVG Editor</strong> feed directly into upcoming modules:":
    "Flow Düzenleyici modüler bir stüdyo mimarisi kullanır: <strong>Katmanlar</strong> modülünden çıkan RGBA katmanları ve <strong>SVG Düzenleyici</strong> kapakları doğrudan diğer modüllere aktarılır:",
  "Back to Studio": "Stüdyoya Dön",
  "Load Media / New Generation": "Medya Yükle / Yeni Üretim",
  "Source Audit & Trust Gate": "Kaynak Denetimi ve Güven Kapısı",
  "Tree SHA-256": "Dizin Ağacı SHA-256",
  "Copy SHA": "SHA Kopyala",
  "⚠️ Pack files changed during review (SHA updated)":
    "⚠️ İnceleme sırasında paket dosyaları değişti (SHA güncellendi)",
  "🚫 Unauditable binary file detected (trust blocked)":
    "🚫 Denetlenemeyen ikili (binary) dosya algılandı (güven engellendi)",
  "External Level 2 script packs containing binary files (.pyc / .so / non-UTF-8) cannot be audited in text and are blocked from trust approval.":
    "İkili dosyalar (.pyc / .so / UTF-8 olmayan) içeren harici Seviye 2 betik paketleri metin olarak denetlenemez ve güven onayına kapatılır.",
  "⚠️ Text files over 48 KB are truncated — load full source before approving trust.":
    "⚠️ 48 KB üzerindeki metin dosyaları kısaltıldı — güven vermeden önce tam kaynağı yükle.",
  "Load Full Source": "Tam Kaynağı Yükle",
  "Security notice: Level 2 scripts run with your <strong>local OS user permissions</strong> from a SHA-256 verified read-only run copy (API keys stripped, not an OS sandbox). Any file change alters the tree digest and automatically revokes trust.":
    "Güvenlik notu: Seviye 2 betikler, SHA-256 ile doğrulanmış salt-okunur bir çalışma kopyasından <strong>yerel işletim sistemi kullanıcı izinlerinle</strong> çalışır (API anahtarları temizlenir, OS sandbox değildir). Herhangi bir dosya değişikliği özet değerini değiştirir ve güveni otomatik olarak iptal eder.",
  "[truncated]": "[kısaltıldı]",
  "[Binary file — cannot display as plain text]":
    "[İkili dosya — düz metin olarak gösterilemez]",
  "Audited All Files · Trust This Digest":
    "Tüm Dosyalar İncelendi · Bu Özete Güven",
  "Load full text with zero binary files to approve":
    "Onaylamak için ikili dosya olmadan tam metni yükle",
  "Binary Blocked · Cannot Trust": "İkili Dosya Engellendi · Güvenilemez",
  "Load Full Source First": "Önce Tam Kaynağı Yükle",
  "Resolve save errors or conflicts in the top bar before creating a new project.":
    "Yeni proje oluşturmadan önce üst çubuktaki kaydetme hatalarını veya çakışmaları çöz.",
  "Craft Flow Project": "Flow Düzenleyici Projesi",
  "Failed to create project": "Proje oluşturulamadı",
  "Resolve save errors or conflicts before switching projects.":
    "Proje değiştirmeden önce kaydetme hatalarını veya çakışmaları çöz.",
  "Failed to switch project": "Proje değiştirilemedi",
  "Delete Project": "Projeyi Sil",
  "Project deleted": "Proje silindi",
  "Failed to delete project": "Proje silinemedi",
  "Project saved": "Proje kaydedildi",
  "Overwrote server version with your local draft":
    "Sunucu sürümünün üzerine yerel taslağın yazıldı",
  "Loaded latest server version": "En son sunucu sürümü yüklendi",
  "Synced latest project state": "Son proje durumu eşitlendi",
  "Sync failed": "Eşitleme başarısız",
  "Scan failed": "Tarama başarısız",
  "Path scan failed": "Yol taraması başarısız",
  "Add layer": "Katman ekle",
  "Enter an edit instruction for the selected layer first":
    "Önce seçili katman için bir düzenleme talimatı gir",
  "Double-click to edit": "Düzenlemek için çift tıkla",
  "Enter an edit prompt for this embedded image":
    "Bu gömülü görsel için bir düzenleme istemi gir",
  "Resolve save conflicts first.": "Önce kaydetme çakışmalarını çöz.",
  "Refresh the task list.": "Görev listesini yenile.",
  "Select the original music chat, connect and check for the track.":
    "Asıl müzik sohbetini seç, bağlan ve parçayı kontrol et.",
  "Copied. Review before sharing.": "Kopyalandı. Paylaşmadan önce gözden geçir.",
  "Copy the selected text manually.": "Seçili metni elle kopyala.",
  "Connecting Vertex AI": "Vertex AI Bağlanıyor",
  "Complete gcloud ADC sign-in in your browser — status syncs automatically":
    "Tarayıcıda gcloud ADC girişini tamamla — durum otomatik eşitlenir",
  "Vertex AI credentials refreshed": "Vertex AI kimlik bilgileri yenilendi",
  "Could not connect Vertex AI": "Vertex AI bağlanamadı",
  "Refreshed local OAuth & runtime status":
    "Yerel OAuth ve çalışma ortamı durumu yenilendi",
  "Model settings saved (legacy invalid Base URL remains blocked)":
    "Model ayarları kaydedildi (eski geçersiz Base URL engelli kalır)",
  "Copied pack tree SHA-256 digest": "Paket dizini SHA-256 özeti kopyalandı",
  "Copy failed — select digest manually":
    "Kopyalama başarısız — özeti elle seç",
  "Loading full source…": "Tam kaynak yükleniyor…",
  "Warning: pack source changed while loading full text — re-audit before trusting!":
    "Uyarı: Tam metin yüklenirken paket kaynağı değişti — güvenmeden önce tekrar incele!",
  "Failed to load full source": "Tam kaynak yüklenemedi",
  "Trusted this verified pack digest — ready to run!":
    "Doğrulanmış paket özetine güvenildi — çalıştırmaya hazır!",
  "Trust approval failed": "Güven onayı başarısız",
  "Host connection initialization failed":
    "Ana uygulama bağlantısı başlatılamadı",
  "This project was deleted elsewhere": "Bu proje başka bir yerden silinmiş",

  // flow-accounts.ts & flow-browser.ts
  "Project · ": "Proje · ",
  "Open https://flow.google.com/ in the Antigravity built-in browser for me to sign in, then stop. Do not generate or read sign-in data.":
    "Giriş yapabilmem için Antigravity yerleşik tarayıcısında https://flow.google.com/ adresini aç ve dur. Üretim yapma veya giriş verilerini okuma.",
  "The browser stopped. Check the conversation and your Flow project before trying anything else.":
    "Tarayıcı durduruldu. Başka bir şey denemeden önce sohbeti ve Flow projeni kontrol et.",
  "Price check stopped or expired. No generation submitted. Check credits again.":
    "Fiyat kontrolü durduruldu veya süresi doldu. Üretim gönderilmedi. Kredileri tekrar kontrol et.",
  "Your draft changed. Check the price again.":
    "Taslağın değişti. Fiyatı tekrar kontrol et.",
  "I confirmed one output. Recheck the project and price, submit once only if unchanged, and retrieve the original. Never retry.":
    "Tek bir çıktıyı onayladım. Projeyi ve fiyatı tekrar kontrol et, değişmediyse yalnızca bir kez gönder ve orijinali al. Asla yeniden deneme.",
  "Check the single-output cost on Google Flow in the built-in browser. Wait for my confirmation. Do not generate.":
    "Yerleşik tarayıcıda Google Flow üzerindeki tek çıktı maliyetini kontrol et. Onayımı bekle. Üretim yapma.",
  "Message delivery was not confirmed. Check the conversation and Flow. No automatic retry.":
    "Mesaj teslimi doğrulanamadı. Sohbeti ve Flow'u kontrol et. Otomatik yeniden deneme yapılmaz.",
  "Contacting assistant…": "Asistana ulaşılıyor…",
  "Waiting for the assistant to pick up the price check. Nothing submitted.":
    "Asistanın fiyat kontrolünü alması bekleniyor. Hiçbir şey gönderilmedi.",
  "Checking the price. On first use, sign in and select a project in the built-in browser.":
    "Fiyat kontrol ediliyor. İlk kullanımda yerleşik tarayıcıda giriş yap ve bir proje seç.",
  "Confirmed. Waiting for the final price check…":
    "Onaylandı. Son fiyat kontrolü bekleniyor…",
  "Handed to the assistant. Watch for download approval. Do not submit again.":
    "Asistana iletildi. İndirme onayını takip et. Tekrar gönderme.",
  "The assistant checks the price for one output and waits for confirmation.":
    "Asistan tek çıktı fiyatını kontrol eder ve onayını bekler.",
  "The assistant checks the price in the built-in browser and waits for confirmation.":
    "Asistan yerleşik tarayıcıda fiyatı kontrol eder ve onayını bekler.",
  "Confirmation shares your prompt with the assistant. Once you allow the download, Craft Flow will try to import this original from Downloads.":
    "Onayladığında istemin asistanla paylaşılır. İndirmeye izin verdiğinde Flow Düzenleyici bu orijinali İndirilenler'den içe aktarmayı dener.",
  "Message not confirmed. Open the address below manually.":
    "Mesaj doğrulanamadı. Aşağıdaki adresi elle aç.",
  "Requested the Flow page. Check credits as soon as you sign in.":
    "Flow sayfası istendi. Giriş yapar yapmaz kredileri kontrol edebilirsin.",
  "Choose + in the side panel, open this address and sign in, then return here.":
    "Yan panelden + seç, bu adresi açıp giriş yap ve buraya dön.",
  "Already signed in through the built-in browser? Enter a prompt to check credits.":
    "Yerleşik tarayıcıda zaten giriş yaptın mı? Krediyi kontrol etmek için bir istem gir.",
  "Ask the assistant to open Flow here":
    "Asistandan Flow'u burada açmasını iste",
  "Stopped waiting. This does not cancel a submission on Flow. Check the project.":
    "Bekleme durduruldu. Bu işlem Flow'daki gönderimi iptal etmez. Projeyi kontrol et.",

  // flow-studio.ts
  "Background checks paused. Resume in the original project.":
    "Arka plan kontrolleri duraklatıldı. Asıl projede devam et.",
  "Permission is still off. Once enabled, click Check again.":
    "İzin hâlâ kapalı. Açtıktan sonra Tekrar kontrol et'e tıkla.",
  "Check the project in Chrome.": "Chrome'daki projeyi kontrol et.",
  "The Flow page changed. Check the account again before confirming.":
    "Flow sayfası değişti. Onaylamadan önce hesabı tekrar kontrol et.",
  "Switch to the original Chrome window. Craft Flow will keep waiting.":
    "Asıl Chrome penceresine geç. Flow Düzenleyici beklemeye devam edecek.",
  "Open flow.google.com in your preferred Chrome window and bring the home page to the front. Then choose Use current Flow window again.":
    "İstediğin Chrome penceresinde flow.google.com'u aç ve ana sayfayı öne getir. Ardından Geçerli Flow penceresini kullan'a tekrar bas.",
  "Bring the project library to the front in Chrome, then choose Connect current project.":
    "Chrome'da proje kitaplığını öne getir, ardından Geçerli projeyi bağla'yı seç.",
  "Project creation is unconfirmed. Check the original window before creating anything else.":
    "Proje oluşturma doğrulanamadı. Başka bir şey oluşturmadan önce asıl pencereyi kontrol et.",
  "Open Chrome and try again.": "Chrome'u aç ve tekrar dene.",
  "Open Chrome and Antigravity normally, without choosing Run as administrator. Then check the connection again.":
    "Chrome ve Antigravity'yi yönetici olarak çalıştırmadan normal şekilde aç. Sonra bağlantıyı tekrar kontrol et.",
  "Open a regular Chrome window and choose Check again. If the problem persists, make sure you extracted and installed the complete Windows version of Craft Flow.":
    "Normal bir Chrome penceresi aç ve Tekrar kontrol et'e bas. Sorun sürerse Flow Düzenleyici'nin eksiksiz kurulduğundan emin ol.",
  "Generating in Flow": "Flow'da üretiliyor",
  "Flow showed an error. We’re still checking for the result. Please don’t retry.":
    "Flow bir hata gösterdi. Sonucu hâlâ kontrol ediyoruz. Lütfen tekrar deneme.",
  "Submitted, waiting for the result": "Gönderildi, sonuç bekleniyor",
  "Paused. Return to the original project to check it.":
    "Duraklatıldı. Kontrol etmek için asıl projeye dön.",
  "Progress checks paused. Check the original project without resubmitting.":
    "İlerleme kontrolleri duraklatıldı. Tekrar göndermeden asıl projeyi kontrol et.",
  "Could not verify the list of results. Check the original project.":
    "Sonuç listesi doğrulanamadı. Asıl projeyi kontrol et.",
  "Open the original project’s library in Chrome, then check for results here.":
    "Chrome'da asıl projenin kitaplığını aç, ardından sonuçları buradan kontrol et.",
  "Check the task again.": "Görevi tekrar kontrol et.",
  "Could not verify accounts. Check the connection again.":
    "Hesaplar doğrulanamadı. Bağlantıyı tekrar kontrol et.",
  "Your Flow account or project changed. Check the connection and request a new quote.":
    "Flow hesabın veya projen değişti. Bağlantıyı kontrol edip yeni fiyat al.",
  "The connection dropped during submission. Check Flow before creating again.":
    "Gönderim sırasında bağlantı koptu. Tekrar oluşturmadan önce Flow'u kontrol et.",
  "This recovery record is gone. Check your project and Downloads before importing or creating again.":
    "Bu kurtarma kaydı artık yok. İçe aktarmadan veya tekrar oluşturmadan önce projeni ve İndirilenler'i kontrol et.",
  "Quote expired. Check the cost again.":
    "Fiyat teklifinin süresi doldu. Maliyeti tekrar kontrol et.",
  "Connection lost. Reopen the project to check credits. Your prompt is still here.":
    "Bağlantı koptu. Krediyi kontrol etmek için projeyi yeniden aç. İstemin hâlâ burada.",
  "Could not reach Google Flow.": "Google Flow'a ulaşılamadı.",
  "Check your project and account again.":
    "Projeni ve hesabını tekrar kontrol et.",
  "Could not read available models.": "Kullanılabilir modeller okunamadı.",
  "Choose again": "Tekrar seç",
  "Mac Downloads": "Mac İndirilenler",
  "Windows Downloads": "Windows İndirilenler",
  "Import folder": "İçe aktarma klasörü",
  "Choosing…": "Seçiliyor…",
  "Folder unavailable. Choose a folder before generating.":
    "Klasöre erişilemiyor. Üretmeden önce bir klasör seç.",
  "Check Chrome Settings → Downloads → Location. Two folders named Downloads can be on different drives.":
    "Chrome Ayarları → İndirilenler → Konum bölümünü kontrol et. Farklı sürücülerde İndirilenler adlı iki klasör olabilir.",
  "Could not set the folder. Choose Chrome’s local download folder or reset to the default.":
    "Klasör ayarlanamadı. Chrome'un yerel indirme klasörünü seç veya varsayılana sıfırla.",
  "Image checks paused": "Görsel kontrolleri duraklatıldı",
  "Video checks paused": "Video kontrolleri duraklatıldı",
  "Check your last image": "Son görselini kontrol et",
  "Check your last video": "Son videonu kontrol et",
  "Stop recovery for this result?":
    "Bu sonuç için kurtarma durdurulsun mu?",
  "Clearing the local record ends tracking here. The job may continue in Flow and existing work will stay there.":
    "Yerel kaydı temizlemek buradaki takibi sonlandırır. İşlem Flow'da devam edebilir ve mevcut çalışmalar orada kalır.",
  "Switch back to the original local project to check for results. If there was no local project or it was deleted, download the original from Flow and drop it here. Verify the import before clearing the local record. Do not generate again.":
    "Sonuçları kontrol etmek için asıl yerel projeye dön. Yerel proje yoksa veya silindiyse orijinali Flow'dan indirip buraya bırak. Yerel kaydı temizlemeden önce içe aktarmayı doğrula. Tekrar üretme.",
  "After 7 days, download the result from Flow and drop it here.":
    "7 günden sonra sonucu Flow'dan indirip buraya bırak.",
  "Once the original project’s library appears in Chrome, refresh results here.":
    "Chrome'da asıl projenin kitaplığı açıldığında sonuçları buradan yenile.",
  "Open the original project, wait for its library, then refresh here.":
    "Asıl projeyi aç, kitaplığının yüklenmesini bekle, sonra buradan yenile.",
  "Flow is still working. Refresh later without resubmitting.":
    "Flow hâlâ çalışıyor. Tekrar göndermeden daha sonra yenile.",
  "A new result is visible, but its filename cannot be verified. Download the original from the project and choose Import media. No need to generate again.":
    "Yeni bir sonuç görünüyor ancak dosya adı doğrulanamıyor. Orijinali projeden indir ve Medya içe aktar'ı seç. Tekrar üretmene gerek yok.",
  "No new results found yet. Refresh later or check the original project.":
    "Henüz yeni sonuç bulunamadı. Daha sonra yenile veya asıl projeyi kontrol et.",
  "Check the title before importing.": "İçe aktarmadan önce başlığı kontrol et.",
  "The 30-minute automatic check has ended. Find results for 7 days after submission without creating again.":
    "30 dakikalık otomatik kontrol sona erdi. Gönderimden sonraki 7 gün boyunca tekrar oluşturmadan sonuçları bulabilirsin.",
  "Resume automatic checks within 30 minutes or find results manually for 7 days. No new charge.":
    "30 dakika içinde otomatik kontrollere devam et veya 7 gün boyunca sonuçları elle bul. Ek ücret alınmaz.",
  "Find results for 7 days after submission without creating again or spending credits.":
    "Gönderimden sonraki 7 gün boyunca tekrar oluşturmadan veya kredi harcamadan sonuçları bul.",
  "Find results until": "Sonuç bulma bitiş tarihi:",
  "If you tried downloading, check the project and download folder before importing again.":
    "İndirmeyi denediysen tekrar içe aktarmadan önce projeyi ve indirme klasörünü kontrol et.",
  "Choose result": "Sonuç seç",
  "Choose a result to import": "İçe aktarılacak bir sonuç seç",
  "Opening…": "Açılıyor…",
  "Windows preview": "Windows önizlemesi",
  "Create with credits": "Krediyle üret",
  "Waiting for your image": "Görselin bekleniyor",
  "Waiting for your video": "Videon bekleniyor",
  "Closing this panel keeps checks and automatic import running for up to 30 minutes after submission. Keep Antigravity and the Chrome project open.":
    "Bu paneli kapatsan bile gönderimden sonra 30 dakikaya kadar kontroller ve otomatik içe aktarma sürer. Antigravity ve Chrome projesini açık tut.",
  "Craft Flow will try to import your result. Keep the project tab open in Chrome. Closing this panel pauses checks. Resume within 30 minutes of submission.":
    "Flow Düzenleyici sonucunu içe aktarmayı deneyecek. Chrome'da proje sekmesini açık tut. Bu paneli kapatmak kontrolleri duraklatır; 30 dakika içinde devam edebilirsin.",
  "After a restart or a wait over 30 minutes, use the same account and project to find results within 7 days of submission. No resubmission needed.":
    "Yeniden başlatmadan veya 30 dakikayı aşan beklemeden sonra, gönderimden itibaren 7 gün içinde aynı hesap ve projeyle sonuçları bulabilirsin. Tekrar göndermen gerekmez.",
  "Import the result or confirm that you want to stop recovery before switching accounts.":
    "Hesap değiştirmeden önce sonucu içe aktar veya kurtarmayı durdurmak istediğini onayla.",
  "You can also drop the original here.": "Orijinali buraya da bırakabilirsin.",
  "Open the correct Flow project in Chrome and use Check connection before checking the cost.":
    "Chrome'da doğru Flow projesini aç ve maliyeti kontrol etmeden önce Bağlantıyı kontrol et'e bas.",
  "Other connection options": "Diğer bağlantı seçenekleri",
  "Use built-in browser": "Yerleşik tarayıcıyı kullan",
  "Check extension": "Uzantıyı kontrol et",
  "Use your Google account": "Google hesabını kullan",
  "Direct · ": "Doğrudan · ",
  "Keep the project tab selected in Chrome and leave its window open without minimizing it.":
    "Chrome'da proje sekmesini seçili tut ve pencereyi küçültmeden açık bırak.",
  "Chrome can stay in the background. Keep the project tab selected and the window unminimized.":
    "Chrome arka planda kalabilir. Proje sekmesini seçili ve pencereyi küçültülmemiş tut.",
  "In an existing Antigravity conversation, choose ⋯ → Plugins → Craft Flow to check prices and create with the built-in browser. Or create on Flow and drop the result here.":
    "Mevcut bir Antigravity sohbetinde yerleşik tarayıcıyla fiyat kontrolü ve üretim için ⋯ → Plugins → Flow Düzenleyici yolunu seç. Veya Flow'da üretip sonucu buraya bırak.",
  "This project could not be remembered. Reconnect after restarting.":
    "Bu proje hatırlanamadı. Yeniden başlattıktan sonra tekrar bağlan.",
  "Open website ↗": "Siteyi aç ↗",
  "Disconnect and forget": "Bağlantıyı kes ve unut",
  "Disconnect": "Bağlantıyı kes",
  "Use current project without extension":
    "Geçerli projeyi uzantısız kullan",
  "Direct mode requires Mac Accessibility access to control other apps. Check the connection again after granting access.":
    "Doğrudan mod, diğer uygulamaları kontrol etmek için Mac Erişilebilirlik izni gerektirir. İzin verdikten sonra bağlantıyı tekrar kontrol et.",
  "Import first image": "İlk görseli içe aktar",
  "Import original": "Orijinali içe aktar",
  "Import first video": "İlk videoyu içe aktar",
  "Model": "Model",
  "Refresh models": "Modelleri yenile",
  "Choose project image": "Proje görseli seç",
  "Choose project video": "Proje videosu seç",
  "Import image": "Görsel içe aktar",
  "Import video": "Video içe aktar",
  "First video": "İlk video",
  "Also import the original after generation":
    "Üretimden sonra orijinali de içe aktar",
  "Each original download checks new filenames in Downloads for up to 60 seconds. Only the matching new MP4 is imported.":
    "Her orijinal indirmede İndirilenler içindeki yeni dosya adları 60 saniyeye kadar izlenir. Yalnızca eşleşen yeni MP4 içe aktarılır.",
  "Image prompt": "Görsel istemi",
  "Video prompt": "Video istemi",
  "Describe the image…": "Görseli tarif et…",
  "Describe motion, camera and audio…": "Hareketi, kamerayı ve sesi tarif et…",
  "Checking selects this model and one output. Confirm before submitting.":
    "Kontrol bu modeli ve tek çıktıyı seçer. Göndermeden önce sen onaylarsın.",
  "Checking sets the project mode and output count to one. Confirm before submitting.":
    "Kontrol proje modunu ve çıktı sayısını bire ayarlar. Göndermeden önce sen onaylarsın.",
  "Uses the Flow account in Chrome. Confirm one output within 2 minutes.":
    "Chrome'daki Flow hesabını kullanır. 2 dakika içinde tek çıktıyı onayla.",
  "Choose the folder where Chrome saves downloads. Images go to layers and videos to the timeline.":
    "Chrome'un indirmeleri kaydettiği klasörü seç. Görseller katmanlara, videolar zaman çizelgesine gider.",
  "Originals go to your layers or timeline. Use the Downloads folder in Chrome.":
    "Orijinaller katmanlarına veya zaman çizelgene gider. Chrome'daki İndirilenler klasörünü kullan.",
  "Use Chrome": "Chrome Kullan",
  "You can also drop a downloaded image or MP4 here.":
    "İndirilmiş bir görseli veya MP4'ü buraya da bırakabilirsin.",
  "Permissions, credits and local data": "İzinler, krediler ve yerel veriler",
  "Craft Flow uses Windows UI Automation to operate the Flow page in Chrome. You handle sign-in and verification. Flow charges credits for generation. Your folder preference stays on this PC and leaves Chrome settings unchanged.":
    "Flow Düzenleyici, Chrome'daki Flow sayfasını yönetmek için Windows UI Automation kullanır. Giriş ve doğrulamayı sen yaparsın. Kredi harcaması Flow tarafından yapılır. Klasör tercihin bu bilgisayarda kalır.",
  "Craft Flow checks the email and credits shown in Flow, never passwords or cookies. This device remembers a masked email, account hash, last project ID and optional numeric path per connected account. Look up results for 7 days after submission, with automatic checks for the first 30 minutes. Later checks try to clear expired records. Imports match new filenames in the download folder for up to 60 seconds.":
    "Flow Düzenleyici yalnızca Flow'da görünen e-postayı ve krediyi okur; şifre veya çerez almaz. Cihazda maskelenmiş e-posta, hesap özeti, son proje kimliği ve isteğe bağlı sayısal yol saklanır. Sonuçlar ilk 30 dakika otomatik, toplam 7 gün boyunca bulunabilir.",

  // flow-tasks.ts
  "Install or open Google Chrome.": "Google Chrome'u kur veya aç.",
  "Open Chrome and Antigravity without administrator privileges.":
    "Chrome ve Antigravity'yi yönetici ayrıcalıkları olmadan aç.",
  "Allow Antigravity in System Settings → Privacy & Security → Accessibility.":
    "Sistem Ayarları → Gizlilik ve Güvenlik → Erişilebilirlik altından Antigravity'ye izin ver.",
  "Could not check Chrome. Recheck the desktop components.":
    "Chrome kontrol edilemedi. Masaüstü bileşenlerini tekrar kontrol et.",
  "Choose your Chrome download folder in the Google Flow panel.":
    "Google Flow panelinde Chrome indirme klasörünü seç.",
  "Video import unavailable. Check media components or install FFmpeg and FFprobe.":
    "Video içe aktarma kullanılamıyor. Medya bileşenlerini kontrol et veya FFmpeg ve FFprobe kur.",
  "Chrome & access": "Chrome ve erişim",
  "Downloads": "İndirmeler",
  "Video import": "Video içe aktarma",
  "Video import is ready. Full timeline export also needs FFmpeg and FFprobe.":
    "Video içe aktarma hazır. Tam zaman çizelgesi dışa aktarımı için FFmpeg ve FFprobe de gerekir.",
  "Imported": "İçe aktarıldı",
  "Download incomplete. Check your folder.":
    "İndirme tamamlanamadı. Klasörünü kontrol et.",
  "Flow showed an error. Check the original project before resubmitting.":
    "Flow bir hata gösterdi. Tekrar göndermeden önce asıl projeyi kontrol et.",
  "Flow showed an error. Still checking. Please don’t retry.":
    "Flow bir hata gösterdi. Hâlâ kontrol ediliyor. Lütfen yeniden deneme.",
  "Retrieving the original. Waiting for import to finish.":
    "Orijinal alınıyor. İçe aktarmanın bitmesi bekleniyor.",
  "Check the original account and project window.":
    "Asıl hesabı ve proje penceresini kontrol et.",
  "No unique match. Review the original.":
    "Tekil eşleşme yok. Orijinali incele.",
  "Submission unverified. Check Flow first.":
    "Gönderim doğrulanamadı. Önce Flow'u kontrol et.",
  "Check interrupted. Review the original project.":
    "Kontrol kesintiye uğradı. Asıl projeyi incele.",
  "Local tracking stopped": "Yerel takip durduruldu",
  "Download attempted. Check the original.":
    "İndirme denendi. Orijinali kontrol et.",
  "Automatic checks ended. Review available.":
    "Otomatik kontroller bitti. İnceleme hazır.",
  "Submission unconfirmed. Do not resubmit.":
    "Gönderim onaylanmadı. Tekrar gönderme.",
  "Needs review": "İnceleme gerekiyor",
  "Checking in background": "Arka planda kontrol ediliyor",
  "Importing": "İçe aktarılıyor",
  "Waiting for result": "Sonuç bekleniyor",
  "Generating": "Üretiliyor",
  "Flow tasks": "Flow görevleri",
  "Music": "Müzik",
  "Open music": "Müziği aç",
  "Review": "İncele",
  "Open project": "Projeyi aç",
  "Original project unavailable": "Asıl projeye erişilemiyor",
  " · Review until ": " · İnceleme son tarihi: ",
  "Could not load tasks. Refresh to retry.":
    "Görevler yüklenemedi. Yeniden denemek için yenile.",
  "Reading local records…": "Yerel kayıtlar okunuyor…",
  "This list uses local records. Taking over pauses background checks without resubmitting.":
    "Bu liste yerel kayıtları kullanır. Devralmak tekrar göndermeden arka plan kontrollerini duraklatır.",
  "Some records are unavailable. Check Flow before creating again.":
    "Bazı kayıtlara ulaşılamıyor. Tekrar oluşturmadan önce Flow'u kontrol et.",
  "Pending": "Bekleyenler",
  "No pending imports.": "Bekleyen içe aktarma yok.",
  "Recent activity": "Son etkinlikler",
  "Future import results will appear here.":
    "Gelecekteki içe aktarma sonuçları burada görünecek.",

  // google-account.ts & google-flow.ts
  "Connect profile": "Profil bağla",
  "Signing in…": "Giriş yapılıyor…",
  "This build needs a valid Google sign-in client. Contact the Craft Flow publisher.":
    "Bu derleme geçerli bir Google giriş istemcisi gerektirir. Flow Düzenleyici yayıncısıyla iletişime geç.",
  "Could not open the default browser. Check your system settings and retry.":
    "Varsayılan tarayıcı açılamadı. Sistem ayarlarını kontrol edip tekrar dene.",
  "Sign-in timed out. Choose your Google account again.":
    "Giriş zaman aşımına uğradı. Google hesabını tekrar seç.",
  "Your session expired. Sign in again.":
    "Oturumun süresi doldu. Tekrar giriş yap.",
  "Could not verify this Google account. Try again.":
    "Bu Google hesabı doğrulanamadı. Tekrar dene.",
  "Finish signing in in the other window first.":
    "Önce diğer penceredeki girişi tamamla.",
  "Could not keep you signed in. Reconnect your Google account.":
    "Oturum açık tutulamadı. Google hesabını yeniden bağla.",
  "Check permissions for the Craft Flow data directory.":
    "Flow Düzenleyici veri klasörü izinlerini kontrol et.",
  "Your account changed in another window. Try again.":
    "Hesabın başka bir pencerede değişti. Tekrar dene.",
  "Unable to connect to Google or verify your account. Try again.":
    "Google'a bağlanılamadı veya hesabın doğrulanamadı. Tekrar dene.",
  "Craft Flow profile": "Flow Düzenleyici profili",
  "Choose an account in your browser": "Tarayıcında bir hesap seç",
  "Craft Flow will update automatically.":
    "Flow Düzenleyici otomatik güncellenecek.",
  "This profile displays your name and email. Projects and settings stay on this device. To use your credits, select Google Flow in the toolbar.":
    "Bu profil adını ve e-postanı gösterir. Projeler ve ayarlar bu cihazda kalır. Kredilerini kullanmak için araç çubuğundan Google Flow'u seç.",
  "Cancel sign-in": "Girişi iptal et",
  "Sign out": "Çıkış yap",
  "Try again": "Tekrar dene",
  "Your Craft Flow profile expired. Google Flow sign-in is unaffected.":
    "Flow Düzenleyici profilinin süresi doldu. Google Flow oturumun bundan etkilenmez.",
  "Craft Flow profile disconnected": "Flow Düzenleyici profil bağlantısı kesildi",
  "Craft Flow profile connected": "Flow Düzenleyici profili bağlandı",
  "Your Craft Flow profile is optional. For membership credits, select Google Flow in the toolbar.":
    "Flow Düzenleyici profili isteğe bağlıdır. Üyelik kredileri için araç çubuğundan Google Flow'u seç.",
  "Copy prompt & open externally ↗": "İstemi kopyala ve dışarıda aç ↗",
  "Open in external browser ↗": "Harici tarayıcıda aç ↗",
  "Prompt copied. Paste it in Flow and confirm generation.":
    "İstem kopyalandı. Flow'a yapıştır ve üretimi onayla.",
  "Copy the selected prompt manually and paste it into Flow.":
    "Seçili istemi elle kopyala ve Flow'a yapıştır.",
  "Open https://flow.google.com/ in your browser.":
    "Tarayıcında https://flow.google.com/ adresini aç.",
  "Could not read the file": "Dosya okunamadı",
  "Choose a PNG, JPEG, WebP or MP4.": "PNG, JPEG, WebP veya MP4 seç.",
  "Video import was interrupted. Please try again.":
    "Video içe aktarma kesintiye uğradı. Lütfen tekrar dene.",

  // audio-panel.ts
  "Track saved and added to the timeline.":
    "Parça kaydedildi ve zaman çizelgesine eklendi.",
  "Track saved. Existing timeline music was kept.":
    "Parça kaydedildi. Zaman çizelgesindeki mevcut müzik korundu.",
  "unknown": "bilinmiyor",
  "Music description": "Müzik açıklaması",
  "Connect current music chat": "Geçerli müzik sohbetini bağla",
  "Find existing track": "Mevcut parçayı bul",
  "If your chat is already open in Chrome, connect here. From the homepage, choose Open Flow Music to enter the studio. Sign in only if prompted.":
    "Sohbetin Chrome'da zaten açıksa buradan bağlan. Ana sayfadan stüdyoya girmek için Flow Music'i Aç'a tıkla. Yalnızca istenirse giriş yap.",
  "Import this MP3": "Bu MP3'ü içe aktar",
  "Check the last song in this chat and confirm within two minutes. Download waits up to 60 seconds. No new generation.":
    "Bu sohbetteki son şarkıyı kontrol et ve iki dakika içinde onayla. İndirme 60 saniyeye kadar bekler. Yeni üretim yapılmaz.",
  "Model unknown": "Model bilinmiyor",
  "Google One access is pending. To use your benefits, grant access on the site and reconnect.":
    "Google One erişimi bekliyor. Haklarını kullanmak için sitede erişim verip yeniden bağlan.",
  "Only a unique MP3 match is downloaded. Craft Flow watches for that download alone for up to 60 seconds. If the timeline already has music, the new track stays in Project tracks. Otherwise it goes straight to the timeline.":
    "Yalnızca tekil MP3 eşleşmesi indirilir. Flow Düzenleyici bu indirmeyi 60 saniyeye kadar izler. Zaman çizelgesinde zaten müzik varsa yeni parça Proje parçalarında kalır, yoksa doğrudan zaman çizelgesine eklenir.",
  "You can switch panels. Keep the original Chrome chat selected for checks over the next 30 minutes. A manual check takes over.":
    "Paneller arasında geçiş yapabilirsin. Önümüzdeki 30 dakika boyunca kontroller için asıl Chrome sohbetini seçili tut. Elle kontrol devralır.",
  "Waiting to retrieve your music automatically. Keep this panel open and the original Chrome chat selected. Checking manually stops automatic checks.":
    "Müziğin otomatik alınması bekleniyor. Bu paneli açık ve asıl Chrome sohbetini seçili tut. Elle kontrol otomatik kontrolleri durdurur.",
  "Select the original chat and check for your track, or import it manually.":
    "Asıl sohbeti seçip parçanı kontrol et veya elle içe aktar.",
  "Stopping tracking prevents retrieval here. Creation on the site will continue.":
    "Takibi durdurmak buradan almayı engeller. Sitedeki üretim devam eder.",
  "Draft ready on the site. Check your account and description. Sending may spend music credits and starts automatic retrieval.":
    "Taslak sitede hazır. Hesabını ve açıklamanı kontrol et. Göndermek müzik kredisi harcayabilir ve otomatik alımı başlatır.",
  "Choose Lyria 4 on the site and reconnect.":
    "Sitede Lyria 4'ü seç ve yeniden bağlan.",
  "Choose Lyria 4 on the site, generate and download your track, then import it here. Google One access is optional. Music credits are separate from image and video credits.":
    "Sitede Lyria 4'ü seç, parçanı üretip indir ve buraya içe aktar. Google One erişimi isteğe bağlıdır. Müzik kredileri görsel ve video kredilerinden ayrıdır.",
  "Your custom gateway sets the actual price.":
    "Gerçek fiyatı özel ağ geçidin belirler.",
  "Gemini API charges $0.10 per generation or edit. Membership credits do not apply.":
    "Gemini API, üretim veya düzenleme başına $0.10 ücretlendirir. Üyelik kredileri geçerli değildir.",
  "Vertex AI bills separately from membership credits.":
    "Vertex AI, üyelik kredilerinden ayrı faturalandırılır.",
  "Gemini API charges $0.08 per generation. Membership credits do not apply.":
    "Gemini API, üretim başına $0.08 ücretlendirir. Üyelik kredileri geçerli değildir.",
  "Change the drums at 0:20–0:30 to light percussion. Keep the melody.":
    "0:20–0:30 arasındaki davulları hafif perküsyona çevir. Melodiyi koru.",
  "Describe the sound, e.g. warm synth pads and a gradually building beat":
    "Sesi tarif et, örn. sıcak synth pad'ler ve giderek yükselen bir ritim",
  "Original track unavailable. Exit editing.":
    "Orijinal parça kullanılamıyor. Düzenlemeden çık.",
  "The file is sent to your configured API only when you generate.":
    "Dosya yalnızca üretim başlattığında yapılandırılan API'ye gönderilir.",
  "No vocals. 3–30 sec recommended · MP3 / WAV ≤ 6 MiB":
    "Vokal yok. 3–30 sn önerilir · MP3 / WAV ≤ 6 MiB",
  "Uses your Gemini key for this request only. Other tools stay on Vertex. ":
    "Yalnızca bu istek için Gemini anahtarını kullanır. Diğer araçlar Vertex'te kalır. ",
  " Requires a paid Gemini API key.": " Ücretli bir Gemini API anahtarı gerektirir.",
  "Gemini 3.8 Flash TTS · WAV voiceover, billed through the API.":
    "Gemini 3.8 Flash TTS · WAV seslendirme, API üzerinden faturalandırılır.",
  "Could not read the audio file.": "Ses dosyası okunamadı.",
  "The project changed. Operation stopped.": "Proje değişti. İşlem durduruldu.",
  "Import interrupted. Choose your file again.":
    "İçe aktarma kesintiye uğradı. Dosyanı tekrar seç.",
  "Audio import incomplete.": "Ses içe aktarma tamamlanamadı.",
  "Check API settings first.": "Önce API ayarlarını kontrol et.",
  "The original track is unavailable for editing.":
    "Orijinal parça düzenleme için kullanılamıyor.",
  "Enter a voiceover script.": "Bir seslendirme metni gir.",
  "Enter edit instructions.": "Düzenleme talimatlarını gir.",
  "Describe the music.": "Müziği tarif et.",
  "Flow Music · Importing local music": "Flow Music · Yerel müzik içe aktarılıyor",
  "Generating voiceover with Gemini 3.8 Flash TTS":
    "Gemini 3.8 Flash TTS ile seslendirme üretiliyor",
  "This can take a few minutes. Please submit only once.":
    "Bu birkaç dakika sürebilir. Lütfen yalnızca bir kez gönder.",
  "No track returned. Check the original project.":
    "Parça dönmedi. Asıl projeyi kontrol et.",
  "Track saved. Return to the original project to view it.":
    "Parça kaydedildi. Görüntülemek için asıl projeye dön.",
  "Track saved. Preview is unavailable. Try listening again later.":
    "Parça kaydedildi. Önizleme kullanılamıyor. Daha sonra tekrar dinlemeyi dene.",
  "Local track imported.": "Yerel parça içe aktarıldı.",
  "New track saved.": "Yeni parça kaydedildi.",
  "Audio operation failed.": "Ses işlemi başarısız oldu.",
  "Confirmation expired. Review and clear the draft on the site, then reconnect.":
    "Onay süresi doldu. Sitedeki taslağı inceleyip temizle, sonra yeniden bağlan.",
  "Checking current chat": "Geçerli sohbet kontrol ediliyor",
  "Importing track": "Parça içe aktarılıyor",
  "Connecting to music chat": "Müzik sohbetine bağlanılıyor",
  "Preparing draft": "Taslak hazırlanıyor",
  "Sending once. Do not resubmit.": "Bir kez gönderiliyor. Tekrar gönderme.",
  "Checking track and download": "Parça ve indirme kontrol ediliyor",
  "Stopping local tracking": "Yerel takip durduruluyor",
  "Flow Music soundtrack": "Flow Music film müziği",
  "Could not create a local project.": "Yerel proje oluşturulamadı.",
  "Could not verify this music request. Reconnect to check.":
    "Bu müzik isteği doğrulanamadı. Kontrol etmek için yeniden bağlan.",
  "Draft prepared, not sent. Review and send on the site, then import the track manually.":
    "Taslak hazırlandı, gönderilmedi. Sitede inceleyip gönder, ardından parçayı elle içe aktar.",
  "Local tracking stopped. Creation on the site is unaffected.":
    "Yerel takip durduruldu. Sitedeki üretim etkilenmez.",
  "Sent once. Do not send again.": "Bir kez gönderildi. Tekrar gönderme.",
  "No matching track yet. Do not resend.":
    "Henüz eşleşen parça yok. Tekrar gönderme.",
  "Track saved. Your existing timeline music was kept. Switch it in Project tracks.":
    "Parça kaydedildi. Zaman çizelgesindeki mevcut müziğin korundu. Proje parçalarından değiştirebilirsin.",
  "Track saved. Add it to the timeline from Project tracks.":
    "Parça kaydedildi. Proje parçalarından zaman çizelgesine ekleyebilirsin.",
  "Track saved. Preview unavailable.":
    "Parça kaydedildi. Önizleme kullanılamıyor.",
  "Automatic checks stopped. Check the original chat and your downloads before trying again.":
    "Otomatik kontroller durduruldu. Tekrar denemeden önce asıl sohbeti ve indirmelerini kontrol et.",
  "Send status uncertain. Reconnect and check the original chat before sending again.":
    "Gönderim durumu belirsiz. Tekrar göndermeden önce yeniden bağlanıp asıl sohbeti kontrol et.",
  "Check the draft on the site, then reconnect.":
    "Sitedeki taslağı kontrol et, ardından yeniden bağlan.",
  "Music operation failed.": "Müzik işlemi başarısız oldu.",
  "Description changed. Clear the previous draft on the site before preparing again.":
    "Açıklama değişti. Tekrar hazırlamadan önce sitedeki önceki taslağı temizle.",
  "Could not open Flow Music.": "Flow Music açılamadı.",
  "Preview is unavailable. Please try again later.":
    "Önizleme kullanılamıyor. Lütfen daha sonra tekrar dene.",
  "No unique match yet. Check later or import manually. Do not resend.":
    "Henüz tekil eşleşme yok. Daha sonra kontrol et veya elle içe aktar. Tekrar gönderme.",
  "Check the original chat and your downloads before trying again.":
    "Tekrar denemeden önce asıl sohbeti ve indirmelerini kontrol et.",
  "Kore · Calm & Articulate": "Kore · Sakin ve Anlaşılır",
  "Puck · Bright & Natural": "Puck · Canlı ve Doğal",
  "Charon · Deep & Resonant": "Charon · Derin ve Tok",
  "Aoede · Warm Narrator": "Aoede · Sıcak Anlatıcı",
  "Fenrir · Cinematic Trailer": "Fenrir · Sinematik Fragman",
  "Zephyr · Crisp & Airy": "Zephyr · Berrak ve Hafif",
  "Leda · Soft & Relaxed": "Leda · Yumuşak ve Rahat",
  "Orus · Sharp Broadcast": "Orus · Net Yayıncı",

  // flows-panel.ts
  "Install curated pipelines from Plaza, or manage local packs in <span class=\"mono\">~/.craft-flow/workflows/</span>.":
    "Plaza'dan seçili iş akışlarını kur veya <span class=\"mono\">~/.craft-flow/workflows/</span> altındaki yerel paketleri yönet.",
  "Create Custom Flow Pack (saved to ~/.craft-flow/workflows/)":
    "Özel Akış Paketi Oluştur (~/.craft-flow/workflows/ altına kaydedilir)",
  "Or ask in Antigravity chat: \"Create a Craft Flow workflow for ...\" — the agent writes the steps or script and hot-reloads it.":
    "Veya Antigravity sohbetinde şöyle iste: \"... için bir Flow Düzenleyici iş akışı oluştur\" — ajan adımları veya betiği yazıp anında yükler.",
  "Retro Polaroid Frame": "Retro Polaroid Çerçeve",
  "One-line workflow description…": "Tek satırlık iş akışı açıklaması…",
  "No workflows installed yet. Open Workflow Plaza above to install curated packs.":
    "Henüz kurulu iş akışı yok. Seçili paketleri kurmak için yukarıdan İş Akışı Plaza'sını aç.",
  "Reuses layers from the active project with an automatic pre-run backup":
    "Çalıştırmadan önce otomatik yedek alarak etkin projedeki katmanları yeniden kullanır",
  "Creates an isolated new project without modifying your current layers":
    "Mevcut katmanlarını değiştirmeden yalıtılmış yeni bir proje oluşturur",
  "Outputs attach automatically to the project for 1-click handoff to Extract, Parallax, SVG, or Scene Builder.":
    "Çıktılar Katmanlar, Paralaks, SVG veya Sahne Kurucu'ya tek tıkla aktarım için projeye otomatik bağlanır.",
  "Configure parameters and click Run to preview generated images and video here.":
    "Parametreleri ayarla ve üretilen görselleri/videoları burada önizlemek için Çalıştır'a tıkla.",
  "Install failed": "Kurulum başarısız",
  "Overwrite existing local workflow?":
    "Mevcut yerel iş akışının üzerine yazılsın mı?",
  "Overwrite & Install": "Üzerine Yaz ve Kur",
  "Uninstall failed": "Kaldırma başarısız",
  "Uninstall Workflow": "İş Akışını Kaldır",
  "Failed to load source": "Kaynak yüklenemedi",
  "Paste an HTTPS GitHub URL or local directory path first":
    "Önce bir HTTPS GitHub URL'si veya yerel klasör yolu yapıştır",
  "Importing external Flow Pack": "Harici Akış Paketi içe aktarılıyor",
  "Overwrite & Import": "Üzerine Yaz ve İçe Aktar",
  "Unpinned from left rail": "Sol çubuktan sabitleme kaldırıldı",
  "Pinned to left rail": "Sol çubuğa sabitlendi",
  "Action failed": "İşlem başarısız",
  "Enter an English slug ID (e.g. polaroid-3d)":
    "İngilizce bir slug kimliği gir (örn. polaroid-3d)",
  "Failed to create workflow": "İş akışı oluşturulamadı",
  "Failed to read image": "Görsel okunamadı",
  "Failed to upload image": "Görsel yüklenemedi",
  "Running on active project (auto-backed up before run)":
    "Etkin proje üzerinde çalıştırılıyor (öncesinde otomatik yedeklendi)",
  "Running in an isolated new project (current layers preserved)":
    "Yalıtılmış yeni projede çalıştırılıyor (mevcut katmanlar korundu)",
  "Workflow completed!": "İş akışı tamamlandı!",
  "Workflow failed": "İş akışı başarısız",
  "Run Flow": "Akışı Çalıştır",
  "Pinned Flow": "Sabitlenmiş Akış",

  // studio-panels.ts
  "e.g., Mascot Ginger / Vermilion Style Card":
    "örn. Maskot Tarçın / Kırmızı Stil Kartı",
  "Local image path (or upload above)":
    "Yerel görsel yolu (veya yukarıdan yükle)",
  "/path/to/image.png": "/dosya/yolu/gorsel.png",
  "No references yet. Upload character sheets, product cutouts, or style cards to lock consistency across all NB3 modules.":
    "Henüz referans yok. Tüm NB3 modüllerinde tutarlılığı korumak için karakter sayfaları, ürün kesimleri veya stil kartları yükle.",
  "Reference added and enabled": "Referans eklendi ve etkinleştirildi",
  "Failed to add reference": "Referans eklenemedi",
  "Enter a local image path or click Add Reference":
    "Yerel bir görsel yolu gir veya Referans Ekle'ye tıkla",
  "Reference removed": "Referans kaldırıldı",
  "Extract at least 2 RGBA layers in <strong>Extract</strong> first to generate a 2.5D parallax video.":
    "2.5D paralaks videosu üretmek için önce <strong>Katmanlar</strong> bölümünde en az 2 RGBA katman ayrıştır.",
  "Rendering 2.5D Parallax MP4": "2.5D Paralaks MP4 Oluşturuluyor",
  "Compositing depth planes and encoding H.264 via FFmpeg":
    "Derinlik düzlemleri birleştiriliyor ve FFmpeg ile H.264 kodlanıyor",
  "Render failed": "Oluşturma başarısız",
  "Pick 1 background + foreground images. Nano Banana 3 auto-cuts transparent foregrounds onto the layer canvas for layout and one-click Polish.":
    "1 arka plan + ön plan görselleri seç. Nano Banana 3 yerleşim ve tek tıkla Cilalama için şeffaf ön planları otomatik kesip tuvale yerleştirir.",
  "BG · ": "Arka Plan · ",
  "Pick from workspace below or upload 2–6 images (1st = background, rest auto-cut into transparent foregrounds)":
    "Aşağıdaki çalışma alanından seç veya 2–6 görsel yükle (1. = arka plan, diğerleri otomatik şeffaf ön plana kesilir)",
  "Auto-cutout foregrounds to transparent RGBA":
    "Ön planları otomatik şeffaf RGBA olarak kes",
  "Run AI lighting Polish after collage":
    "Kolajdan sonra YZ ışık cilalaması çalıştır",
  "Failed to upload collage images": "Kolaj görselleri yüklenemedi",
  "Building RGBA Collage": "RGBA Kolaj Oluşturuluyor",
  "Cutting out foregrounds and placing layers on canvas":
    "Ön planlar kesiliyor ve katmanlar tuvale yerleştiriliyor",
  "Collage ready! Drag, resize layers, or click Polish to unify lighting.":
    "Kolaj hazır! Katmanları sürükle, boyutlandır veya ışığı eşitlemek için Cilala'ya tıkla.",
  "Collage failed": "Kolaj oluşturulamadı",
  "Generates native transparent RGBA sheets with Nano Banana 3 and auto-slices each sticker into an individual PNG.":
    "Nano Banana 3 ile doğal şeffaf RGBA sayfaları üretir ve her çıkartmayı ayrı bir PNG olarak dilimler.",
  "Describe your sticker theme, e.g., a chubby orange cat in black-rim glasses sipping iced coffee, 4 daily moods: Let's Go, Slacking, Off Work, Nice…":
    "Çıkartma temanı tarif et, örn. siyah çerçeveli gözlüklü tombul turuncu kedi buzlu kahve içerken, 4 günlük ruh hali…",
  "Generate & Auto-Slice": "Üret ve Otomatik Dilimle",
  "Generating & Auto-Slicing Stickers":
    "Çıkartmalar Üretiliyor ve Dilimleniyor",
  "Nano Banana 3 native RGBA generation + connected-component slicing":
    "Nano Banana 3 doğal RGBA üretimi + bağlı bileşen dilimleme",
  "Sticker generation failed": "Çıkartma üretimi başarısız",
  "Image Brush · Sketch-to-Image": "Görsel Fırça · Eskizden Görsele",
  "Paint color blocks or loose sketches on the left canvas (with optional base image), then render high-res artwork with Nano Banana 3.":
    "Sol tuvalde renk blokları veya serbest eskizler çiz (isteğe bağlı taban görselle), ardından Nano Banana 3 ile yüksek çözünürlüklü görsel üret.",
  "Load Base": "Taban Yükle",
  "Clear Canvas": "Tuvali Temizle",
  "Eraser": "Silgi",
  "Faithful to Sketch": "Eskize Sadık",
  "Balanced": "Dengeli",
  "Creative": "Yaratıcı",
  "Sketch Input": "Eskiz Girdisi",
  "Output": "Çıktı",
  "Sketch a few strokes, then click Render from Sketch below":
    "Birkaç fırça darbesi çiz, ardından aşağıdaki Eskizden Üret'e tıkla",
  "Describe the target style and materials (e.g., cinematic clay miniature, sunset silhouette beach, Japanese watercolor)…":
    "Hedef stili ve malzemeleri tarif et (örn. sinematik kil minyatür, gün batımı sahil silüeti, Japon suluboyası)…",
  "Render from Sketch": "Eskizden Üret",
  "Failed to upload base image": "Taban görseli yüklenemedi",
  "Draw a few strokes on the canvas first": "Önce tuvale birkaç çizgi çiz",
  "Rendering Image Brush": "Görsel Fırça İşleniyor",
  "Nano Banana 3 blending sketch composition and lighting":
    "Nano Banana 3 eskiz kompozisyonunu ve ışığı harmanlıyor",
  "Sketch rendered!": "Eskiz oluşturuldu!",
  "Heirloom Tomato": "Köy Domatesi",
  "Amber Glass": "Kehribar Cam",
  "Blue Porcelain": "Mavi Porselen",
  "Liquid Chrome": "Sıvı Krom",
  "Sunlit Clouds": "Güneşli Bulutlar",
  "Form Fill · Sculpted Typography": "Biçim Dolgu · Heykelsi Tipografi",
  "Enter text and a material to sculpt legible, tactile 3D typography with Nano Banana 3 (supports transparent RGBA).":
    "Nano Banana 3 ile okunaklı, dokulu 3D tipografi oluşturmak için metin ve malzeme gir (şeffaf RGBA destekler).",
  "Material / Object": "Malzeme / Nesne",
  "e.g., ripe red heirloom tomatoes / frosted amber glass / porcelain":
    "örn. olgun kırmızı domatesler / buzlu kehribar cam / porselen",
  "Dark Studio": "Koyu Stüdyo",
  "Warm Paper": "Sıcak Kağıt",
  "Transparent RGBA": "Şeffaf RGBA",
  "Sculpt Typography": "Tipografi Oluştur",
  "Enter text and pick a material preset to generate sculpted Flow-style typography":
    "Heykelsi Flow tarzı tipografi üretmek için metin gir ve bir malzeme seç",
  "Form Fill typography generated": "Biçim Dolgu tipografisi oluşturuldu",
  "Generation failed": "Üretim başarısız",
  "Blueprint · 2D Floorplan to 3D Room": "Plan · 2D Kat Planından 3D Odaya",
  "Upload a room photo → extract a draggable 2D floorplan → move, rotate, or add furniture, then re-render realistic 3D perspective and lighting.":
    "Bir oda fotoğrafı yükle → sürüklenebilir 2D kat planı çıkar → mobilyaları taşı, döndür veya ekle, ardından gerçekçi 3D perspektif ve ışıkla yeniden oluştur.",
  "Upload Room": "Oda Yükle",
  "Upload a room or interior photo to extract an interactive 2D furniture layout with Gemini vision.":
    "Gemini görüşüyle etkileşimli 2D mobilya yerleşimi çıkarmak için bir oda veya iç mekan fotoğrafı yükle.",
  "Redesigned Room": "Yeniden Tasarlanan Oda",
  "Original Room": "Orijinal Oda",
  "View Result": "Sonucu Gör",
  "View Original": "Orijinali Gör",
  "Add Item": "Öğe Ekle",
  "FAR WALL": "KARŞI DUVAR",
  "▲ CAMERA VIEW": "▲ KAMERA AÇISI",
  "Selected: ": "Seçili: ",
  "Remove Item": "Öğeyi Kaldır",
  "Optional style notes (e.g., keep walls and floor, switch to warm morning sunlight)…":
    "İsteğe bağlı stil notları (örn. duvarları ve zemini koru, sıcak sabah güneşine geç)…",
  "Re-render Room": "Odayı Yeniden Oluştur",
  "Analyzing 2D Floorplan": "2D Kat Planı Çözümleniyor",
  "Gemini 3.6 Flash detecting furniture positions, scale, and camera angle":
    "Gemini 3.6 Flash mobilya konumlarını, ölçeği ve kamera açısını algılıyor",
  "Analysis failed": "Çözümleme başarısız",
  "Re-rendering 3D Room": "3D Oda Yeniden Oluşturuluyor",
  "Nano Banana 3 updating perspective, placement, and lighting":
    "Nano Banana 3 perspektifi, yerleşimi ve ışığı güncelliyor",
  "Room redesign complete!": "Oda yeniden tasarımı tamamlandı!",
  "Re-render failed": "Yeniden oluşturma başarısız",
  "Describe the scene, motion, camera and sound…":
    "Sahneyi, hareketi, kamerayı ve sesi tarif et…",
  "Continue the shot (leave blank to auto-continue): e.g., camera pushes forward through mist as a warm lighthouse glows ahead, ocean wind rising…":
    "Çekimi devam ettir (otomatik devam için boş bırak): örn. sisin içinden ilerleyen kamera, önde parlayan sıcak deniz feneri…",
  "Edit instruction: e.g., keep motion and camera angle, change daylight street to rainy neon night, switch outfit to cream trench coat…":
    "Düzenleme talimatı: örn. hareketi ve kamera açısını koru, gündüz sokağını yağmurlu neon geceye çevir…",
  "Describe shot visuals, camera motion, and audio: e.g., slow dolly-in over a sunlit Kyoto teahouse at dawn, gentle birdsong and wooden footsteps…":
    "Çekim görsellerini, kamera hareketini ve sesi tarif et: örn. gün doğumunda güneşli ahşap çay evine yavaş yaklaşma, hafif kuş sesleri…",
  "Extend Clip": "Klibi Uzat",
  "Apply Video Edit": "Video Düzenlemeyi Uygula",
  "Generate Video + Audio": "Video + Ses Üret",
  "Generate Video": "Video Üret",
  "Use your Google Flow credits. Imported clips appear on your timeline.":
    "Google Flow kredilerini kullan. İçe aktarılan klipler zaman çizelgende görünür.",
  "Omni API supports 3–15s clips, keyframes and extensions. API billing applies.":
    "Omni API 3–15 sn klipleri, anahtar kareleri ve uzatmaları destekler. API ücretlendirmesi uygulanır.",
  "Local rendering works offline.": "Yerel işleme çevrimdışı çalışır.",
  "Uses the configured Veo service.": "Yapılandırılan Veo servisini kullanır.",
  "Kinetic Local": "Yerel Kinetik",
  "Custom Veo": "Özel Veo",
  "Note: Gemini Developer API retired legacy <span class=\"mono\">veo-3.1-*-preview</span>. Switch back to <strong>Omni 1.2 Flash</strong>, or enable <strong>Vertex AI (ADC)</strong> in AI generation settings to unlock official <strong>Veo 3.1 GA</strong> (<span class=\"mono\">veo-3.1-generate-001</span>).":
    "Not: Gemini Developer API eski <span class=\"mono\">veo-3.1-*-preview</span> sürümlerini kullanımdan kaldırdı. <strong>Omni 1.2 Flash</strong>'a dön veya resmi <strong>Veo 3.1 GA</strong> (<span class=\"mono\">veo-3.1-generate-001</span>) için üretim ayarlarından <strong>Vertex AI (ADC)</strong> aç.",
  "Project source clip (uses zero-upload Interaction ID when available)":
    "Proje kaynak klibi (varsa yüklemesiz Interaction ID kullanır)",
  "— Select existing clip —": "— Mevcut klibi seç —",
  " · Local file": " · Yerel dosya",
  "Or enter a local video path (MP4/WebM ≤24 MB)":
    "Veya yerel bir video yolu gir (MP4/WebM ≤24 MB)",
  "Leave blank to use selected clip": "Seçili klibi kullanmak için boş bırak",
  "Start Frame (optional · Frames-to-Video)":
    "Başlangıç Karesi (isteğe bağlı · Kareden Videoya)",
  "Local image path": "Yerel görsel yolu",
  "End Frame (optional · Omni 1.2 Flash / Veo)":
    "Bitiş Karesi (isteğe bağlı · Omni 1.2 Flash / Veo)",
  "Optional end frame path (3–10s)":
    "İsteğe bağlı bitiş karesi yolu (3–10 sn)",
  "Motion: Orbit / 2.5D": "Hareket: Yörünge / 2.5D",
  "Motion: Zoom In": "Hareket: Yakınlaştır",
  "Motion: Zoom Out": "Hareket: Uzaklaştır",
  "Motion: Pan": "Hareket: Kaydır",
  "Loading video preview…": "Video önizlemesi yükleniyor…",
  "Inline preview unavailable (local file path shown below)." :
    "Satır içi önizleme kullanılamıyor (yerel dosya yolu aşağıda gösteriliyor).",
  " · Audio": " · Ses",
  "Extend →": "Uzat →",
  "Edit Clip →": "Klibi Düzenle →",
  "Open timeline →": "Zaman çizelgesini aç →",
  "Gemini Omni 1.2 Flash seamlessly extending video and native audio":
    "Gemini Omni 1.2 Flash videoyu ve doğal sesi kesintisiz uzatıyor",
  "Gemini Omni 1.2 Flash editing video visuals and native audio":
    "Gemini Omni 1.2 Flash video görsellerini ve doğal sesi düzenliyor",
  "Gemini Omni 1.2 Flash generating video and native stereo audio (typically 15–45s)":
    "Gemini Omni 1.2 Flash video ve doğal stereo ses üretiyor (genellikle 15–45 sn)",
  "Clip will auto-append to the Scene Builder timeline":
    "Klip Sahne Kurucu zaman çizelgesine otomatik eklenecek",
  "Video generation failed": "Video üretimi başarısız",
  "Arrange video clips, 2.5D parallax reels, or stills on the timeline, mix Lyria BGM and TTS voiceover, and render your final MP4.":
    "Zaman çizelgesinde video klipleri, 2.5D paralaks videoları veya kareleri sırala; Lyria müziği ve TTS seslendirmeyi karıştırıp son MP4'ü oluştur.",
  "Crossfade duration (0–0.8s)": "Çapraz geçiş süresi (0–0.8 sn)",
  "Trim in (seconds)": "Başlangıç kırpma (saniye)",
  "Trim out (seconds)": "Bitiş kırpma (saniye)",
  "No clips on timeline. Generate clips in Video / 2.5D, or click Add Current Frame above.":
    "Zaman çizelgesinde klip yok. Video / 2.5D'de klip üret veya yukarıdan Geçerli Kareyi Ekle'ye tıkla.",
  "No BGM attached (generate in Audio)":
    "Arka plan müziği ekli değil (Ses'te üret)",
  "Music in-point (s)": "Müzik başlangıç noktası (sn)",
  "Each fade (s)": "Her geçiş (sn)",
  "Music trims or loops to fit. Set fade to 0 to disable.":
    "Müzik süreye uyacak şekilde kırpılır veya döngüye alınır. Devre dışı bırakmak için 0 gir.",
  "Preview source track": "Kaynak parçayı önizle",
  "Set in-point": "Başlangıç noktasını ayarla",
  "Preview track and choose in-point":
    "Parçayı önizle ve başlangıç noktasını seç",
  "No voiceover attached (generate in Audio)":
    "Seslendirme ekli değil (Ses'te üret)",
  "Transcribe speech into timed SRT captions with Gemini 3.8 Flash, edit inline, and burn crisp bilingual captions into MP4.":
    "Konuşmayı Gemini 3.8 Flash ile zaman damgalı SRT altyazıya dök, yerinde düzenle ve MP4'e net altyazı olarak yak.",
  "Style: Frosted Pill": "Stil: Buzlu Hap",
  "Style: Crisp Outline": "Stil: Net Kontur",
  "Style: Editorial Bar": "Stil: Editöryal Şerit",
  "Position: Bottom": "Konum: Alt",
  "Position: Top": "Konum: Üst",
  "Position: Center": "Konum: Orta",
  "1&#10;00:00:00,000 --> 00:00:02,500&#10;Click AI Transcribe (.srt) below, or paste and edit standard SRT captions…":
    "1&#10;00:00:00,000 --> 00:00:02,500&#10;Aşağıdaki YZ Altyazı Çıkar (.srt) butonuna tıkla veya standart SRT altyazı yapıştırıp düzenle…",
  "Could not load the source track.": "Kaynak parça yüklenemedi.",
  "Rendering Final MP4": "Son MP4 Oluşturuluyor",
  "Trimming, stitching crossfades, and mixing clip audio + BGM + voice via FFmpeg":
    "FFmpeg ile kırpma, çapraz geçiş ve klip sesi + müzik + seslendirme miksleniyor",
  "Final MP4 rendered!": "Son MP4 oluşturuldu!",
  "Timeline render failed": "Zaman çizelgesi oluşturma başarısız",
  "Transcribing Captions with Gemini 3.8 Flash":
    "Gemini 3.8 Flash ile Altyazı Çıkarılıyor",
  "Burning Captions into MP4": "Altyazılar MP4'e İşleniyor",
  "Transcribing & Burning Captions": "Altyazı Çıkarılıyor ve İşleniyor",
  "Supports bilingual timestamps and crisp font rendering":
    "Çok dilli zaman damgalarını ve net yazı tipi işlemeyi destekler",
  "Caption processing failed": "Altyazı işleme başarısız",
  "Failed to read file": "Dosya okunamadı",

  // plugin-update.ts
  "Use the install guide for custom folders, launch settings or unsupported platforms.":
    "Özel klasörler, başlatma ayarları veya desteklenmeyen platformlar için kurulum kılavuzunu kullan.",
  "The installed version changed. Reload Craft Flow.":
    "Kurulu sürüm değişti. Flow Düzenleyici'yi yeniden yükle.",
  "A task or import is pending. Check again when it finishes.":
    "Bir görev veya içe aktarma bekliyor. Bittiğinde tekrar kontrol et.",
  "Save your project and settings first, then check again.":
    "Önce projeni ve ayarlarını kaydet, sonra tekrar kontrol et.",
  "Could not install. Check disk space, write access and files in use.":
    "Kurulamadı. Disk alanını, yazma iznini ve kullanımdaki dosyaları kontrol et.",
  "Restore the previous folder from .gemini/config/craft-flow-backups.":
    "Önceki klasörü .gemini/config/craft-flow-backups altından geri yükle.",
  "Verification failed. Installation stopped. Check again later.":
    "Doğrulama başarısız. Kurulum durduruldu. Daha sonra tekrar kontrol et.",
  "GitHub is limiting requests. Try again later.":
    "GitHub istekleri sınırlandırıyor. Daha sonra tekrar dene.",
  "This update offer expired. Check again.":
    "Bu güncelleme teklifinin süresi doldu. Tekrar kontrol et.",
  "Connection interrupted. Reload Craft Flow and verify the version.":
    "Bağlantı kesildi. Flow Düzenleyici'yi yeniden yükleyip sürümü doğrula.",
  "Could not reach GitHub. Try again later.":
    "GitHub'a ulaşılamadı. Daha sonra tekrar dene.",
  "Installed ": "Kuruldu ",
  ". Restart just the Craft Flow service in Antigravity, then reopen the panel. Backup in .gemini/config/craft-flow-backups/":
    ". Antigravity içinde yalnızca Flow Düzenleyici servisini yeniden başlat, ardından paneli tekrar aç. Yedek: .gemini/config/craft-flow-backups/",
  "Switch to stable ": "Kararlı sürüme geç ",
  "Update available · ": "Güncelleme mevcut · ",
  ". Check against GitHub's digest for ":
    ". GitHub özetiyle karşılaştırılacak sürüm: ",
  ". Download from GitHub and verify": ". GitHub'dan indir ve doğrula",
  ". Back up the previous version and keep projects and settings. Restart the plugin service afterwards.":
    ". Önceki sürümü yedekle, projeleri ve ayarları koru. Sonrasında eklenti servisini yeniden başlat.",
  " Windows components are unsigned.": " Windows bileşenleri imzasızdır.",
  ". Download interrupted. Retry or select the same ZIP from GitHub.":
    ". İndirme kesildi. Tekrar dene veya GitHub'dan aynı ZIP'i seç.",
  "Stable is older. Keeping the current preview.":
    "Kararlı sürüm daha eski. Geçerli önizleme korunuyor.",
  " (via GitHub Releases)": " (GitHub Sürümleri üzerinden)",

  // registry.mjs module metadata
  "Nano Banana 3": "Nano Banana 3",
  "Decompose any flat image into 2–6 pixel-aligned RGBA layers with 3D Explode, per-layer AI edit, 2K/4K/8K upscale, Outpaint/Crop, and lighting Polish.":
    "Herhangi bir düz görseli 3D Patlatma, katman bazlı YZ düzenleme, 2K/4K/8K yükseltme, Dışa Genişletme/Kırpma ve Işık Cilalaması ile 2–6 piksel hizalı RGBA katmana ayır.",
  "Best for: poster remixes, moving/scaling objects, restyling one subject cleanly":
    "En uygun: poster düzenleme, nesneleri taşıma/ölçekleme, tek bir özneyi temizce yeniden stillendirme",
  "RGBA": "RGBA",
  "NB3 SVG Layering": "NB3 SVG Katmanlama",
  "Generate or convert images into editable layered SVG. Double-click canvas text to edit live typography, colors, filters, and AI-retouch embedded photos.":
    "Düzenlenebilir katmanlı SVG üret veya görselleri dönüştür. Canlı tipografi, renk, filtre düzenlemek ve gömülü fotoğrafları YZ ile rötuşlamak için tuvaldeki metne çift tıkla.",
  "Best for: article covers, posters, and layouts where copy changes often":
    "En uygun: makale kapakları, posterler ve metni sık değişen tasarımlar",
  "Up to 14 active refs": "14 adede kadar etkin referans",
  "Curate characters, product shots, and style boards. Active refs auto-inject into every creative module to lock visual continuity across shots.":
    "Karakterleri, ürün çekimlerini ve stil panolarını düzenle. Etkin referanslar görsel sürekliliği korumak için tüm yaratıcı modüllere otomatik eklenir.",
  "Best for: recurring IP characters, brand style consistency, multi-scene stories":
    "En uygun: tekrarlayan karakterler, marka stil tutarlılığı, çok sahneli hikayeler",
  "14×": "14×",
  "Layer Depth + MP4": "Katman Derinliği + MP4",
  "Turn extracted RGBA layers into multi-depth 2.5D motion with 60fps orbit/dolly/breathe preview and headless HD MP4 export.":
    "Ayrıştırılan RGBA katmanlarını 60fps yörünge/yaklaşma önizlemesi ve HD MP4 dışa aktarımıyla çok derinlikli 2.5D harekete dönüştür.",
  "Best for: animated covers, hero showreels, turning stills into motion clips":
    "En uygun: hareketli kapaklar, tanıtım videoları, sabit kareleri hareketli kliplere çevirme",
  "Auto Cutout + Polish": "Otomatik Kesim + Cilalama",
  "Batch-select local images, auto-cutout clean RGBA foregrounds, arrange freely, and run one-click Polish for unified ambient light and contact shadows.":
    "Yerel görselleri toplu seç, temiz RGBA ön planları otomatik kes, özgürce yerleştir ve ortak ortam ışığı ile temas gölgeleri için tek tıkla Cilalama çalıştır.",
  "Best for: multi-product composites, placing subjects into new scenes":
    "En uygun: çoklu ürün kompozitleri, özneleri yeni sahnelere yerleştirme",
  "MIX": "KARMA",
  "Native RGBA + Auto Slice": "Doğal RGBA + Otomatik Dilim",
  "Generate die-cut, holographic, or borderless native-alpha sticker sheets and auto-slice each piece into clean individual RGBA PNGs.":
    "Konturlu, holografik veya kenarsız doğal şeffaf çıkartma sayfaları üret ve her parçayı temiz ayrı RGBA PNG'lere dilimle.",
  "Best for: chat sticker packs, merch decals, slides & video overlays":
    "En uygun: sohbet çıkartma paketleri, ürün etiketleri, slayt ve video bindirmeleri",
  "PNG": "PNG",
  "Sketch-to-Image": "Eskizden Görsele",
  "Paint rough color strokes on a blank or photo canvas and let Nano Banana 3 render crisp artwork faithful to your placement and palette.":
    "Boş veya fotoğraflı tuvalde kaba renk darbeleri çiz; Nano Banana 3 yerleşimine ve renk paletine sadık net görseller üretsin.",
  "Best for: sketch-guided art and precise spatial composition control":
    "En uygun: eskiz rehberli çizimler ve hassas mekansal kompozisyon kontrolü",
  "INK": "ÇİZİM",
  "NB3 Sculpted Type": "NB3 Heykelsi Yazı",
  "Sculpt any headline out of tangible objects or physical materials (tomatoes, amber glass, porcelain, brushed titanium) with optional transparent alpha.":
    "Herhangi bir başlığı isteğe bağlı şeffaf arka planla gerçek nesnelerden veya fiziksel malzemelerden (domates, kehribar cam, porselen, fırçalanmış titanyum) şekillendir.",
  "Best for: hero title typography, campaign key visuals, intro title cards":
    "En uygun: ana başlık tipografisi, kampanya görselleri, giriş başlık kartları",
  "TYPE": "YAZI",
  "2D Plan ↔ 3D Render": "2D Plan ↔ 3D Render",
  "Parse a room photo into a draggable 2D furniture floorplan, rearrange or rotate items, and re-render realistic 3D lighting matching the new layout.":
    "Bir oda fotoğrafını sürüklenebilir 2D mobilya kat planına çevir, eşyaları düzenle/döndür ve yeni yerleşime uygun gerçekçi 3D ışıkla yeniden oluştur.",
  "Best for: interior layout redesign, staging previews, architecture mockups":
    "En uygun: iç mekan yerleşim tasarımı, sahneleme önizlemeleri, mimari maketler",
  "PLAN": "PLAN",
  "Omni 1.2 Flash / Kinetic / Veo": "Omni 1.2 Flash / Kinetik / Veo",
  "Direct Gemini Omni 1.2 Flash native AI video (3–15s + stereo audio, 360p–4K) with start/end frames, up to 6 refs, multi-turn Extend & conversational Edit — plus local Kinetic and Vertex Veo 3.1 GA.":
    "Doğrudan Gemini Omni 1.2 Flash doğal YZ video (3–15 sn + stereo ses, 360p–4K): başlangıç/bitiş kareleri, 6'ya kadar referans, çok turlu Uzatma ve sohbetle Düzenleme — ayrıca yerel Kinetik ve Vertex Veo 3.1 GA.",
  "Best for: text/image-to-video shots, frame interpolation, extend/edit chains":
    "En uygun: metinden/görselden video çekimleri, kare geçişleri, uzatma/düzenleme zincirleri",
  "VID": "VİDEO",
  "Lyria 4 / 3.5 + 3.8 TTS": "Lyria 4 / 3.5 + 3.8 TTS",
  "Score your timeline with Lyria 4 or 3.5 and add Gemini 3.8 TTS narration. API charges apply. You can also import local music.":
    "Zaman çizelgeni Lyria 4 veya 3.5 ile bestele ve Gemini 3.8 TTS seslendirme ekle. API ücreti uygulanır. Yerel müzik de içe aktarabilirsin.",
  "Best for: custom video BGM scores and crisp product voiceover narration":
    "En uygun: özel video arka plan müzikleri ve net ürün seslendirmeleri",
  "WAV": "WAV",
  "FFmpeg Timeline + Captions": "FFmpeg Zaman Çizelgesi + Altyazı",
  "Sequence clips, 2.5D parallax, or stills on a visual timeline with In/Out trim, native clip audio preservation, crossfades, BGM/VO mixing, and AI timed caption burn-in.":
    "Klipleri, 2.5D paralaksı veya kareleri görsel zaman çizelgesinde sırala; kırpma, yerel ses koruma, çapraz geçiş, müzik/ses miksi ve YZ zamanlı altyazı ekle.",
  "Best for: assembling clips, audio, and editorial captions into final MP4s":
    "En uygun: klipleri, sesi ve altyazıları son MP4 dosyasında birleştirme",
  "CUT": "KURGU",
  "Flows & Plaza": "Akışlar ve Plaza",
  "Open Flow Packs Ecosystem": "Açık Akış Paketleri Ekosistemi",
  "Browse 8 launch Flow Packs in the Plaza (Naked-Eye 3D, Product Studio, Editorial Covers & more), audit SHA-256 source trees, or import community GitHub packs.":
    "Plaza'daki 8 başlangıç Akış Paketine göz at (Çıplak Göz 3D, Ürün Stüdyosu, Editöryal Kapaklar ve daha fazlası), SHA-256 kaynak ağaçlarını denetle veya GitHub paketleri içe aktar.",
  "Best for: one-click multi-step pipelines & pinning custom flows to the rail":
    "En uygun: tek tıkla çok adımlı iş akışları ve özel akışları sol çubuğa sabitleme",
  "PLAZA": "PLAZA",

  // Workflows (naked-eye-3d, sticker-to-reel, x-article-cover)
  "Naked-Eye 3D": "Çıplak Göz 3D",
  "Let transparent foreground subjects break outside a 3D gallery frame with realistic drop shadows and optional SFX badges, exporting a high-res pop-out PNG + 30fps 3D parallax MP4.":
    "Şeffaf ön plan öznelerinin gerçekçi gölgeler ve isteğe bağlı efekt rozetleriyle 3D galeri çerçevesinden taşmasını sağla; yüksek çözünürlüklü PNG + 30fps 3D paralaks MP4 dışa aktar.",
  "Source Image Path (leave blank to reuse current project's Extract RGBA layers with zero API wait)":
    "Kaynak Görsel Yolu (mevcut projenin RGBA katmanlarını API beklemeden yeniden kullanmak için boş bırak)",
  "Leave blank to reuse current layers, or pick a local image for auto NB3 extract":
    "Mevcut katmanları kullanmak için boş bırak veya otomatik NB3 ayrıştırma için yerel görsel seç",
  "3D Frame & Backdrop Style": "3D Çerçeve ve Arka Plan Stili",
  "Warm Paper Comic Frame (Ink Border + Vermilion Rule)":
    "Sıcak Kağıt Çizgi Roman Çerçevesi (Mürekkep Kenar + Kırmızı Çizgi)",
  "Obsidian Gallery Frame (Minimal Dark + Amber Gold)":
    "Obsidyen Galeri Çerçevesi (Minimal Koyu + Kehribar Altın)",
  "Vermilion Editorial Frame (Charcoal + Bold Vermilion)":
    "Kırmızı Editöryal Çerçeve (Kömür + Kalın Kırmızı)",
  "Foreground Pop-Out Scale": "Ön Plan Taşma Ölçeği",
  "Upward Breakout Lift (%)": "Yukarı Taşma Payı (%)",
  "3D Drop Shadow Depth": "3D Gölge Derinliği",
  "Pop-Out Badge / SFX Text (optional)": "Taşma Rozeti / Efekt Metni (isteğe bağlı)",
  "e.g. POP 3D!! / BOOM!! / CRAFT 3D (blank to hide)":
    "örn. POP 3D!! / BOOM!! / FLOW 3D (gizlemek için boş bırak)",
  "Bottom Frame Plaque Caption (optional)": "Alt Çerçeve Plaket Yazısı (isteğe bağlı)",
  "e.g. SCENE 01 · STUDIO EDITION": "örn. SAHNE 01 · STÜDYO SÜRÜMÜ",
  "Also render 30fps Naked-Eye 3D parallax MP4 (clipped backdrop + floating pop-out subject)":
    "Ayrıca 30fps Çıplak Göz 3D paralaks MP4 oluştur (kırpılmış arka plan + yüzen taşan özne)",
  "Motion Clip Duration (sec)": "Hareket Klibi Süresi (sn)",
  "Sticker Reel": "Çıkartma Videosu",
  "Generate transparent stickers, slice them into a reel and optionally add music with Lyria 4 or 3.5.":
    "Şeffaf çıkartmalar üret, videoya dönüştür ve isteğe bağlı olarak Lyria 4 veya 3.5 ile müzik ekle.",
  "Sticker Pack Theme": "Çıkartma Paketi Teması",
  "Sticker Finish Style": "Çıkartma Yüzey Stili",
  "White Die-Cut Vinyl": "Beyaz Konturlu Vinil",
  "Holographic Foil": "Holografik Folyo",
  "Hand-Drawn Watercolor": "El Çizimi Suluboya",
  "3D Vinyl Toy": "3D Vinil Oyuncak",
  "Add music to the reel": "Videoya müzik ekle",
  "Music model (API billing, no membership credits)":
    "Müzik modeli (API ücretlendirmesi, üyelik kredisi kullanmaz)",
  "Lyria 3.5 · $0.08 per request": "Lyria 3.5 · istek başına $0.08",
  "Lyria 4 · $0.10 per request · Paid Gemini API":
    "Lyria 4 · istek başına $0.10 · Ücretli Gemini API",
  "BGM Soundtrack Style": "Arka Plan Müziği Stili",
  "Editorial Cover": "Editöryal Kapak",
  "Pure declarative Level 1 pack: enter a headline and visual theme to generate an editable layered SVG cover (5:2 / 16:9) with optional NB3 Polish, opening straight into SVG Editor for live copy edits.":
    "Tamamen bildirimli Seviye 1 paketi: başlık ve görsel tema girerek isteğe bağlı NB3 Cilalamalı düzenlenebilir katmanlı SVG kapak (5:2 / 16:9) üret ve canlı düzenleme için SVG Düzenleyici'de aç.",
  "Headline Text": "Başlık Metni",
  "e.g. AI NATIVE STUDIO": "örn. YAPAY ZEKA STÜDYOSU",
  "Subtitle / Issue Label": "Alt Başlık / Sayı Etiketi",
  "Short subtitle or issue line": "Kısa alt başlık veya sayı satırı",
  "Visual Art Direction": "Görsel Sanat Yönetimi",
  "Cover Aspect Ratio": "Kapak En Boy Oranı",
  "5:2 · X Articles Header": "5:2 · X Makale Başlığı",
  "16:9 · Video / Blog Banner": "16:9 · Video / Blog Afişi",
  "1:1 · Square Card": "1:1 · Kare Kart",
  "Automatically run NB3 Lighting Polish after generation":
    "Üretimden sonra otomatik NB3 Işık Cilalaması çalıştır",

  // Chinese backend errors from flow-mac.mjs & flow-download.mjs
  "请在 Mac 系统设置的「隐私与安全性 → 辅助功能」中检查 Antigravity 的权限，然后重新检查。":
    "Mac Sistem Ayarları → Gizlilik ve Güvenlik → Erişilebilirlik altından Antigravity iznini kontrol edip tekrar dene.",
  "未完成官网复核。请先核对账号和项目，再查看所需积分。":
    "Web doğrulaması tamamlanmadı. Önce hesabı ve projeyi kontrol et, sonra krediyi sorgula.",
  "请在普通 Chrome 窗口打开一个 Google Flow 项目，停留在素材库，再点「连接当前项目」。":
    "Normal bir Chrome penceresinde bir Google Flow projesi açıp kitaplıkta kal, ardından Geçerli projeyi bağla'ya tıkla.",
  "请将想使用的 Flow 首页放在 Chrome 最前面，再点「使用当前 Flow 窗口」。":
    "Kullanmak istediğin Flow ana sayfasını Chrome'da en öne getir ve Geçerli Flow penceresini kullan'a tıkla.",
  "项目、标签页、设置或报价已变化。请返回原项目并重新查价。":
    "Proje, sekme, ayarlar veya fiyat değişti. Asıl projeye dönüp fiyatı tekrar kontrol et.",
  "未能识别当前项目，请检查登录状态并打开 Flow 的素材库。":
    "Geçerli proje tanınamadı; giriş durumunu kontrol edip Flow kitaplığını aç.",
  "请先收起官网打开的菜单，再试一次。":
    "Önce Chrome'da açık kalan menüyü veya indirme penceresini kapatıp tekrar dene.",
  "官网的控件不可用。请检查该项目，未自动重试。":
    "Flow kontrollerine erişilemedi. Projeyi kontrol et (otomatik yeniden denenmedi).",
  "当前账号未显示指定模型。请使用其他创作方式。":
    "Geçerli hesapta seçili model görünmüyor. Başka bir üretim yöntemi kullan.",
  "项目中已有草稿、参考素材或已启用 Flow Agent。请在官网处理后再查价。":
    "Projede taslak, referans veya Flow ajanı açık. Önce sitede temizleyip fiyatı kontrol et.",
  "未能核实提示词或报价。请检查官网草稿，未点击生成。":
    "İstem veya fiyat doğrulanamadı. Sitedeki taslağı kontrol et (üretim başlatılmadı).",
  "Flow 官网显示出错，已暂停。请核对原项目，勿重复提交。插件未点击重试。":
    "Flow bir hata gösterdi, duraklatıldı. Asıl projeyi kontrol et ve tekrar gönderme.",
  "无法唯一识别本次作品。请在官网查看结果并拖入原件，不要重复生成。":
    "Bu sonuç tekil olarak eşleştirilemedi. Sitede kontrol edip orijinali sürükleyerek bırak; tekrar üretme.",
  "检测到同名作品，已停止自动取回。请打开原项目，按画面核对并下载原件，再点「导入作品」。无需重新生成。":
    "Aynı ada sahip birden çok sonuç var; otomatik alma durduruldu. Orijinali indirip Medya içe aktar ile yükle.",
  "未识别到原始尺寸，未选择放大。请手动下载原件后拖入。":
    "Orijinal boyut algılanamadı. Orijinali elle indirip panele sürükle.",
  "当前已在处理 Google Flow 请求，请稍候。":
    "Şu anda başka bir Google Flow isteği işleniyor, lütfen bekle.",
  "无法确认官网是否已接收本次生成。请先查看原项目，不要重复提交。":
    "Flow'un isteği alıp almadığı doğrulanamadı. Önce asıl projeyi kontrol et, tekrar gönderme.",
  "请在 Chrome 打开刚才的 Flow 项目。连接后只核对新作品，不会重复生成。":
    "Chrome'da az önceki Flow projesini aç. Bağlandıktan sonra yalnızca yeni sonuç kontrol edilir, tekrar üretilmez.",
  "还没有找到唯一的新作品。请等官网生成完成，再检查原项目。无需重新生成。":
    "Henüz yeni sonuç alınamadı veya Chrome Flow penceresi önde değil (ör. indirme penceresi açıksa kapat). Tekrar üretmene gerek yok.",
  "无法确认本次打开的 Chrome 窗口。请在 Chrome 中打开项目，再点「连接当前项目」。":
    "Açılan Chrome penceresi doğrulanamadı. Chrome'da projeyi açıp Geçerli projeyi bağla'ya tıkla.",
  "原项目窗口已关闭，请重新连接并检查结果。":
    "Asıl proje penceresi kapandı; yeniden bağlanıp sonucu kontrol et.",
  "有多个窗口打开了同一项目。请将要使用的项目置于 Chrome 最前方，再点「连接当前项目」。":
    "Aynı proje birden çok pencerede açık. Kullanmak istediğin pencereyi Chrome'da en öne getir.",
  "无法保存本次生成记录。请确认本机工程目录可写后再查价，尚未提交。":
    "Üretim kaydı kaydedilemedi. Yerel klasör yazma iznini kontrol et (henüz gönderilmedi).",
  "上次生成还没有核对，请先检查原项目中的作品。":
    "Önceki üretim henüz doğrulanmadı; önce asıl projedeki sonucu kontrol et.",
  "作品列表已变化或选择已过期。请刷新作品，再核对要取回的那一份。":
    "Sonuç listesi değişti veya seçim süresi doldu. Sonuçları yenileyip tekrar seç.",
  "无法确认当前 Flow 账号。请在 Chrome 核对项目和账号，关闭账号面板后再检查连接。":
    "Geçerli Flow hesabı doğrulanamadı. Chrome'da hesabı ve projeyi kontrol edip hesap panelini kapat.",
  "无法确认这次下载的原件。请将官网下载的图片或 MP4 拖入插件，无需重新生成。":
    "Bu indirmeden gelen orijinal dosya doğrulanamadı. İndirilen görseli veya MP4'ü doğrudan panele sürükle; tekrar üretmene gerek yok.",
  "无法使用下载目录。请点「选择文件夹」，选中 Chrome 实际下载位置，再查找已生成的作品。本次未发起下载，无需重新生成。":
    "İndirme klasörüne erişilemiyor. Klasör seç'ten Chrome'un gerçek indirme konumunu seçip tekrar dene.",
  "60 秒内未匹配到原件。请检查 Chrome 下载位置。若文件已下载，直接拖入工程，否则请核对文件夹后查找作品。无需重新生成。":
    "60 saniye içinde eşleşen dosya bulunamadı. Dosya zaten indiyse doğrudan panele sürükleyebilirsin; tekrar üretmene gerek yok.",
  "已点击生成，尚未确认导入。请打开原项目核对结果，不要重复生成。":
    "Üretim gönderildi ancak içe aktarma doğrulanamadı. Asıl projeyi açıp kontrol et, tekrar üretme.",
  "无法记录取回进度。请检查本机存储后再查找作品，尚未下载。":
    "Kurtarma ilerlemesi kaydedilemedi. Yerel depolamayı kontrol et.",
  "未能确认导入。请先核对工程和下载文件夹，再刷新作品取回。未重新生成。":
    "İçe aktarma doğrulanamadı. Önce projeyi ve İndirilenler klasörünü kontrol et.",
  "项目连接已变化，请重新连接并核对项目后查价。":
    "Proje bağlantısı değişti; yeniden bağlanıp projeyi kontrol et.",
  "24 小时 Vertex/API 消费上限已触发，付费 API 访问已自动关闭。":
    "24 saatlik Vertex/API harcama sınırı aşıldı; ücretli API erişimi otomatik olarak kapatıldı.",
  "24h Vertex/API spend limit reached — paid API access automatically disabled.":
    "24 saatlik Vertex/API harcama sınırı aşıldı; ücretli API erişimi otomatik olarak kapatıldı.",
  "24 小时 API 消费上限已触发":
    "24 saatlik API harcama sınırı aşıldı",
  "24h API spend limit reached":
    "24 saatlik API harcama sınırı aşıldı",
  "API 已达上限":
    "API Limiti Aşıldı",
  "API Limit Hit":
    "API Limiti Aşıldı",
  "24 小时 Vertex / API 消费上限保护":
    "24 Saatlik Vertex / API Harcama Sınırı Koruması",
  "24h Vertex / API Spend Limit Guard":
    "24 Saatlik Vertex / API Harcama Sınırı Koruması",
  "近 24 小时已用":
    "Son 24s Kullanım",
  "24h Used":
    "Son 24s Kullanım",
  "无限制":
    "Sınırsız",
  "Unlimited":
    "Sınırsız",
  "已超出 24 小时消费上限，付费 API 访问已自动关闭":
    "24 saatlik harcama sınırı aşıldı — ücretli API erişimi otomatik kapatıldı",
  "24h spend limit exceeded — paid API access automatically disabled":
    "24 saatlik harcama sınırı aşıldı — ücretli API erişimi otomatik kapatıldı",
  "重置 24 小时锁定":
    "24s Kilidini Sıfırla",
  "Reset 24h Lock":
    "24s Kilidini Sıfırla",
  "24 小时最大消费限额（TL，默认 200；填 0 表示关闭限制）":
    "24 Saatlik Maksimum Harcama Sınırı (TL, varsayılan 200; 0 = sınır yok)",
  "24h Max Spend Limit (TRY, default 200; 0 = disable)":
    "24 Saatlik Maksimum Harcama Sınırı (TL, varsayılan 200; 0 = sınır yok)",
  "已重置 24 小时消费统计并恢复 API 访问":
    "24 saatlik harcama sayacı sıfırlandı ve API erişimi yeniden açıldı",
  "Reset 24h spend guard and restored API access":
    "24 saatlik harcama sayacı sıfırlandı ve API erişimi yeniden açıldı",
  "重置失败":
    "Sıfırlama başarısız",
  "Reset failed":
    "Sıfırlama başarısız",
  "剪切":
    "Kes",
  "Cut":
    "Kes",
  "复制":
    "Kopyala",
  "Copy":
    "Kopyala",
  "粘贴":
    "Yapıştır",
  "Paste":
    "Yapıştır",
  "系统剪贴板受限，请按 Cmd+V 粘贴":
    "Pano erişimi kısıtlı — yapıştırmak için Cmd+V kullanın",
  "Clipboard restricted — press Cmd+V to paste":
    "Pano erişimi kısıtlı — yapıştırmak için Cmd+V kullanın",
  "全选":
    "Tümünü Seç",
  "Select All":
    "Tümünü Seç",
  "显示图层":
    "Katmanı Göster",
  "Show Layer":
    "Katmanı Göster",
  "隐藏图层":
    "Katmanı Gizle",
  "Hide Layer":
    "Katmanı Gizle",
  "解锁图层":
    "Katman Kilidini Aç",
  "Unlock Layer":
    "Katman Kilidini Aç",
  "锁定图层":
    "Katmanı Kilitle",
  "Lock Layer":
    "Katmanı Kilitle",
  "上移一层":
    "Öne Getir",
  "Bring Forward":
    "Öne Getir",
  "下移一层":
    "Arkaya Gönder",
  "Send Backward":
    "Arkaya Gönder",
  "删除图层":
    "Katmanı Sil",
  "Delete Layer":
    "Katmanı Sil",
};
