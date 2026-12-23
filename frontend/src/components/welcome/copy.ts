import { useLang } from "../../i18n";

/** Text of the introduction page. It stays out of the main dictionary so the app does not carry it. */
const ar = {
  title: "السهرة تبدأ برسالة",
  intro: "سمر تطبيق محادثة خاص بك وبأصدقائك، بالعربية والإنجليزية. اكتب في إحدى الشاشتين وراقب الأخرى.",
  tryIt: "جرّبه الآن بلا تسجيل",
  tryNote: "نسخة خاصة بك، تُمحى بعد 24 ساعة.",
  waking: "الخادم يستيقظ، لحظات…",
  signUp: "أنشئ حساباً",
  signIn: "تسجيل الدخول",
  screenOf: "شاشة {name}",

  consentTitle: "لا أحد يراسلك قبل أن تقبله",
  consentBody: "يجدك صديقك باسم المستخدم أو برقم من ستة أرقام، فيصلك طلبه ويبقى القرار لك. وإن انتشر الرقم أكثر مما تحب، غيّره ويتوقف القديم.",
  consentAsk: "سامي عادل يريد إضافتك",
  consentYes: "قبلت الطلب. فُتحت المحادثة بينكما.",
  consentNo: "اختفى الطلب، ولا يستطيع سامي أن يراسلك. إن تكررت طلباته يمكنك حظره.",
  samiSays: "شكراً للقبول! أنا على الباب",
  again: "أعد المشهد",

  groupTitle: "سهرة كاملة في مجموعة",
  groupBody: "هذه واجهة التطبيق نفسها. اضغط على أي رسالة بزر الفأرة الأيمن، أو مطوّلاً على الهاتف، لترد أو تتفاعل أو تثبّت.",
  groupVoice: "وفي الرسالة الصوتية عزف عود قصير، شغّله.",

  regretTitle: "قلت ما لم تقصده؟",
  regretBody: "عدّل الرسالة أو احذفها عند الجميع، ويتغير ما يراه الطرف الآخر معك.",
  yourScreen: "شاشتك",
  doEdit: "صحّح الموعد",
  doDeleteAll: "احذفها عند الجميع",
  doDeleteMe: "احذفها عندي فقط",
  doReset: "أعدها كما كانت",

  privacyTitle: "ما تخفيه عن غيرك يختفي عنك",
  bothOnline: "مايا ترى أنك متصل، وأنت ترى أنها متصلة.",
  noneOnline: "مايا لا ترى ظهورك، وأنت لا ترى ظهورها.",
  bothRead: "ويعرف كل منكما متى قرئت رسالته.",
  noneRead: "ولا يعرف أي منكما متى قرئت رسالته.",

  mixedTitle: "لغتان في سطر واحد",
  mixedBody: "اسم لاتيني أو وقت أو رقم داخل جملة عربية قد يقلب ترتيبها. يعزل سمر اتجاه كل جزء، ويبدأ كل رسالة من جهة اللغة الغالبة فيها.",
  mixedOn: "كما يعرضها سمر",
  mixedOff: "بلا عزل الاتجاه",
  mixedLabel: "طريقة العرض",

  pathTitle: "مسار رسالة واحدة",
  pathBody: "لكل محطة ملف واحد مسؤول عنها. أرسل رسالة واتبع الضوء.",
  pathSend: "أرسل رسالة",
  path: [
    ["المتصفح", "تظهر فوراً ومعها رقم يخصها، فلا تتكرر لو أُعيد إرسالها."],
    ["الفحص", "تُفحص البيانات، ويُحدّ عدد الطلبات في الدقيقة."],
    ["العضوية", "هل أنت في المحادثة؟ وهل ما زلتما صديقين؟"],
    ["الحفظ", "تُحفظ مرة واحدة في MongoDB."],
    ["التوصيل", "يرسلها Socket.IO إلى كل عضو حيثما كان متصلاً."],
    ["القراءة", "تعود علامة القراءة إن سمح بها الطرفان."],
  ],

  abuseTitle: "ماذا لو حاول أحدهم؟",
  abuseBody: "هذه ردود الخادم كما هي. ولكل محاولة اختبار في المشروع يعيدها مع كل تعديل.",
  abuse: [
    ["يفتح محادثة ليست له", "الجواب واحد سواء وُجدت المحادثة أم لا، فلا يفيد التخمين."],
    ["يرسل صفحة ويب باسم holiday.png", "يُعرف نوع الملف من محتواه. ما ليس صورة حقاً يُنزَّل ولا يُعرض."],
    ["يخمّن كلمة المرور", "عشر محاولات، ثم يتوقف القبول مؤقتاً."],
    ["يضع استعلاماً مكان رقم التواصل", "كل مدخل يُفحص قبل أن يصل إلى قاعدة البيانات."],
    ["يستغل جلستك من موقع آخر", "الطلبات واتصالات WebSocket من خارج عنوان الموقع مرفوضة."],
  ],
  testedIn: "الاختبار",

  closeTitle: "أدركنا الصباح ولم ينته الكلام",
  closeBody: "افتح محادثة تجريبية فيها أصدقاء يردّون عليك، أو ابدأ بحسابك.",
  source: "الشيفرة على GitHub",
  author: "الخادم من عمل",
};

