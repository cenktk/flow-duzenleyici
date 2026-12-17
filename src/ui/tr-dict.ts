/**
 * Turkish UI translation dictionary and dynamic pattern translator for Flow Düzenleyici.
 */

import { TR_DICT_EXTRA } from "./tr-dict-extra";

export const TR_DICT: Record<string, string> = {
  ...TR_DICT_EXTRA,
  // Brand & Header
  "Craft Flow": "Flow Düzenleyici",
  "New Studio Project": "Yeni Stüdyo Projesi",
  "Switch or create project": "Proje değiştir veya oluştur",
  "Layers panel": "Katmanlar paneli",
  "Inspector panel": "Denetçi paneli",
  "Active Characters & Ingredients references": "Etkin Karakter ve Öğe referansları",
  "Export current project": "Geçerli projeyi dışa aktar",
  "View Flow tasks and imports": "Flow görevlerini ve içe aktarımları gör",
  "Tasks": "Görevler",
  "Sync latest disk & Agent edits": "Disk ve ajan değişikliklerini eşitle",
  "Switch UI language (English / 简体中文)": "Arayüz dilini değiştir (Türkçe / English / 简体中文)",
  "Switch UI language (Türkçe / English / 简体中文)": "Arayüz dilini değiştir (Türkçe / English / 简体中文)",
  "Overwrite server version with your local draft": "Sunucu sürümünün üzerine yerel taslağını yaz",
  "Conflict · Keep Mine": "Çakışma · Benimkini Tut",
  "Discard local draft and load latest Agent version": "Yerel taslağı at ve son ajan sürümünü yükle",
  "Use Latest": "En Sonunu Kullan",
  "Click to retry saving": "Kaydetmeyi yeniden denemek için tıkla",
  "Unsaved · Retry": "Kaydedilmedi · Yeniden Dene",
  "AI generation settings": "Yapay zeka üretim ayarları",
  "Optional API settings. Google Flow works without these.": "İsteğe bağlı API ayarları. Google Flow bunlar olmadan çalışır.",
  "Settings": "Ayarlar",
  "Attach current canvas & selection to next chat message": "Geçerli tuvali ve seçimi sonraki sohbet mesajına ekle",
  "Attach Context": "Bağlam Ekle",
  "Send current Craft Flow state to Agent now": "Geçerli Flow Düzenleyici durumunu şimdi ajana gönder",
  "Send to Agent": "Ajana Gönder",
  "Recent Projects": "Son Projeler",
  "New": "Yeni",
  "No recent projects": "Son proje yok",
  "Delete project": "Projeyi sil",
  "Layered SVG": "Katmanlı SVG",

  // Left Rail & Categories
  "CORE": "TEMEL",
  "CREATE": "ÜRETİM",
  "FILM": "FİLM",
  "PACKS": "PAKETLER",
  "Create": "Oluştur",
  "Extract": "Katmanlar",
  "Image Extract": "Görsel Ayrıştırma",
  "SVG": "SVG",
  "SVG Editor": "SVG Düzenleyici",
  "Refs": "Ref",
  "Ingredients & Refs": "Öğeler ve Referanslar",
  "2.5D": "2.5D",
  "2.5D Parallax": "2.5D Paralaks",
  "Collage": "Kolaj",
  "Collage Studio": "Kolaj Stüdyosu",
  "Stickers": "Çıkartma",
  "Sticker Maker": "Çıkartma Oluşturucu",
  "Brush": "Fırça",
  "Image Brush": "Görsel Fırça",
  "Type": "Yazı",
  "Form Fill Type": "Biçim Dolgu Yazısı",
  "Room": "Oda",
  "Blueprint 2D↔3D": "Plan 2D↔3D",
  "Video": "Video",
  "Video Studio": "Video Stüdyosu",
  "Audio": "Ses",
  "Audio Studio": "Ses Stüdyosu",
  "Scenes": "Sahneler",
  "Scene Builder": "Sahne Kurucu",
  "Flows": "Akışlar",
  "All Featured": "Tümü Öne Çıkanlar",
  "Official": "Resmi",
  "Workspace": "Çalışma Alanı",
  "User Pack": "Kullanıcı Paketi",
  "L2 Script Flow": "L2 Betik Akışı",
  "L1 Declarative Flow": "L1 Bildirimli Akış",
  "Click to open runner · unpin anytime in Flows": "Çalıştırıcıyı açmak için tıkla · Akışlar'dan sabitlemeyi kaldırabilirsin",

  // Google Flow Header, Sign-in, Credits & Accounts
  "Sign in to Google Flow": "Google Flow'a Giriş Yap",
  "Open Google Flow to create images and videos with your credits. No API key needed.": "Kredilerinle görsel ve video üretmek için Google Flow'u aç. API anahtarı gerekmez.",
  "Import": "İçe Aktar",
  "Add a downloaded image as a layer or an MP4 to the timeline": "İndirilen görseli katman olarak veya MP4'ü zaman çizelgesine ekle",
  "Review the cost before each new generation.": "Her yeni üretimden önce maliyeti gözden geçir.",
  "Use your Google Flow credits. Pricing is set by Flow.": "Google Flow kredilerini kullan. Fiyatlandırma Flow tarafından belirlenir.",
  "Sign in with Google the first time. Review the credit cost before you generate.": "İlk seferde Google ile giriş yap. Üretmeden önce kredi maliyetini kontrol et.",
  "Create image": "Görsel oluştur",
  "Create video": "Video oluştur",
  "Create with Google Flow": "Google Flow ile Üret",
  "Create images and videos with your Flow credits.": "Flow kredilerinle görsel ve video oluştur.",
  "Review the cost before submitting.": "Göndermeden önce maliyeti incele.",
  "Create with Google Flow credits": "Google Flow kredileriyle oluştur",
  "Use your own Flow credits. No API key needed.": "Kendi Flow kredilerini kullan. API anahtarı gerekmez.",
  "Choose an account in Chrome": "Chrome'da bir hesap seç",
  "Open All media or confirm a new project": "Tüm medya'yı aç veya yeni projeyi onayla",
  "Check the folder and cost before generating": "Üretmeden önce klasörü ve maliyeti kontrol et",
  "Continue last project": "Son projeye devam et",
  "Sign in to Flow with Google": "Google ile Flow'a Giriş Yap",
  "Reopen your last Flow project in Chrome without creating anything.": "Yeni bir şey oluşturmadan son Flow projeni Chrome'da yeniden aç.",
  "No extension or API key is required. You approve the cost before generation. Already signed in? Connect your current project.": "Eklenti veya API anahtarı gerekmez. Üretimden önce maliyeti sen onaylarsın. Zaten giriş yaptıysan geçerli projeyi bağla.",
  "Use current Flow window": "Geçerli Flow penceresini kullan",
  "Connect current project": "Geçerli projeyi bağla",
  "Connecting…": "Bağlanıyor…",
  "Forget last project": "Son projeyi unut",
  "Stop waiting": "Beklemeyi durdur",
  "Check again": "Tekrar kontrol et",
  "Open Accessibility settings": "Erişilebilirlik ayarlarını aç",
  "Allow Antigravity to connect to Chrome": "Antigravity'nin Chrome'a bağlanmasına izin ver",
  "Mac Accessibility permission allows control of other apps. Craft Flow uses it to operate Flow’s controls, check costs and retrieve results.": "Mac Erişilebilirlik izni diğer uygulamaları kontrol etmeyi sağlar. Flow Düzenleyici bunu Flow kontrollerini yönetmek, maliyetleri okumak ve sonuçları almak için kullanır.",
  "Find Antigravity in System Settings and turn it on. ": "Sistem Ayarları'nda Antigravity'yi bul ve aç. ",
  "If Antigravity is missing, use + to add it from Applications.": "Antigravity listede yoksa + ile Uygulamalar'dan ekle.",
  "Return here to sign in with Google.": "Google ile giriş yapmak için buraya dön.",
  "Google Chrome not found": "Google Chrome bulunamadı",
  "Could not connect to Chrome": "Chrome'a bağlanılamadı",
  "Could not check Mac permissions": "Mac izinleri kontrol edilemedi",
  "Install Google Chrome from google.com/chrome and open it once. Then check again here. No extension is needed.": "google.com/chrome adresinden Google Chrome'u kurup bir kez aç. Ardından burada tekrar kontrol et. Tarayıcı uzantısı gerekmez.",
  "Check Accessibility access for Antigravity in System Settings, then try again.": "Sistem Ayarları'nda Antigravity için Erişilebilirlik iznini kontrol edip tekrar dene.",
  "Waiting for permission. The panel checks automatically. ": "İzin bekleniyor. Panel otomatik kontrol ediyor. ",
  "Checking the current Flow window…": "Geçerli Flow penceresi kontrol ediliyor…",
  "The window did not change. Bring the desired Flow home page to the front of Chrome, then choose Use current Flow window again.": "Pencere değişmedi. İstediğin Flow ana sayfasını Chrome'da en öne getirip Tekrar Geçerli Flow penceresini kullan'a tıkla.",
  "Project creation was requested and won’t be repeated. ": "Proje oluşturma istendi ve tekrarlanmayacak. ",
  "Review and complete Flow’s Get started or other welcome prompts in Chrome. Craft Flow won’t accept terms for you. This panel will update automatically.": "Chrome'da Flow'un Başlayın veya diğer karşılama adımlarını kendin tamamla. Eklenti senin yerine koşulları kabul etmez. Panel otomatik güncellenir.",
  "Select Projects on the Flow home page in Chrome. If you’re on Quick Flows, switch tabs to open an existing project or come back here to confirm a new one.": "Chrome'daki Flow ana sayfasında Projeler'i seç. Quick Flows sekmesindeysen var olan bir projeyi açmak için sekmeyi değiştir veya yeni proje onaylamak için buraya dön.",
  "Check your Flow account in Chrome, open its saved project and choose Connect current project.": "Chrome'da Flow hesabını kontrol et, kayıtlı projesini aç ve Geçerli projeyi bağla'yı seç.",
  "Use the Flow avatar to check the account you want to add. Open and connect an existing project or create a blank one.": "Eklemek istediğin hesabı Flow avatarından kontrol et. Var olan bir projeyi açıp bağla veya boş bir proje oluştur.",
  "Click your Flow avatar in Chrome to check your account and benefits. Confirm to create one blank project with this account at no credit cost.": "Hesabını ve haklarını görmek için Chrome'da Flow avatarına tıkla. Kredi harcamadan boş bir proje oluşturmak için onayla.",
  "Waiting for Flow to open the project. If it opened in another window, bring its library to the front in Chrome and choose Connect current project. No second project will be created.": "Flow'un projeyi açması bekleniyor. Başka pencerede açıldıysa kitaplığı Chrome'da öne getirip Geçerli projeyi bağla'yı seç. İkinci bir proje oluşturulmaz.",
  "Preparing your blank project…": "Boş projen hazırlanıyor…",
  "Checking the selected account and project…": "Seçilen hesap ve proje kontrol ediliyor…",
  "Opening Chrome…": "Chrome açılıyor…",
  "Checking the Chrome window…": "Chrome penceresi kontrol ediliyor…",
  "Check that the selected account is signed in to Flow and keep the original project tab open in Chrome.": "Seçilen hesabın Flow'a giriş yaptığından emin ol ve asıl proje sekmesini Chrome'da açık tut.",
  "Still waiting. Check Chrome for Google verification or Flow’s welcome steps. If Flow says this account is ineligible, stop waiting.": "Hâlâ bekleniyor. Chrome'da Google doğrulaması veya Flow karşılama adımı var mı kontrol et. Flow bu hesabın uygun olmadığını söylüyorsa beklemeyi durdur.",
  "Choose your account in Chrome and complete Google verification if prompted. Review any first-use prompts in Flow. This panel will update automatically.": "Chrome'da hesabını seç ve istenirse Google doğrulamasını tamamla. İlk kullanım adımlarını onayla. Panel otomatik güncellenecek.",
  "Creating…": "Oluşturuluyor…",
  "Confirm account and create project": "Hesabı onayla ve proje oluştur",
  "Show Flow window": "Flow penceresini göster",
  "Show project window": "Proje penceresini göster",
  "Sign in in Chrome": "Chrome'da giriş yap",
  "Use the Flow avatar to switch accounts in Chrome. If signed in elsewhere, bring that Flow home window to the front.": "Chrome'da hesap değiştirmek için Flow avatarını kullan. Başka pencerede açıksa o Flow ana penceresini öne getir.",
  "To switch accounts, open flow.google.com in the desired Chrome window, bring it to the front, then choose Use current Flow window.": "Hesap değiştirmek için istediğin Chrome penceresinde flow.google.com'u aç, öne getir ve Geçerli Flow penceresini kullan'a tıkla.",
  "Already have a project open? Bring its library to the front in Chrome, then choose Connect current project.": "Zaten açık bir projen var mı? Kitaplığını Chrome'da öne getir ve Geçerli projeyi bağla'yı seç.",
  "Original Chrome window unavailable": "Asıl Chrome penceresine erişilemiyor",
  "Project creation was requested. Open the project from the Flow home page, then choose Connect current project here. Craft Flow won’t create another one.": "Proje oluşturma istendi. Flow ana sayfasından projeyi açıp burada Geçerli projeyi bağla'yı seç. İkinci proje oluşturulmaz.",
  "Reopen your saved project in Chrome without creating a new one.": "Yeni oluşturmadan kayıtlı projeni Chrome'da yeniden aç.",
  "Reopen Chrome to continue signing in. If a project is already open, bring its library to the front in Chrome and choose Connect current project.": "Girişe devam etmek için Chrome'u yeniden aç. Bir proje zaten açıksa kitaplığını öne getirip Geçerli projeyi bağla'yı seç.",
  "Open Flow home": "Flow ana sayfasını aç",
  "Reopen Chrome": "Chrome'u yeniden aç",
  "Continue checking the saved project window without creating a new project.": "Yeni proje oluşturmadan kayıtlı proje penceresini kontrol etmeye devam et.",
  "Project creation was requested. Continue to check the same window without creating another project.": "Proje oluşturma istendi. Başka proje oluşturmadan aynı pencereyi kontrol etmeye devam et.",
  "Sign-in checks are paused. Resume within 30 minutes of starting. Check your account before creating a project or connecting an existing one.": "Giriş kontrolleri duraklatıldı. Başladıktan sonra 30 dakika içinde devam et. Proje oluşturmadan veya bağlamadan önce hesabını kontrol et.",
  "Continue connecting": "Bağlanmaya devam et",
  "Continue sign-in": "Girişe devam et",
  "Switch account": "Hesap değiştir",
  "Add account": "Hesap ekle",
  "Checking account…": "Hesap kontrol ediliyor…",
  "Account not verified": "Hesap doğrulanmadı",
  "Check connection": "Bağlantıyı kontrol et",
  "Balance unavailable": "Bakiye alınamadı",
  " credits": " kredi",
  "credits": "kredi",
  "Current": "Geçerli",
  "Switch": "Geçiş Yap",
  "Open in Chrome": "Chrome'da aç",
  "Forget": "Unut",
  "Refresh list": "Listeyi yenile",
  "Checking Flow accounts and credits in Chrome…": "Chrome'daki Flow hesapları ve kredileri kontrol ediliyor…",
  "No accounts to switch to yet. Add one, or open a Flow project in Chrome and refresh.": "Henüz geçiş yapılacak hesap yok. Bir hesap ekle veya Chrome'da bir Flow projesi açıp yenile.",
  "Some accounts could not be verified. Select the Flow project tab in its Chrome window, then refresh the list.": "Bazı hesaplar doğrulanamadı. Chrome penceresinde Flow proje sekmesini seçip listeyi yenile.",
  "Back to creation": "Üretime dön",
  "Forget this account’s project?": "Bu hesabın projesi unutulsun mu?",
  "Only the project saved on this device will be forgotten. You stay signed in to Google and your work stays in Flow.": "Yalnızca bu cihazdaki kayıtlı proje unutulur. Google oturumun açık kalır ve çalışmaların Flow'da saklanır.",
  "Keep": "Tut",
  "Removing…": "Kaldırılıyor…",
  "Confirm removal": "Kaldırmayı onayla",
  "Could not verify the accounts. Refresh the list and try again.": "Hesaplar doğrulanamadı. Listeyi yenileyip tekrar dene.",
  "Verify the Flow account and project in Chrome, then choose Check connection.": "Chrome'da Flow hesabını ve projesini doğrulayıp Bağlantıyı kontrol et'e tıkla.",
  "Check credits": "Krediyi kontrol et",
  "Confirm generation": "Üretimi onayla",
  "Edit": "Düzenle",
  "Change project": "Projeyi değiştir",
  "Retrieve from Flow": "Flow'dan Al",
  "Creating image in Flow": "Flow'da görsel oluşturuluyor",
  "Creating video in Flow": "Flow'da video oluşturuluyor",
  "Checking and importing the selected media…": "Seçilen medya kontrol edilip içe aktarılıyor…",
  "Checking settings and waiting for Flow. Please don't submit again.": "Ayarlar kontrol ediliyor ve Flow bekleniyor. Lütfen tekrar gönderme.",
  "Submitted. Resume tracking in the original project.": "Gönderildi. Takibi asıl projede sürdür.",
  "Imported into the original project.": "Asıl projeye içe aktarıldı.",
  "Flow clip added to timeline": "Flow klibi zaman çizelgesine eklendi",
  "Flow image added as a layer": "Flow görseli katman olarak eklendi",
  "Check Flow for your result.": "Sonucun için Flow'u kontrol et.",
  "Import Flow media": "Flow medyasını içe aktar",
  "Project changed. Choose the file again.": "Proje değişti. Dosyayı tekrar seç.",
  "Added the clip to your timeline": "Klip zaman çizelgene eklendi",
  "Added the image as a layer": "Görsel katman olarak eklendi",
  "Import failed": "İçe aktarma başarısız",
  "Queued in Flow": "Flow'da sırada",
  "Flow reports 100% · Waiting for the original": "Flow %100 bildiriyor · Orijinal bekleniyor",
  "Another window is checking. We’ll continue shortly.": "Başka bir pencere kontrol ediyor. Kısa süre içinde devam edeceğiz.",
  "Your result is ready. Return to Antigravity and keep the original project window unminimized to continue.": "Sonucun hazır. Devam etmek için Antigravity'ye dön ve asıl proje penceresini küçültmeden açık tut.",
  "Generation was submitted. Check the result before creating again.": "Üretim gönderildi. Tekrar oluşturmadan önce sonucu kontrol et.",
  "Waiting stopped. Flow may still finish your request. Avoid resubmitting.": "Bekleme durduruldu. Flow isteğini yine de tamamlayabilir. Tekrar göndermekten kaçın.",
  "Import stopped. Check your project and Downloads.": "İçe aktarma durduruldu. Projeni ve İndirilenler'i kontrol et.",
  "Multiple results have the same name. Automatic import stopped. Open the original project, check the preview, download the original and choose Import media. No need to generate again.": "Aynı ada sahip birden çok sonuç var. Otomatik içe aktarma durduruldu. Asıl projeyi açıp önizlemeyi kontrol et, orijinali indir ve Medya içe aktar'ı seç. Tekrar üretmene gerek yok.",
  "Flow displayed an error. Checks paused without retrying. Review the original project before submitting again.": "Flow bir hata gösterdi. Kontroller yeniden denemeden duraklatıldı. Tekrar göndermeden önce asıl projeyi incele.",
  "Download folder unavailable. No download started. Choose the folder Chrome uses, then find the completed work. No need to generate again.": "İndirme klasörüne erişilemiyor. İndirme başlatılmadı. Chrome'un kullandığı klasörü seçip tamamlanan işi bul. Tekrar üretmene gerek yok.",
  "No matching original arrived within 60 seconds. Check Chrome’s download location. Drop the downloaded file here, or check the folder and find the completed work. Do not generate again.": "60 saniye içinde eşleşen orijinal dosya gelmedi. Chrome'un indirme konumunu kontrol et. İndirilen dosyayı buraya bırak veya klasörü kontrol edip tamamlanan işi bul. Tekrar üretme.",
  "Find completed work": "Tamamlanan işi bul",
  "Resume and import": "Devam et ve içe aktar",
  "Pause checks": "Kontrolleri duraklat",
  "Stop recovery": "Kurtarmayı durdur",
  "Keep record": "Kaydı tut",
  "Clear local record": "Yerel kaydı temizle",
  "Open original project": "Asıl projeyi aç",
  "Refresh results": "Sonuçları yenile",
  "Import original image": "Orijinal görseli içe aktar",
  "Import original video": "Orijinal videoyu içe aktar",
  "Import media": "Medya içe aktar",
  "Choose folder": "Klasör seç",
  "Reset to default": "Varsayılana sıfırla",
  "Check available models": "Kullanılabilir modelleri kontrol et",
  "Personal credits": "Kişisel krediler",
  "Copy URL": "URL'yi kopyala",
  "Copied": "Kopyalandı",
  "Copy manually": "Elle kopyala",

  // Flow Tasks Modal
  "Take over": "Devral",
  "Flow Tasks & Imports": "Flow Görevleri ve İçe Aktarımlar",

  // Core Canvas & Extract / SVG Modules
  "SVG Editor · Editable Layered Vector Studio": "SVG Düzenleyici · Düzenlenebilir Katmanlı Vektör Stüdyosu",
  "Image Extract · RGBA Layer Decomposition": "Görsel Ayrıştırma · RGBA Katman Çözümleme",
  "Generate layered SVG with live <text> nodes and semantic groups from a prompt, or convert any flat image into editable layered SVG.": "Bir istemden canlı <text> düğümleri ve anlamlı gruplar içeren katmanlı SVG üret veya herhangi bir görseli düzenlenebilir katmanlı SVG'ye dönüştür.",
  "Drop or pick a local image to decompose it into 2–6 pixel-aligned RGBA layers with auto-inpainted occluded backgrounds via Nano Banana 3.": "Nano Banana 3 ile arka planı otomatik tamamlanan 2–6 piksel hizalı RGBA katmana ayırmak için yerel bir görsel bırak veya seç.",
  "Output type": "Çıktı türü",
  "Image": "Görsel",
  "Clear": "Temizle",
  "Drop image / SVG here, click to browse, or press Cmd+V to paste": "Görsel / SVG bırak, göz atmak için tıkla veya Cmd+V ile yapıştır",
  "PNG · JPG · WebP · SVG — reads directly from local workspace with zero cloud upload": "PNG · JPG · WebP · SVG — buluta yüklemeden doğrudan yerel çalışma alanından okur",
  "Creative prompt": "Yaratıcı istem",
  "Describe motion, camera and sound. A low camera follows a paper boat across a lake as birds sing in the distance.": "Hareketi, kamerayı ve sesi tarif et. Uzakta kuşlar öterken alçak bir kamera gölde kağıt bir tekneyi takip eder.",
  "Describe your image. A red paper boat floats on a misty lake at sunrise.": "Görselini tarif et. Gün doğumunda sisli bir gölde kırmızı kağıt tekne süzülür.",
  "Optional hint: specify elements to separate or keep as editable text…": "İsteğe bağlı ipucu: ayrılacak öğeleri veya düzenlenebilir metin olarak kalacakları belirt…",
  "Optional split hint: e.g. 'separate camera, amber prism, coffee cup, and walnut desk into distinct layers'…": "İsteğe bağlı ayırma ipucu: örn. 'kamerayı, kehribar prizmayı, kahve fincanını ve ceviz masayı ayrı katmanlara ayır'…",
  "Or describe a scene directly — Nano Banana 3 generates and splits it into RGBA layers…": "Veya doğrudan bir sahne tarif et — Nano Banana 3 sahneyi üretip RGBA katmanlara ayırır…",
  "Aspect ratio": "En boy oranı",
  "Resolution": "Çözünürlük",
  "2K (Rec)": "2K (Önerilen)",
  "1K Fast": "1K Hızlı",
  "Target layer count": "Hedef katman sayısı",
  "Layer resolution": "Katman çözünürlüğü",
  "2K High-Res": "2K Yüksek Çöz.",
  "Convert to Layered SVG": "Katmanlı SVG'ye Dönüştür",
  "Generate Layered SVG": "Katmanlı SVG Oluştur",
  "Extract RGBA Layers": "RGBA Katmanları Ayrıştır",
  "Import an image or MP4": "Görsel veya MP4 içe aktar",
  "or drop it here": "veya buraya bırak",
  "Add an image or open an SVG from the workspace": "Çalışma alanından bir görsel ekle veya SVG aç",
  "Open SVG editor": "SVG düzenleyiciyi aç",
  "Workspace Quick Media": "Çalışma Alanı Hızlı Medya",
  "Paste any local folder, image, or SVG path and press Enter…": "Herhangi bir yerel klasör, görsel veya SVG yolu yapıştırıp Enter'a bas…",
  "Scan": "Tara",
  "Double-click to rename": "Yeniden adlandırmak için çift tıkla",
  "Hide": "Gizle",
  "Show": "Göster",
  "Unlock": "Kilidi Aç",
  "Lock": "Kilitle",
  "Extract a new image": "Yeni görsel ayrıştır",
  "Add Layer": "Katman Ekle",
  "Open local image or SVG": "Yerel görsel veya SVG aç",
  "Text": "Metin",
  "Zoom out": "Uzaklaştır",
  "Reset fit view": "Sığdırmayı sıfırla",
  "Zoom in": "Yakınlaştır",
  "Layers": "Katmanlar",
  "Polished": "Cilalı",
  "Split A/B": "Bölünmüş A/B",
  "Mask Inpaint Mode": "Maske Tamamlama Modu",
  "Inpaint instruction (e.g. warm brass lamp)…": "Tamamlama talimatı (örn. sıcak pirinç lamba)…",
  "Apply Inpaint": "Tamamlamayı Uygula",
  "Exit mask mode": "Maske modundan çık",
  "Drag to rotate": "Döndürmek için sürükle",
  "Reset 3D orbit": "3D açıyı sıfırla",
  "Vector Edit": "Vektör Düzenle",
  "3D Explode": "3D Patlat",
  "SVG 3D Depth": "SVG 3D Derinlik",
  "Prompt a new editable layered SVG (double-click canvas text to edit live)…": "Yeni düzenlenebilir katmanlı SVG için istem yaz (canlı düzenlemek için tuvaldeki metne çift tıkla)…",
  "Text to SVG": "Metinden SVG",
  "Image to SVG": "Görselden SVG",
  "Tip: Click to drag any element · Double-click text to edit live": "İpucu: Öğeleri sürüklemek için tıkla · Canlı düzenlemek için metne çift tıkla",
  "AI Layer Edit": "Yapay Zeka Katman Düzenleme",
  "AI Edit Selected Layer": "Seçili Katmanı YZ ile Düzenle",
  "Upscale 2K": "2K Yükselt",
  "Upscale 4K": "4K Yükselt",
  "Upscale 8K": "8K Yükselt",
  "RGBA Cutout": "RGBA Kesim",
  "Mask Inpaint": "Maske Tamamla",
  "Outpaint": "Dışa Genişlet",
  "Crop": "Kırp",
  "Replace": "Değiştir",
  "Target Ratio": "Hedef Oran",
  "Direction": "Yön",
  "All Sides": "Tüm Kenarlar",
  "Left": "Sol",
  "Right": "Sağ",
  "Top": "Üst",
  "Bottom": "Alt",
  "Run Outpaint": "Genişletmeyi Çalıştır",
  "Crop Preset (centered on subject)": "Kırpma Şablonu (özneye ortalı)",
  "Trim Alpha Bounds (Tight)": "Alfa Sınırlarını Kırp (Sıkı)",
  "1:1 Square": "1:1 Kare",
  "16:9 Widescreen": "16:9 Geniş Ekran",
  "4:3 Classic": "4:3 Klasik",
  "9:16 Portrait": "9:16 Dikey",
  "Apply Crop (Undoable)": "Kırpmayı Uygula (Geri Alınabilir)",
  "Arrange & Transform": "Hizala ve Dönüştür",
  "Bring forward": "Öne getir",
  "Send backward": "Arkaya gönder",
  "Flip horizontal": "Yatay çevir",
  "Flip vertical": "Dikey çevir",
  "Reset transform": "Dönüşümü sıfırla",
  "Feather": "Yumuşatma",
  "Color & Filters": "Renk ve Filtreler",
  "Canvas Backdrop": "Tuval Arka Planı",
  "Alpha": "Şeffaf",
  "Select a layer on the left to inspect properties": "Özellikleri görmek için soldan bir katman seç",
  "Delete selected layer": "Seçili katmanı sil",
  "Harmonize ambient lighting & contact shadows with Nano Banana 3": "Ortam ışığını ve temas gölgelerini Nano Banana 3 ile eşitle",
  "Click any text, shape, or group on the canvas to edit; double-click text to edit inline.": "Düzenlemek için tuvalde metin, şekil veya gruba tıkla; metni yerinde düzenlemek için çift tıkla.",
  "Embedded Image AI Edit (NB3)": "Gömülü Görsel YZ Düzenleme (NB3)",
  "Restyle or relight only this embedded image while keeping all vector text intact…": "Tüm vektör metinleri koruyarak yalnızca bu gömülü görseli yeniden stillendir veya ışıklandır…",
  "AI Edit": "YZ Düzenle",
  "Cutout": "Kesim",
  "Live Text Content (&lt;text&gt;)": "Canlı Metin İçeriği (&lt;text&gt;)",
  "Font Size (px)": "Yazı Boyutu (px)",
  "Weight": "Kalınlık",
  "Tracking (px)": "Harf Aralığı (px)",
  "Fill Color": "Dolgu Rengi",
  "Font Family": "Yazı Tipi",
  "Appearance": "Görünüm",
  "Blend Mode": "Karışım Modu",
  "Node Transform": "Düğüm Dönüşümü",
  "Color & Filters (CSS)": "Renk ve Filtreler (CSS)",
  "Delete selected element": "Seçili öğeyi sil",
  "Cancel": "İptal",
  "Confirm": "Onayla",

  // Settings, Diagnostics & Updates
  "Local Media Runtime Health": "Yerel Medya Çalışma Ortamı Sağlığı",
  "Re-check": "Tekrar Kontrol Et",
  "Missing": "Eksik",
  "Ready": "Hazır",
  "Not found": "Bulunamadı",
  "Chrome (SVG Raster)": "Chrome (SVG Raster)",
  "Copy the last environment and connection checks. Account details, paths, prompts and keys are excluded. Nothing is uploaded.": "Son ortam ve bağlantı kontrollerini kopyala. Hesap bilgileri, dosya yolları, istemler ve anahtarlar hariç tutulur. Hiçbir şey yüklenmez.",
  "Copy diagnostics": "Tanılama bilgilerini kopyala",
  "Diagnostics": "Tanılama",
  "Active Channel": "Etkin Kanal",
  "Paused (Invalid Base URL)": "Duraklatıldı (Geçersiz Base URL)",
  "Unconfigured": "Yapılandırılmamış",
  "Source": "Kaynak",
  "Native Video": "Yerel Video",
  "Use Google Flow in the header for membership credits. The APIs here are billed separately.": "Üyelik kredileri için üst başlıktaki Google Flow'u kullan. Buradaki API'ler ayrıca ücretlendirilir.",
  "Generation service": "Üretim servisi",
  "Auto (Gemini API key, then Vertex AI)": "Otomatik (Gemini API anahtarı, sonra Vertex AI)",
  "Gemini API Key (AI Studio / Custom Compatible Gateway)": "Gemini API Anahtarı (AI Studio / Uyumlu Ağ Geçidi)",
  "Vertex AI (Google Cloud ADC)": "Vertex AI (Google Cloud ADC)",
  "ADC found — enter Project ID": "ADC bulundu — Proje Kimliği gir",
  "No local ADC found": "Yerel ADC bulunamadı",
  "gcloud CLI not detected": "gcloud CLI algılanmadı",
  "Connect Vertex AI (ADC)": "Vertex AI (ADC) Bağla",
  "Refresh": "Yenile",
  "API settings": "API ayarları",
  "Checking…": "Kontrol ediliyor…",
  "Local media runtime re-checked": "Yerel medya çalışma ortamı tekrar kontrol edildi",
  "Re-check failed": "Tekrar kontrol başarısız",
  "Refresh failed": "Yenileme başarısız",
  "API settings saved": "API ayarları kaydedildi",
  "Cleared saved keys — restored default detection": "Kayıtlı anahtarlar temizlendi — varsayılan algılama geri yüklendi",
  "Clear failed": "Temizleme başarısız",
  "Updating": "Güncelleniyor",
  "Reload": "Yeniden Yükle",
  "Update": "Güncelle",
  "Preview": "Önizleme",
  "Stable": "Kararlı",
  "Checks on open. Downloads only after confirmation.": "Açılışta kontrol eder. Yalnızca onaydan sonra indirir.",
  "Check for updates": "Güncellemeleri kontrol et",
  "Checking for updates…": "Güncellemeler kontrol ediliyor…",
  "Preparing and verifying the package. Keep this panel open.": "Paket hazırlanıyor ve doğrulanıyor. Bu paneli açık tut.",
  "Confirm install": "Kurulumu onayla",
  "Back to preview": "Önizlemeye dön",
  "Recheck": "Tekrar kontrol et",
  "Choose ZIP": "ZIP seç",
  "Switch channel": "Kanal değiştir",
  "Switch to stable": "Kararlı sürüme geç",
  "Up to date on this channel.": "Bu kanalda güncel.",

  // Audio Studio & Flow Music
  "Audio source": "Ses kaynağı",
  "Project tracks": "Proje parçaları",
  "Import or generate a track to preview it and add it to the timeline.": "Önizlemek ve zaman çizelgesine eklemek için bir parça içe aktar veya üret.",
  "Music credit balance": "Müzik kredi bakiyesi",
  "Cost per request unknown. Balance updates may be delayed. Music credits are separate from images and videos.": "İstek başı maliyet bilinmiyor. Bakiye geç güncellenebilir. Müzik kredileri görsel ve videodan ayrıdır.",
  "Check track": "Parçayı kontrol et",
  "Stop tracking locally": "Yerel takibi durdur",
  "Describe the music, e.g. soft solo piano without vocals": "Müziği tarif et, örn. vokalsiz yumuşak solo piyano",
  "Send once · cost unknown": "Bir kez gönder · maliyet bilinmiyor",
  "Prepare draft": "Taslak hazırla",
  "Fills the website composer without sending.": "Göndermeden site yazım kutusunu doldurur.",
  "No API key": "API anahtarı yok",
  "Open Flow Music ↗": "Flow Music'i Aç ↗",
  "Import audio": "Ses içe aktar",
  "MP3 or WAV up to 64 MiB. Imports stay on this device.": "64 MiB'a kadar MP3 veya WAV. İçe aktarılanlar bu cihazda kalır.",
  "Music model": "Müzik modeli",
  "~45 sec to 5 min · 48 kHz": "~45 sn – 5 dk · 48 kHz",
  "Up to ~3 min · 44.1 kHz": "~3 dk'ya kadar · 44.1 kHz",
  "Exit edit": "Düzenlemeden çık",
  "Edit instructions": "Düzenleme talimatları",
  "Mood (optional)": "Ruh hali (isteğe bağlı)",
  "Mood": "Ruh hali",
  "Instrumental": "Enstrümantal",
  "Remove reference": "Referansı kaldır",
  "+ Instrumental reference": "+ Enstrümantal referans",
  "Generate with Gemini key": "Gemini anahtarıyla üret",
  "Create revision": "Revizyon oluştur",
  "Generate music": "Müzik üret",
  "Voiceover script": "Seslendirme metni",
  "Enter a voiceover script in Chinese or English…": "Seslendirme metnini gir…",
  "Voice": "Ses",
  "Generate voiceover": "Seslendirme üret",
  "Local": "Yerel",
  "Retry preview": "Önizlemeyi yeniden dene",
  "Listen": "Dinle",
  "Edit · API": "Düzenle · API",
  "On timeline": "Zaman çizelgesinde",
  "Add to timeline": "Zaman çizelgesine ekle",
  "Added to timeline.": "Zaman çizelgesine eklendi.",

  // Workflows, Ingredients, Parallax, Collage, Stickers, Brush, FormFill, Blueprint, Video, Timeline
  "Workflows · Flow Packs & Plaza": "İş Akışları · Flow Paketleri ve Plaza",
  "New Pack": "Yeni Paket",
  "L2 Official Script": "L2 Resmi Betik",
  "L2 External Script": "L2 Harici Betik",
  "L1 Declarative": "L1 Bildirimli",
  "Unpin from left rail": "Sol çubuktan kaldır",
  "Pin to left rail": "Sol çubuğa sabitle",
  "Unpin": "Kaldır",
  "Pin to Rail": "Çubuğa Sabitle",
  "Audit Required": "Denetim Gerekli",
  "Invalid Config": "Geçersiz Yapılandırma",
  "Search flows, tags, or use cases…": "Akış, etiket veya kullanım senaryosu ara…",
  "Paste GitHub folder/flow.json URL or local workflow directory path…": "GitHub klasör/flow.json URL'si veya yerel iş akışı klasör yolu yapıştır…",
  "No matching workflows found. Try another category or clear your search.": "Eşleşen iş akışı bulunamadı. Başka bir kategori dene veya aramayı temizle.",
  "L2 External Script · Audit Required": "L2 Harici Betik · Denetim Gerekli",
  "Remote Registry": "Uzak Kayıt",
  "Official Curated": "Resmi Seçki",
  "Featured": "Öne Çıkan",
  "Inspect Source": "Kaynağı İncele",
  "Installed · Open →": "Kurulu · Aç →",
  "Uninstall": "Kaldır",
  "Install": "Kur",
  "Pack ID (slug)": "Paket Kimliği (slug)",
  "Display Name": "Görünen Ad",
  "Badge": "Rozet",
  "Runtime Level": "Çalışma Seviyesi",
  "L1 Declarative JSON": "L1 Bildirimli JSON",
  "L2 Python Script": "L2 Python Betiği",
  "Create & Pin": "Oluştur ve Sabitle",
  "Upload": "Yükle",
  "External Script Trust Gate (Source Audit Required)": "Harici Betik Güven Kapısı (Kaynak Denetimi Gerekli)",
  "Audit Source & Trust →": "Kaynağı İncele ve Güven →",
  "Active Project": "Etkin Proje",
  "New Project": "Yeni Proje",
  "No extra parameters required. Ready to run.": "Ek parametre gerekmiyor. Çalıştırmaya hazır.",
  "Output Preview & Handoff": "Çıktı Önizleme ve Aktarım",
  "Edit in Extract →": "Katmanlarda Düzenle →",
  "Open in Parallax →": "Paralaks'ta Aç →",
  "Edit in SVG →": "SVG'de Düzenle →",
  "Open in Scene Builder →": "Sahne Kurucuda Aç →",
  "Ingredients & Characters": "Öğeler ve Karakterler",
  "Clear Active": "Etkinleri Temizle",
  "Add Reference": "Referans Ekle",
  "Name": "Ad",
  "Role": "Rol",
  "Add": "Ekle",
  "Active": "Etkin",
  "Enable": "Etkinleştir",
  "Remove": "Kaldır",
  "Parallax Poster · 2.5D Motion": "Paralaks Poster · 2.5D Hareket",
  "Live Preview": "Canlı Önizleme",
  "Rendered MP4": "İşlenmiş MP4",
  "Go to Extract": "Katmanlara Git",
  "Camera Presets": "Kamera Ön Ayarları",
  "Orbit": "Yörünge",
  "Dolly In": "Yaklaşma",
  "Pan": "Kaydırma",
  "Float": "Süzülme",
  "Reveal": "Ortaya Çıkış",
  "Render Settings": "Render Ayarları",
  "Intensity": "Yoğunluk",
  "Duration": "Süre",
  "Frame Rate (FPS)": "Kare Hızı (FPS)",
  "30 fps (Fast & compact)": "30 fps (Hızlı ve kompakt)",
  "60 fps (Ultra-smooth)": "60 fps (Ultra akıcı)",
  "Render 2.5D MP4": "2.5D MP4 Oluştur",
  "Collage · Auto Cutout & Lighting Fusion": "Kolaj · Otomatik Kesim ve Işık Uyumu",
  "Upload Images": "Görsel Yükle",
  "Build Collage on Canvas": "Tuvalde Kolaj Oluştur",
  "Quick-Pick Workspace Images": "Çalışma Alanından Hızlı Seç",
  "Sticker Maker · Native RGBA": "Çıkartma Oluşturucu · Doğal RGBA",
  "Export Sticker Pack": "Çıkartma Paketini Dışa Aktar",
  "Die-Cut White": "Beyaz Konturlu",
  "Holographic": "Holografik",
  "Hand-Drawn": "El Çizimi",
  "3D Vinyl": "3D Vinil",
  "Clean RGBA": "Temiz RGBA",
  "Generate": "Üret",
  "Extend": "Uzat",
  "Conversational Edit": "Sohbetle Düzenle",
  "Use Current": "Geçerliyi Kullan",
  "16:9 Landscape": "16:9 Yatay",
  "360p Fast Draft": "360p Hızlı Taslak",
  "720p HD": "720p HD",
  "1080p Full HD": "1080p Full HD",
  "4K Ultra HD": "4K Ultra HD",
  "Scene Builder · Timeline & Final Mix": "Sahne Kurucu · Zaman Çizelgesi ve Son Miks",
  "Add Current Frame": "Geçerli Kareyi Ekle",
  "Render Final MP4": "Son MP4'ü Oluştur",
  "Preserve clip audio": "Klip sesini koru",
  "Move left": "Sola taşı",
  "Move right": "Sağa taşı",
  "In (s)": "Başlangıç (sn)",
  "Out (s)": "Bitiş (sn)",
  "AI Captions (.srt) & Hard-Sub Burn": "YZ Altyazı (.srt) ve Gömülü Altyazı",
  "AI Transcribe (.srt)": "YZ Altyazı Çıkar (.srt)",
  "Burn Captions": "Altyazıları Yak",
  "Auto Captions": "Otomatik Altyazı",
  "Run": "Çalıştır",
  "Export": "Dışa Aktar",
  "Close": "Kapat",
  "Save": "Kaydet",
  "Apply": "Uygula",
  "Reset": "Sıfırla",
  "Undo": "Geri Al",
  "Redo": "Yinele",
  "Duplicate": "Çoğalt",
  "Delete": "Sil",
};

