// Match whole accessible names only. The same patterns are embedded in JXA
// and used by the Windows tree adapter. A chat never accepts a user prompt.
export const controls = {
  trigger: /^(Settings trigger|Ayarlar tetikleyicisi|生成设置|生成設定|设置触发器|設定觸發器|設定觸發條件)$/i,
  start: /^(Start generation|Oluşturmaya başla|开始生成|開始生成)$/i,
  prompt: /^(What do you want to create\?|Ne oluşturmak istiyorsunuz\?|[你您](?:想|希望)(?:创作什么|創作什麼)[？?])$/i,
  agent: /^Flow (?:Agent|ajanı|智能体|智慧代理|智能體)$/i,
  one: /^[×x]\s*1$/i,
  details: /^(Account details|Hesap ayrıntıları|账号详情|帳號詳細資料|帳戶詳細資料)$/i,
  account: /^(Account settings|Hesap ayarları|账号设置|帳戶設定|帳號設定)$/i,
  close: /^(Close account panel|Hesap panelini kapat|关闭账号面板|關閉帳號面板|關閉帳戶面板|選擇帳戶面板)$/i,
  switch: /^(Switch account|Hesap değiştir|切换账号|切換帳號|切換帳戶)$/i,
  family: /^(Select model family|Model ailesi seç(?:in)?|Model ailesini seç(?:in)?|Model seç(?:in)?|选择模型系列|选择模型|選擇模型系列|選擇模型|選取模型系列)$/i,
  download: /^(Download|İndir|下载|下載)$/i,
  original: /^(?:(?:\d{3,4}p|[1248]K)\s*)?(?:Original size|Orijinal boyut|原始尺寸|原始大小|原始分辨率|原始解析度)(?:\s*[（(](?:\d{3,4}p|[1248]K)[)）])?$/i,
  newProject: /^(New project|Yeni proje|新建项目|创建项目|新项目|新建專案|建立專案|新專案)$/i,
  welcome: /^(Get started|Başlayın|Başla|开始使用|開始使用)$/i,
  queued: /^(?:Queued|In queue|Sırada|Sıraya alındı|Kuyrukta|排队中|正在排队|已排队|排隊中|正在排隊|已排隊|傳送中)$/i,
  movie: /^(Generated video|Oluşturulan video|生成的视频|生成的影片|產生的影片)$/,
  videoTile: /^(Generated video thumbnail|Oluşturulan video küçük resmi|生成的视频缩略图|生成的影片縮圖|產生的影片縮圖)$/,
  imageTile: /^(Tile displaying a user's image|Kullanıcının resmini gösteren kutu(?:cuk)?|Kullanıcının görselini gösteren kutu(?:cuk)?|显示用户图片的图块|顯示使用者圖片的圖塊)$/,
  aspect: /^(Aspect ratio|En[- ]boy oranı|宽高比|画幅|長寬比|寬高比|畫幅|顯示比例)[：:]/i,
  modes: /^(Image|Video|Resim|Resimler|Görsel|Görseller|Videolar|图片|图像|视频|圖片|圖像|影片)$/i,
  videoName: /(?:video|视频|影片)$/,
  balance: /^(\d{1,3}(?:[.,]\d{3})+|\d+)\s*(?:[个個點]\s*)?Google Flow\s*(?:credits?|kredi(?:si)?|点数|點數|积分|積分|點)$/i,
  imageMode: /^(Image|Resim|Resimler|Görsel|Görseller|图片|图像|圖片|圖像)$/i,
  videoMode: /^(Video|Videolar|视频|影片)$/i,

  siteError: /^(?:Something went wrong\. Please try again\.|Bir sorun oluştu\. Lütfen tekrar deneyin\.|出了点问题，请重试。|出错了，请重试。|发生错误，请重试。|發生錯誤，請再試一次。)$/i,
  retry: /^(?:Try again|Tekrar dene|重试|重試|再试一次|再試一次)$/i,
  chat: /^(?:Describe your goal, @ to add media, \/ for direct prompting|請說明目標[，,]\s*輸入\s*@\s*可新增媒體[，,]\s*輸入\s*\/\s*可直接輸入提示詞|描述(?:你|您)?的?目标[，,]\s*(?:输入|使用)?\s*@\s*添加(?:媒体|素材)[，,]\s*(?:输入|使用)?\s*\/\s*(?:以)?直接(?:输入提示词|提示|生成|输入提示))$/,
  chatSettings: /^(?:Agent settings, (?:Standard|Deep thinking)|(?:智慧代理設定|智能體設定)(?:[，,：:]\s*(?:標準|深入思考|深度思考|深度思維))?|(?:智能体|Agent|代理)设置[，,：:]\s*(?:标准|標準|深入思考|深度思考|深度思维|深度思維))$/,
  direct: /^(?:Describe the (image|video)|(?:描述|請說明)(?:你|您)?(?:想要生成的|想生成的|要生成的)?(图片|图像|视频|圖片|圖像|影片))$/,
  remove: /^(?:Remove command|Komutu kaldır|移除命令|移除指令|删除命令|删除指令|刪除命令|刪除指令)$/,
  clear: /^(?:Clear prompt|İstemi temizle|清空提示词|清除提示词|清除提示|清空提示詞|清除提示詞)$/,
  chats: /^(?:Chats|Sohbetler|聊天|对话|對話)$/,
  media: /^(?:All media|Tüm medya|所有媒体|全部媒体|所有媒體|全部媒體|所有素材|全部素材)$/,
  commands: /^(?:Commands|Komutlar|命令|指令)$/,
  image: /^\/image (?:Generate an image directly|直接生成图片|直接生成图像|直接生成一张图片|直接生成一张图像|直接生成圖片|直接生成圖像|直接生成一張圖片|直接生成一張圖像)$/,
  video: /^\/video (?:Generate a video directly|直接生成视频|直接生成一段视频|直接生成影片|直接生成一段影片)$/,
};

// Names are selectable only if the exact enabled option occurs once in the
// current mode's family menu. These are never passed to the API provider.
export const flowModels = {
  image:["Nano Banana 3","Nano Banana 2","Nano Banana Pro","Nano Banana","Imagen 4"],
  video:["Omni 1.2 Flash","Omni 1.2","Veo 3.1","Veo 3.1 Fast","Veo 3.1 Quality","Veo 3.1 - Fast","Veo 3.1 - Quality","Veo 3.1 Lite"],
};