export type Copy = typeof ar;

const en: Copy = {
  title: "Stay up and talk",
  intro: "Samar is private chat for you and your friends, in Arabic and English. Write on either screen and watch the other.",
  tryIt: "Try it now, no sign-up",
  tryNote: "Your own copy, erased after 24 hours.",
  waking: "Waking the server, one moment…",
  signUp: "Create an account",
  signIn: "Sign in",
  screenOf: "{name}’s screen",

  consentTitle: "Nobody writes to you until you say yes",
  consentBody: "Friends find you by your username or a six-digit Connect ID. Their request reaches you, and the decision is yours. If the number travels too far, change it and the old one stops working.",
  consentAsk: "Sami Adel wants to add you",
  consentYes: "You accepted. The chat between you is open.",
  consentNo: "The request is gone and Sami cannot write to you. If the requests keep coming, you can block them.",
  samiSays: "Thanks for accepting! I’m at the door",
  again: "Play it again",

  groupTitle: "A whole evening in one group",
  groupBody: "This is the app’s own interface. Right-click any message, or press and hold on a phone, to reply, react or pin.",
  groupVoice: "The voice message is a few seconds of oud. Play it.",

  regretTitle: "Said it wrong?",
  regretBody: "Edit the message or delete it for everyone, and what the other person sees changes with you.",
  yourScreen: "Your screen",
  doEdit: "Correct the time",
  doDeleteAll: "Delete for everyone",
  doDeleteMe: "Delete for me only",
  doReset: "Put it back",

  privacyTitle: "What you hide from others is hidden from you",
  bothOnline: "Maya sees that you are online, and you see that she is.",
  noneOnline: "Maya cannot see when you are online, and you cannot see when she is.",
  bothRead: "Each of you knows when a message was read.",
  noneRead: "Neither of you knows when a message was read.",

  mixedTitle: "Two languages in one line",
  mixedBody: "A Latin name, a time or a number inside an Arabic sentence can scramble its order. Samar isolates the direction of each part and starts every message from the side of the language most of it is in.",
  mixedOn: "As Samar shows it",
  mixedOff: "Without isolation",
  mixedLabel: "Rendering",

  pathTitle: "The path of one message",
  pathBody: "One file is responsible for each stop. Send a message and follow the light.",
  pathSend: "Send a message",
  path: [
    ["Browser", "It appears at once with its own id, so sending again never doubles it."],
    ["Checks", "The data is validated and requests per minute are limited."],
    ["Membership", "Are you in this conversation? Are you two still friends?"],
    ["Storage", "It is saved once in MongoDB."],
    ["Delivery", "Socket.IO sends it to every member, wherever they are connected."],
    ["Read", "The read mark comes back if both people allow it."],
  ],

  abuseTitle: "What if someone tries?",
  abuseBody: "These are the server’s real answers. A test in the project repeats each attempt on every change.",
  abuse: [
    ["Opens a conversation they are not in", "The answer is the same whether it exists or not, so guessing tells them nothing."],
    ["Sends a web page named holiday.png", "The type is read from the content. Anything that is not really a picture downloads and never opens."],
    ["Guesses a password", "Ten attempts, then no more for a while."],
    ["Puts a query where the Connect ID goes", "Every input is checked before it reaches the database."],
    ["Uses your session from another site", "Requests and WebSocket connections from outside the site’s own address are refused."],
  ],
  testedIn: "Test",

  closeTitle: "Morning came and we’re still talking",
  closeBody: "Open a trial chat with friends who answer, or start with your own account.",
  source: "Source on GitHub",
  author: "Backend by",
};

const texts = { ar, en };
export const useCopy = (): Copy => texts[useLang()];