/**
 * Translate an English UI string to Turkish.
 * Falls back to pattern matching for dynamic strings, and returns the original English if unknown.
 */
export function translateToTr(en: string): string {
  if (!en) return en;
  const exact = TR_DICT[en];
  if (exact) return exact;

  // Dynamic patterns with counts/labels
  let m: RegExpMatchArray | null;

  if ((m = /^Recent Projects \((\d+)\)$/.exec(en))) {
    return `Son Projeler (${m[1]})`;
  }
  if ((m = /^(\d+)\s+layers?$/i.exec(en))) {
    return `${m[1]} katman`;
  }
  if ((m = /^(\d+)\s+Layers$/.exec(en))) {
    return `${m[1]} Katman`;
  }
  if ((m = /^(\d+)\s+credits?$/i.exec(en))) {
    return `${m[1]} kredi`;
  }
  if ((m = /^(\d+)\s+items?$/i.exec(en))) {
    return `${m[1]} öğe`;
  }
  if ((m = /^(\d+)\s+files?$/i.exec(en))) {
    return `${m[1]} dosya`;
  }
  if ((m = /^(\d+)\s+Stickers?$/i.exec(en))) {
    return `${m[1]} Çıkartma`;
  }
  if ((m = /^Project · (.+)$/.exec(en))) {
    return `Proje · ${m[1]}`;
  }
  if ((m = /^Output:\s*(.+)$/.exec(en))) {
    return `Çıktı: ${m[1]}`;
  }
  if ((m = /^Final MP4:\s*(.+)$/.exec(en))) {
    return `Son MP4: ${m[1]}`;
  }
  if ((m = /^BG · (.+)$/.exec(en))) {
    return `Arka Plan · ${m[1]}`;
  }
  if ((m = /^FG (\d+) · $/.exec(en))) {
    return `Ön Plan ${m[1]} · `;
  }
  if ((m = /^Update available · (.+)$/.exec(en))) {
    return `Güncelleme mevcut · ${m[1]}`;
  }
  if ((m = /^Switch to stable (.+)$/.exec(en))) {
    return `Kararlı sürüme geç ${m[1]}`;
  }
  if ((m = /^Installed "(.+)" \(contains L2 script — audit source & trust before running\)$/.exec(en))) {
    return `"${m[1]}" kuruldu (L2 betik içerir — çalıştırmadan önce kaynağı incele ve güven)`;
  }
  if ((m = /^Installed "(.+)"\. Ready to run!$/.exec(en))) {
    return `"${m[1]}" kuruldu. Çalıştırmaya hazır!`;
  }
  if ((m = /^Installed (.+)$/.exec(en))) {
    return `Kuruldu ${m[1]}`;
  }
  if ((m = /^Imported "(.+)" \(contains L2 script — audit source & trust before running\)$/.exec(en))) {
    return `"${m[1]}" içe aktarıldı (L2 betik içerir — çalıştırmadan önce kaynağı incele ve güven)`;
  }
  if ((m = /^Imported workflow "(.+)"$/.exec(en))) {
    return `"${m[1]}" iş akışı içe aktarıldı`;
  }
  if ((m = /^Uninstalled workflow "(.+)"$/.exec(en))) {
    return `"${m[1]}" iş akışı kaldırıldı`;
  }
  if ((m = /^Uninstall workflow "(.+)"\? Existing project outputs will not be deleted\.$/.exec(en))) {
    return `"${m[1]}" iş akışı kaldırılsın mı? Mevcut proje çıktıları silinmeyecek.`;
  }
  if ((m = /^Extract (\d+) layers$/i.exec(en))) {
    return `${m[1]} katmana ayır`;
  }
  if ((m = /^Target (\d+) layers · auto-inpainting occluded background & computing tight bboxes \(~30–50s\)$/.exec(en))) {
    return `Hedef ${m[1]} katman · gizli arka plan otomatik tamamlanıyor ve sınır kutuları hesaplanıyor (~30–50 sn)`;
  }
  if ((m = /^Extracted (\d+) independent RGBA layers$/.exec(en))) {
    return `${m[1]} bağımsız RGBA katman ayrıştırıldı`;
  }
  if ((m = /^task: SVG_LAYERING · (.+?) · (.+?) \(live <text> & semantic groups, ~35–60s\)$/.exec(en))) {
    return `görev: SVG_LAYERING · ${m[1]} · ${m[2]} (canlı <text> ve anlamlı gruplar, ~35–60 sn)`;
  }
  if ((m = /^Layer "(.+)" updated$/.exec(en))) {
    return `"${m[1]}" katmanı güncellendi`;
  }
  if ((m = /^Reverted layer "(.+)" to previous version$/.exec(en))) {
    return `"${m[1]}" katmanı önceki sürüme döndürüldü`;
  }
  if ((m = /^AI-editing layer "(.+)"$/.exec(en))) {
    return `"${m[1]}" katmanı YZ ile düzenleniyor`;
  }
  if ((m = /^Upscaling "(.+)" to (.+)$/.exec(en))) {
    return `"${m[1]}" katmanı ${m[2]} çözünürlüğe yükseltiliyor`;
  }
  if ((m = /^Running RGBA cutout on "(.+)"$/.exec(en))) {
    return `"${m[1]}" üzerinde RGBA kesim çalıştırılıyor`;
  }
  if ((m = /^Inpainting masked area on "(.+)"$/.exec(en))) {
    return `"${m[1]}" üzerindeki maskeli alan tamamlanıyor`;
  }
  if ((m = /^Outpainting "(.+)" \((.+)\)$/.exec(en))) {
    return `"${m[1]}" dışa genişletiliyor (${m[2]})`;
  }
  if ((m = /^Cropping layer "(.+)"$/.exec(en))) {
    return `"${m[1]}" katmanı kırpılıyor`;
  }
  if ((m = /^Edit only '(.+)': e\.g\. matte ceramic texture or warm golden rim light…$/.exec(en))) {
    return `Yalnızca '${m[1]}' katmanını düzenle: örn. mat seramik doku veya sıcak altın kenar ışığı…`;
  }
  if ((m = /^Revert v(\d+)$/.exec(en))) {
    return `v${m[1]} sürümüne dön`;
  }
  if ((m = /^Failed to load SVG:\s*(.+)$/.exec(en))) {
    return `SVG yüklenemedi: ${m[1]}`;
  }
  if ((m = /^Opened local SVG:\s*(.+)$/.exec(en))) {
    return `Yerel SVG açıldı: ${m[1]}`;
  }
  if ((m = /^Added layer:\s*(.+)$/.exec(en))) {
    return `Katman eklendi: ${m[1]}`;
  }
  if ((m = /^Staged media:\s*(.+)$/.exec(en))) {
    return `Medya hazırlandı: ${m[1]}`;
  }
  if ((m = /^Loaded image:\s*(.+)$/.exec(en))) {
    return `Görsel yüklendi: ${m[1]}`;
  }
  if ((m = /^Exported:\s*(.+)$/.exec(en))) {
    return `Dışa aktarıldı: ${m[1]}`;
  }
  if ((m = /^Exported sticker pack to:\s*(.+)$/.exec(en))) {
    return `Çıkartma paketi dışa aktarıldı: ${m[1]}`;
  }
  if ((m = /^2\.5D MP4 rendered:\s*(.+)$/.exec(en))) {
    return `2.5D MP4 oluşturuldu: ${m[1]}`;
  }
  if ((m = /^Payload too large \((.+) MB\) — exceeds the 8\.4 MB MCP Stdio frame limit\. Compress the image or load via local file path\.$/.exec(en))) {
    return `Veri çok büyük (${m[1]} MB) — 8.4 MB MCP Stdio sınırını aşıyor. Görseli sıkıştır veya yerel dosya yolundan yükle.`;
  }
  if ((m = /^Image too large \((.+) MB\)\. Inline upload limit is 6 MB — paste a local file path or use Scan Folder for zero-copy loading\.$/.exec(en))) {
    return `Görsel çok büyük (${m[1]} MB). Satır içi yükleme sınırı 6 MB — kopyalamasız yükleme için yerel dosya yolu yapıştır veya Klasörü Tara'yı kullan.`;
  }
  if ((m = /^Image too large \((.+) MB\)\. Direct upload limit is 6 MB — paste a local file path instead\.$/.exec(en))) {
    return `Görsel çok büyük (${m[1]} MB). Doğrudan yükleme sınırı 6 MB — bunun yerine yerel dosya yolu yapıştır.`;
  }
  if ((m = /^Image too large \((.+) MB\)\. Side-pane upload limit is 6 MB \(MCP Stdio 10 MB frame cap\); enter the local file path instead\.$/.exec(en))) {
    return `Görsel çok büyük (${m[1]} MB). Yan panel yükleme sınırı 6 MB (MCP Stdio 10 MB sınırı); bunun yerine yerel dosya yolunu gir.`;
  }
  if ((m = /^Agent updated "(.+)"\. Unsaved edits on "(.+)" were preserved\.$/.exec(en))) {
    return `Ajan "${m[1]}" projesini güncelledi. "${m[2]}" üzerindeki kaydedilmemiş değişiklikler korundu.`;
  }
  if ((m = /^Project not saved:\s*(.+)$/.exec(en))) {
    return `Proje kaydedilmedi: ${m[1]}`;
  }
  if ((m = /^Export aborted: visible layer "(.+)" failed to load or is missing\.$/.exec(en))) {
    return `Dışa aktarma durduruldu: görünür katman "${m[1]}" yüklenemedi veya eksik.`;
  }
  if ((m = /^This group has (\d+) embedded images\. Select a specific <image> node in the layer tree first\.$/.exec(en))) {
    return `Bu grupta ${m[1]} gömülü görsel var. Önce katman ağacından belirli bir <image> düğümü seç.`;
  }
  if ((m = /^Duplicate id="(.+)" found in SVG — edit aborted for safety\.$/.exec(en))) {
    return `SVG içinde yinelenen id="${m[1]}" bulundu — güvenlik için düzenleme durduruldu.`;
  }
  if ((m = /^Nano Banana 3 is running (.+) on embedded image$/.exec(en))) {
    return `Nano Banana 3 gömülü görsel üzerinde ${m[1]} işlemini çalıştırıyor`;
  }
  if ((m = /^SVG embedded image (.+) complete$/.exec(en))) {
    return `SVG gömülü görsel ${m[1]} işlemi tamamlandı`;
  }
  if ((m = /^Polish finished in background for "(.+)"\.$/.exec(en))) {
    return `"${m[1]}" için cilalama arka planda tamamlandı.`;
  }
  if ((m = /^Ratio (.+)$/.exec(en))) {
    return `Oran ${m[1]}`;
  }
  if ((m = /^Brush (\d+)px$/.exec(en))) {
    return `Fırça ${m[1]}px`;
  }
  if ((m = /^Size (\d+)px$/.exec(en))) {
    return `Boyut ${m[1]}px`;
  }
  if ((m = /^Export Sliced RGBA Sticker Pack \((\d+) PNGs\)$/.exec(en))) {
    return `Dilimlenmiş RGBA Çıkartma Paketini Dışa Aktar (${m[1]} PNG)`;
  }
  if ((m = /^Auto-Sliced Transparent RGBA Stickers \((\d+)\)$/.exec(en))) {
    return `Otomatik Dilimlenen Şeffaf RGBA Çıkartmalar (${m[1]})`;
  }
  if ((m = /^Generated and sliced (\d+) transparent PNG stickers$/.exec(en))) {
    return `${m[1]} adet şeffaf PNG çıkartma üretildi ve dilimlendi`;
  }
  if ((m = /^The directory digest changed from (<span class="mono">.+?<\/span>) to (<span class="mono">.+?<\/span>) while loading full text\. Re-audit the updated source below before trusting\.$/.exec(en))) {
    return `Tam metin yüklenirken klasör özeti ${m[1]} değerinden ${m[2]} değerine değişti. Güvenmeden önce aşağıdaki güncel kaynağı tekrar incele.`;
  }
  if ((m = /^Permanently delete project "(.+)" and all its layer files\? This cannot be undone\.$/.exec(en))) {
    return `"${m[1]}" projesi ve tüm katman dosyaları kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`;
  }
  if ((m = /^Next check in (\d+)s$/.exec(en))) {
    return `Sonraki kontrol ${m[1]} sn sonra`;
  }
  if ((m = /^Waiting (.+)$/.exec(en))) {
    return `Bekleniyor ${m[1]}`;
  }
  if ((m = /^~(\d+) min left for automatic checks$/.exec(en))) {
    return `Otomatik kontroller için ~${m[1]} dk kaldı`;
  }
  if ((m = /^Connected · (\d+) images and (\d+) videos in view\.$/.exec(en))) {
    return `Bağlı · görünümde ${m[1]} görsel ve ${m[2]} video var.`;
  }
  if ((m = /^Select a non-empty file up to (.+) MB\.$/.exec(en))) {
    return `${m[1]} MB boyutuna kadar boş olmayan bir dosya seç.`;
  }
  if ((m = /^Choose a non-empty MP3 or WAV up to (.+) MiB\.$/.exec(en))) {
    return `${m[1]} MiB boyutuna kadar boş olmayan bir MP3 veya WAV seç.`;
  }
  if ((m = /^Composing with (.+)$/.exec(en))) {
    return `${m[1]} ile besteleniyor`;
  }
  if ((m = /^My Flows \((\d+)\)$/.exec(en))) {
    return `Akışlarım (${m[1]})`;
  }
  if ((m = /^Workflow Plaza \((\d+)\)$/.exec(en))) {
    return `İş Akışı Plaza (${m[1]})`;
  }
  if ((m = /^This workflow contains a local script \((\d+) files?\) running with your user permissions: (<span class="mono">.+?<\/span>)<br\/>Pack SHA-256: (<span class="mono">.+?<\/span>) \(trust revokes automatically on any file change\)$/.exec(en))) {
    return `Bu iş akışı senin kullanıcı izinlerinle çalışan yerel bir betik (${m[1]} dosya) içeriyor: ${m[2]}<br/>Paket SHA-256: ${m[3]} (herhangi bir dosya değişikliğinde güven otomatik iptal edilir)`;
  }
  if ((m = /^Detected <strong>(\d+) Extract RGBA layers<\/strong> in this project — leave Image Path blank to render Naked-Eye 3D at zero API cost\.$/.exec(en))) {
    return `Bu projede <strong>${m[1]} RGBA Katmanı</strong> algılandı — sıfır API maliyetiyle Çıplak Göz 3D oluşturmak için Görsel Yolunu boş bırak.`;
  }
  if ((m = /^(.+) \(no valid local directory digest; blind overwrite refused\)$/.exec(en))) {
    return `${m[1]} (geçerli yerel klasör özeti yok; körü körüne üzerine yazma reddedildi)`;
  }
  if ((m = /^(\n?)Local digest: ([^…]+…) \(aborts automatically if local files change or vanish before confirmation\)$/.exec(en))) {
    return `${m[1]}Yerel özet: ${m[2]} (onaydan önce yerel dosyalar değişirse veya silinirse otomatik durdurulur)`;
  }
  if ((m = /^(\n?)Local digest: ([^…]+…) \(aborts automatically if local files, folder, or target ID change before confirmation\)$/.exec(en))) {
    return `${m[1]}Yerel özet: ${m[2]} (onaydan önce yerel dosyalar, klasör veya hedef kimliği değişirse otomatik durdurulur)`;
  }
  if ((m = /^([\s\S]+?)\n\nOverwriting will replace the matching folder in ~\/\.craft-flow\/workflows\/ and revoke any previous trust record\.$/.exec(en))) {
    return `${translateToTr(m[1])}\n\nÜzerine yazmak ~/.craft-flow/workflows/ içindeki eşleşen klasörü değiştirir ve önceki güven kaydını iptal eder.`;
  }
  if ((m = /^([\s\S]+?)\n\nOverwriting will replace the matching folder in ~\/\.craft-flow\/workflows\/\.$/ .exec(en))) {
    return `${translateToTr(m[1])}\n\nÜzerine yazmak ~/.craft-flow/workflows/ içindeki eşleşen klasörü değiştirir.`;
  }
  if ((m = /^Synced workflows & Plaza \((\d+) installed \/ (\d+) in Plaza\)$/.exec(en))) {
    return `İş akışları ve Plaza eşitlendi (${m[1]} kurulu / Plaza'da ${m[2]})`;
  }
  if ((m = /^Created & hot-reloaded "(.+)" in ~\/\.craft-flow\/workflows\/$/.exec(en))) {
    return `"${m[1]}" ~/.craft-flow/workflows/ içinde oluşturuldu ve anında yüklendi`;
  }
  if ((m = /^Running "(.+)"$/.exec(en))) {
    return `"${m[1]}" çalıştırılıyor`;
  }
  if ((m = /^Run (.+)$/.exec(en))) {
    return `Çalıştır: ${translateToTr(m[1])}`;
  }
  if ((m = /^(<strong[^>]*>\d+ \/ 14<\/strong>) active refs — enabled characters, products, and styles auto-inject into Extract, SVG, Stickers, Collage, Brush, and Blueprint\.$/.exec(en))) {
    return `${m[1]} etkin referans — etkinleştirilen karakterler, ürünler ve stiller Katmanlar, SVG, Çıkartma, Kolaj, Fırça ve Plan modüllerine otomatik eklenir.`;
  }
  if ((m = /^Reuses (\d+) visible Extract RGBA layers for live 60fps parallax preview and one-click headless MP4 export\.$/.exec(en))) {
    return `Canlı 60fps paralaks önizlemesi ve tek tıkla MP4 dışa aktarımı için ${m[1]} görünür RGBA katmanını yeniden kullanır.`;
  }
  if ((m = /^Sculpting "(.+)"$/.exec(en))) {
    return `"${m[1]}" şekillendiriliyor`;
  }
  if ((m = /^Material:\s*(.+)$/.exec(en))) {
    return `Malzeme: ${m[1]}`;
  }
  if ((m = /^2D Floorplan · (.+) \((\d+)\)$/.exec(en))) {
    return `2D Kat Planı · ${m[1]} (${m[2]})`;
  }
  if ((m = /^Detected (\d+) draggable furniture items$/.exec(en))) {
    return `${m[1]} sürüklenebilir mobilya öğesi algılandı`;
  }
  if ((m = /^Use active Ingredients \((\d+) \/ 6\)$/.exec(en))) {
    return `Etkin Öğeleri Kullan (${m[1]} / 6)`;
  }
  if ((m = /^Primary engine unavailable; switched to (.+?) \((.+)\)$/.exec(en))) {
    return `Birincil motor kullanılamıyor; ${m[1]} motoruna geçildi (${m[2]})`;
  }
  if ((m = /^Clip ready \((.+?)s( · audio)?\) and added to timeline$/.exec(en))) {
    return `Klip hazır (${m[1]} sn${m[2] ? " · sesli" : ""}) ve zaman çizelgesine eklendi`;
  }
  if ((m = /^Video Track \((\d+) clips? · (.+?)s crossfade\)$/.exec(en))) {
    return `Video İzleri (${m[1]} klip · ${m[2]} sn geçiş)`;
  }
  if ((m = /^Choose an in-point before (.+) s\.$/.exec(en))) {
    return `${m[1]} sn öncesinde bir başlangıç noktası seç.`;
  }
  if ((m = /^Captions burned \((\d+) cues\)!$/.exec(en))) {
    return `Altyazılar yakıldı (${m[1]} satır)!`;
  }
  if ((m = /^Transcription complete \((\d+) cues\)$/.exec(en))) {
    return `Deşifre tamamlandı (${m[1]} satır)`;
  }
  if ((m = /^\[Craft Flow Studio\] Mode: (.+?), (\d+)\/14 active refs: (.*)$/.exec(en))) {
    return `[Flow Düzenleyici Stüdyo] Mod: ${m[1]}, ${m[2]}/14 etkin referans: ${m[3]}`;
  }
  if ((m = /^- Project: (.+?) \(id: (.+?), module: (.+?)\)$/.exec(en))) {
    return `- Proje: ${m[1]} (id: ${m[2]}, modül: ${m[3]})`;
  }
  if ((m = /^- Canvas: (.+)$/.exec(en))) {
    return `- Tuval: ${m[1]}`;
  }
  if ((m = /^- Source image: (.+)$/.exec(en))) {
    return `- Kaynak görsel: ${m[1]}`;
  }
  if ((m = /^- Selected layer: (.+)$/.exec(en))) {
    return `- Seçili katman: ${m[1]}`;
  }
  if ((m = /^- Active editable SVG: (.+)$/.exec(en))) {
    return `- Etkin düzenlenebilir SVG: ${m[1]}`;
  }
  if ((m = /^ text="(.*)"$/.exec(en))) {
    return ` metin="${m[1]}"`;
  }
  if ((m = /^- Selected SVG node: (.+)$/.exec(en))) {
    return `- Seçili SVG düğümü: ${m[1]}`;
  }
  if ((m = /^- Sliced RGBA stickers: (.+)$/.exec(en))) {
    return `- Dilimlenmiş RGBA çıkartmalar: ${m[1]}`;
  }
  if ((m = /^- Form Fill typography: (.+)$/.exec(en))) {
    return `- Biçim Dolgu tipografisi: ${m[1]}`;
  }
  if ((m = /^- Image Brush render: (.+)$/.exec(en))) {
    return `- Görsel Fırça çıktısı: ${m[1]}`;
  }
  if ((m = /^- Latest 2\.5D parallax MP4: (.+)$/.exec(en))) {
    return `- Son 2.5D paralaks MP4: ${m[1]}`;
  }
  if ((m = /^- Latest video clip: (.+)$/.exec(en))) {
    return `- Son video klibi: ${m[1]}`;
  }
  if ((m = /^- Selected Flow Pack: (.+)$/.exec(en))) {
    return `- Seçili Akış Paketi: ${m[1]}`;
  }
  if ((m = /^- Latest Polish render: (.+)$/.exec(en))) {
    return `- Son Cilalama çıktısı: ${m[1]}`;
  }
  if ((m = /^- Latest export: (.+)$/.exec(en))) {
    return `- Son dışa aktarım: ${m[1]}`;
  }

  return en;
}
