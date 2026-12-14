/**
 * Deterministic, 100% local (zero-AI) gibberish and meaningless-input detector.
 * Supports English, Hinglish, German, Russian (Cyrillic), and Hindi (Devanagari).
 */

export type InputValidationReason =
  | "empty"
  | "too_short"
  | "no_words"
  | "meaningless"
  | "gibberish_words";

export interface InputValidationResult {
  valid: boolean;
  reason?: InputValidationReason;
  flaggedWords: string[];
}

const SAFE_TECH_AND_DOMAIN_WORDS = new Set([
  // Common tech acronyms, stacks & file formats
  "app", "web", "ui", "ux", "api", "apis", "sdk", "cli", "cms", "crm", "erp",
  "pos", "lms", "hrms", "hrm", "saas", "mvp", "ios", "sql", "nosql", "php",
  "css", "scss", "sass", "less", "html", "jsx", "tsx", "mjs", "cjs", "xml",
  "csv", "json", "yaml", "yml", "jwt", "pdf", "png", "jpg", "jpeg", "svg",
  "gif", "webp", "webm", "avif", "heic", "ico", "mp3", "mp4", "mov", "wav",
  "docx", "xlsx", "pptx", "txt", "md", "zip", "apk", "ipa", "dmg", "exe",
  "seo", "sem", "smm", "ppc", "roi", "kpi", "kpis", "cta", "ctas", "faq",
  "faqs", "rsvp", "asap", "tbc", "tbd", "b2b", "b2c", "d2c", "p2p", "c2c",
  "upi", "gst", "pan", "kyc", "emi", "cod", "sku", "skus", "rfq", "pos",
  "inr", "usd", "eur", "gbp", "rub", "aed", "cad", "aud", "sgd", "chf", "jpy",
  "aws", "gcp", "cdn", "dns", "ssl", "tls", "vpn", "ssh", "ftp", "http",
  "https", "www", "otp", "qr", "gps", "sms", "mms", "nfc", "rfid", "iot",
  "smtp", "imap", "ldap", "saml", "oidc", "oauth", "rbac", "abac", "gdpr",
  "hipaa", "pci", "soc2", "iso", "grpc", "mqtt", "rtc", "webrtc", "graphql",
  "rest", "restful", "crud", "ssr", "ssg", "csr", "pwa", "spa", "amp", "npm",
  "npx", "pnpm", "yarn", "git", "github", "gitlab", "ci", "cd", "cicd",
  "devops", "qa", "pm", "hr", "pr", "ceo", "cto", "cfo", "smb", "sme", "ngo",
  "edu", "gov", "org", "com", "net", "io", "ai", "ml", "nlp", "llm", "rag",
  "ocr", "tts", "stt", "ar", "vr", "xr", "2d", "3d", "4k", "hd", "fps", "uxui",
  // Frameworks, tools & platforms
  "wp", "wordpress", "woocommerce", "shopify", "webflow", "wix", "squarespace",
  "figma", "sketch", "xd", "canva", "react", "reactjs", "nextjs", "next",
  "vue", "vuejs", "nuxt", "nuxtjs", "angular", "svelte", "sveltekit", "astro",
  "remix", "vite", "webpack", "node", "nodejs", "express", "nestjs", "django",
  "flask", "fastapi", "laravel", "symfony", "rails", "spring", "springboot",
  "dotnet", "aspnet", "flutter", "kotlin", "swift", "swiftui", "dart", "rust",
  "golang", "python", "java", "typescript", "javascript", "tailwind",
  "tailwindcss", "bootstrap", "mui", "chakra", "shadcn", "stripe", "razorpay",
  "paypal", "cashfree", "payu", "paytm", "phonepe", "gpay", "bhim", "zelle",
  "venmo", "firebase", "firestore", "supabase", "mongodb", "postgres",
  "postgresql", "mysql", "mariadb", "sqlite", "redis", "prisma", "drizzle",
  "docker", "kubernetes", "k8s", "terraform", "vercel", "netlify", "heroku",
  "cloudflare", "nginx", "apache", "linux", "ubuntu", "zapier", "make", "n8n",
  "notion", "airtable", "hubspot", "salesforce", "zoho", "zendesk", "intercom",
  "mailchimp", "sendgrid", "twilio", "whatsapp", "instagram", "facebook",
  "youtube", "linkedin", "tiktok", "telegram", "slack", "discord", "zoom",
  "calendly", "uber", "zomato", "swiggy", "blinkit", "zepto", "amazon",
  "flipkart", "myntra", "nykaa", "meesho", "airbnb", "ola", "rapido", "dunzo",
  "neft", "rtgs", "imps", "gym", "spa", "diy", "vip", "pro", "max", "lite",
  "mini", "hub", "lab", "labs", "sync", "async", "crypto", "rhythm", "myth",
  // Short abbreviations & units
  "rs", "k", "cr", "lac", "lakh", "lakhs", "yr", "yrs", "wk", "wks", "mo",
  "mos", "hrs", "min", "mins", "sec", "secs", "qty", "amt", "approx", "est",
  "incl", "excl", "etc", "eg", "ie", "vs", "wrt", "fyi", "eta", "eod", "wfh",
  "pls", "plz", "msg", "msgs", "info", "dev", "ops", "admin", "auth", "login",
  "signup", "checkout", "cart", "blog", "shop", "store", "site", "page",
  "pages", "screen", "screens", "logo", "brand", "copy", "text", "form",
  // Hinglish common vocabulary
  "bhai", "bro", "sir", "ji", "chahiye", "chahie", "chaiye", "banwana",
  "banana", "bana", "banao", "jaldi", "sasta", "acha", "accha", "achha",
  "mast", "badhiya", "badiya", "dukaan", "dukan", "kapde", "kapda", "kirana",
  "khana", "paise", "paisa", "kam", "zyada", "jyada", "abhi", "baad", "mein",
  "me", "ke", "ki", "ka", "ko", "se", "pe", "par", "aur", "ya", "bhi", "nahi",
  "nhi", "haan", "han", "theek", "thik", "ek", "do", "teen", "char", "paanch",
  "panch", "che", "saat", "aath", "nau", "das", "dekhenge", "kar", "karo",
  "karna", "krna", "lena", "dena", "bhejna", "milna", "hona", "wala", "wali",
  "wale", "apna", "apni", "apne", "mera", "meri", "mere", "hamara", "humara",
  "sab", "kuch", "koi", "kya", "kab", "kahan", "kaise", "kyu", "kyon", "bahut",
  "bohot", "thoda", "chota", "chhota", "bada", "naya", "nayi", "naye",
  "purana", "phir", "fir", "pehle", "phle", "aaj", "kal", "hafta", "hafte",
  "mahina", "mahine", "saal", "din", "raat", "subah", "shaam", "vyapar",
  "dhandha", "samjho", "bhej", "rakhna", "dekhna", "likhna", "kitna", "itna",
  "mujhe", "humein", "hume", "liye", "liye", "wala", "dost", "yaar", "bilkul",
  "zaroori", "zaruri", "simple", "modern", "premium", "fast", "cheap",
  // German short/common terms
  "für", "mit", "und", "oder", "auf", "aus", "bei", "bis", "von", "vor",
  "zum", "zur", "ich", "wir", "sie", "ein", "eine", "einen", "einem", "einer",
  "das", "der", "die", "den", "dem", "des", "ist", "sind", "war", "wird",
  "shop", "webseite", "website", "app", "preis", "frist", "zeit",
]);

const CLEAR_PROJECT_SINGLE_WORDS = new Set([
  "website", "webapp", "webseite", "portfolio", "ecommerce", "storefront",
  "dashboard", "marketplace", "landingpage", "redesign", "branding",
  "prototype", "wireframe", "wireframes", "mobileapp", "android", "ios",
  "shopify", "wordpress", "webflow", "automation", "chatbot", "saas",
  "сайт", "приложение", "магазин", "лендинг", "дизайн", "дашборд",
  "वेबसाइट", "ऐप", "डिज़ाइन", "डैशबोर्ड", "पोर्टफोलियो", "दुकान",
]);

const MEANINGLESS_FILLER_WORDS = new Set([
  "hello", "hi", "hey", "hii", "hiii", "heyy", "yo", "sup", "hola", "namaste",
  "hallo", "privet", "привет", "приветик", "здравствуйте", "नमस्ते", "हैलो",
  "test", "testing", "tester", "tests", "тест", "тестирование", "टेस्ट",
  "demo", "sample", "check", "checking", "abc", "abcd", "abcde", "abcdef",
  "abcdefg", "abcdefgh", "xyz", "zyxw", "zyxwv", "foo", "bar", "baz", "qux",
  "blah", "bla", "blabla", "blahblah", "lorem", "ipsum", "dolor", "sit",
  "amet", "consectetur", "adipiscing", "elit", "haha", "hahaha", "hehe",
  "hehehe", "lol", "lmao", "rofl", "xd", "ok", "okay", "okk", "kk", "k",
  "yes", "no", "nope", "yep", "yup", "nah", "hmm", "hmmm", "uh", "um", "uhh",
  "umm", "idk", "dunno", "whatever", "nothing", "none", "nil", "null",
  "undefined", "nan", "random", "gibberish", "nonsense", "junk", "spam",
  "stuff", "things", "something", "anything", "asdf", "qwerty", "qwertz",
  "zxcv", "zxcvb", "asdfg", "hjkl", "me", "you", "we", "they", "it", "this",
  "that", "here", "there", "just", "trying", "try", "pls", "plz", "please",
  "thanks", "thank", "thx", "bye", "goodbye", "good", "bad", "nice", "cool",
  "wow", "omg", "wtf", "bruh", "bro", "bhai", "sir", "madam", "world",
  "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "l", "m", "n", "o", "p",
  "q", "r", "s", "t", "u", "v", "w", "x", "y", "z",
]);

// Contiguous keyboard-mash runs that do not occur inside real English/German/Hinglish/Russian words
const KEYBOARD_MASH_SUBSTRINGS = [
  // QWERTY / QWERTZ horizontal
  "qwe", "qwer", "qwerty", "qwertz", "uio", "uiop", "asdf", "sdf", "dfg",
  "sdfg", "dfgh", "fghj", "ghj", "ghjk", "hjk", "hjkl", "jkl", "zxc", "zxcv",
  "xcv", "xcvb", "cvb", "cvbn", "vbn", "vbnm", "bnm", "yxcv",
  // Reversed QWERTY
  "poiu", "lkjh", "kjhg", "jhgf", "hgfd", "gfds", "fdsa", "mnbv", "nbvc",
  "bvcx", "vcxz",
  // Vertical column diagonals
  "qazw", "wsxe", "edcr", "rfvt", "tgby", "yhnu", "ujmi", "qazx", "zaqx",
  "1qaz", "2wsx", "3edc",
  // Russian ЙЦУКЕН keyboard rows
  "йцук", "цуке", "укен", "кенг", "енгш", "нгшщ", "гшщз", "шщзх",
  "фыва", "ывап", "вапр", "апро", "прол", "ролд", "олдж", "лджэ",
  "ячсм", "чсми", "смит", "мить", "итьб", "тьбю",
  // Hindi alphabet mash
  "कखगघ", "चछजझ", "टठडढ", "तथदध", "पफबभ", "अआइई",
];

// Universal impossible Latin bigrams (verified safe against English, German, and Hinglish)
const IMPOSSIBLE_LATIN_BIGRAMS = [
  "qx", "qz", "qj", "qk", "qv", "qw", "qb", "qc", "qd", "qf", "qg", "qh",
  "ql", "qm", "qn", "qp", "qr", "qs", "qt",
  "zx", "zq", "zj", "zv",
  "xz", "xq", "xj", "xk", "xv",
  "jq", "jx", "jz", "jk", "jv", "jw", "jf", "jg", "jb", "jc", "jd", "jp",
  "jt", "jl", "jm", "jr",
  "kq", "kx", "kz", "kj", "kv",
  "vq", "vx", "vz", "vj", "vk", "vf", "vg", "vb", "vc", "vd", "vp",
  "wq", "wx", "wz", "wj", "wv",
  "fq", "fx", "fz", "fj", "fv",
  "gq", "gx", "gz", "gj", "gv",
  "bq", "bx",
  "pq", "px", "pz", "pj",
  "dq", "dx",
  "tq", "tx",
  "cq", "cx", "cj",
  "mq", "mx",
];

const LATIN_VOWEL_RE = /[aeiouyäöüàáâãåèéêëìíîïòóôõøùúûý]/gi;
const CYRILLIC_VOWEL_RE = /[аеёиоуыэюя]/gi;
const LATIN_ONLY_RE = /^[a-zäöüßàáâãåèéêëìíîïòóôõøùúûý]+$/i;
const CYRILLIC_ONLY_RE = /^[\u0400-\u04FF]+$/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

function stripUrlOrEmailLike(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/www\.\S+/gi, " ")
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, " ");
}

function extractWordTokens(text: string): string[] {
  const cleaned = stripUrlOrEmailLike(text);
  // Match alphabetic tokens across Latin, Cyrillic, and Devanagari (preserving internal apostrophes/hyphens briefly, then split on hyphens)
  const matches = cleaned.match(/[\p{L}\u0900-\u097F]+/gu);
  return matches ?? [];
}

/**
 * Determines whether a single alphabetic word looks like gibberish or keyboard mash.
 */
export function isGibberishWord(rawToken: string): boolean {
  const token = rawToken.trim();
  if (!token) return false;
  const lower = token.toLowerCase();

  // Never flag whitelisted domain/tech/Hinglish/German terms
  if (SAFE_TECH_AND_DOMAIN_WORDS.has(lower)) return false;

  // Never flag short all-caps acronyms (2-4 letters like API, CRM, HTTP, JSON)
  if (/^[A-Z]{2,4}$/.test(token)) return false;

  // 1. Repeated same character 4+ times (e.g. "aaaa", "zzzz", "कककक")
  if (/(.)\1{3,}/u.test(lower)) return true;

  // 2. Repeated 1-3 char syllable 3+ times (e.g. "ababab", "fghfghfgh", "qweqweqwe", "lalala")
  if (lower.length >= 6 && /^(.{1,3})\1{2,}$/u.test(lower)) return true;

  // 3. Keyboard mash runs
  for (const mash of KEYBOARD_MASH_SUBSTRINGS) {
    if (lower.includes(mash)) return true;
  }

  // 4. Latin script phonetic & bigram checks
  if (LATIN_ONLY_RE.test(lower)) {
    const vowels = lower.match(LATIN_VOWEL_RE) ?? [];
    const len = lower.length;

    // 4+ letter Latin word with ZERO vowels (e.g. "bcdf", "xkcd", "dkfj", "plmk")
    if (len >= 4 && vowels.length === 0) return true;

    // 3-letter pure rare-consonant mash like "zxc", "qxz", "jkx", "xqz"
    if (len === 3 && vowels.length === 0 && /[qxzjkv]/.test(lower)) return true;

    // Impossible Latin bigrams (e.g. "kjsdhf", "xkqzpt", "zvxjq")
    if (len >= 3) {
      for (const bg of IMPOSSIBLE_LATIN_BIGRAMS) {
        if (lower.includes(bg)) return true;
      }
    }

    // Excessive consonant cluster after collapsing valid English/German/Hinglish digraphs
    const normalizedConsonants = lower
      .replace(/sch|tch|nth|rth|ght|dge|str|spr/g, "c")
      .replace(/ch|sh|th|ph|gh|wh|ck|ng|tz|pf|kh|bh|dh|jh/g, "c");
    if (/[^aeiouyäöüàáâãåèéêëìíîïòóôõøùúûý]{5,}/i.test(normalizedConsonants)) {
      return true;
    }

    // Very long word with almost no vowels (< 16% vowels on 7+ letter word, e.g. "kjsdhfka")
    if (len >= 7 && vowels.length / len < 0.16) return true;

    // 5+ letter word packed with rare letters (>= 60% from q,x,z,j,k,v)
    if (len >= 5) {
      const rareCount = (lower.match(/[qxzjkv]/g) ?? []).length;
      if (rareCount / len >= 0.6) return true;
    }

    // Alternating/random long consonant-heavy gibberish (e.g. "gibrishh" / "fjdksl" / "slkdjf")
    // 5+ consecutive vowels without being "queueing"
    if (/[aeiou]{5,}/i.test(lower) && !lower.includes("queue")) return true;

    // Alphabetical run of 5+ letters like "abcde", "fghij", "klmno", "pqrst"
    if (len >= 5 && isAlphabetRun(lower)) return true;
  }

  // 5. Cyrillic script checks (Russian)
  if (CYRILLIC_ONLY_RE.test(lower)) {
    const vowels = lower.match(CYRILLIC_VOWEL_RE) ?? [];
    if (lower.length >= 5 && vowels.length === 0) return true;
    if (/[^аеёиоуыэюяъь]{6,}/i.test(lower)) return true;
  }

  // 6. Devanagari script checks (Hindi)
  if (DEVANAGARI_RE.test(lower)) {
    // Check base consonants repeating 4+ times ignoring matras
    const baseChars = lower.replace(/[\u0900-\u0903\u093A-\u094F\u0951-\u0957]/g, "");
    if (/(.)\1{3,}/u.test(baseChars)) return true;
  }

  return false;
}

function isAlphabetRun(word: string): boolean {
  let ascRun = 1;
  let descRun = 1;
  for (let i = 1; i < word.length; i += 1) {
    const diff = word.charCodeAt(i) - word.charCodeAt(i - 1);
    if (diff === 1) {
      ascRun += 1;
      descRun = 1;
    } else if (diff === -1) {
      descRun += 1;
      ascRun = 1;
    } else {
      ascRun = 1;
      descRun = 1;
    }
    if (ascRun >= 5 || descRun >= 5) return true;
  }
  return false;
}

/**
 * Full validation for a Client Step 1 project request before starting the guided audit.
 */
export function validateProjectRequest(input: string): InputValidationResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, reason: "empty", flaggedWords: [] };
  }

  const tokens = extractWordTokens(trimmed);
  if (tokens.length === 0) {
    return { valid: false, reason: "no_words", flaggedWords: [] };
  }

  // Check for gibberish words anywhere in the message
  const flaggedSet = new Set<string>();
  for (const token of tokens) {
    if (isGibberishWord(token)) {
      flaggedSet.add(token);
    }
  }
  if (flaggedSet.size > 0) {
    return {
      valid: false,
      reason: "gibberish_words",
      flaggedWords: Array.from(flaggedSet).slice(0, 3),
    };
  }

  // Check if the entire message consists only of filler/placeholder/meaningless words
  const nonFillerTokens = tokens.filter(
    (tok) => !MEANINGLESS_FILLER_WORDS.has(tok.toLowerCase())
  );
  if (nonFillerTokens.length === 0) {
    return { valid: false, reason: "meaningless", flaggedWords: [] };
  }

  // Check for excessive identical-word spam (e.g. "app app app app" or "website website website")
  if (tokens.length >= 3) {
    const uniqueLower = new Set(tokens.map((t) => t.toLowerCase()));
    if (uniqueLower.size === 1) {
      return { valid: false, reason: "meaningless", flaggedWords: [] };
    }
  }

  // Too short check: a single word is only allowed if it's a clear project noun
  if (tokens.length === 1) {
    const onlyWord = tokens[0].toLowerCase();
    if (!CLEAR_PROJECT_SINGLE_WORDS.has(onlyWord) || onlyWord.length < 4) {
      return { valid: false, reason: "too_short", flaggedWords: [] };
    }
  }

  // Very short multi-word non-descriptive noise (e.g. "a b", "x y")
  const totalLetters = tokens.reduce((sum, tok) => sum + tok.length, 0);
  if (totalLetters < 5) {
    return { valid: false, reason: "too_short", flaggedWords: [] };
  }

  return { valid: true, flaggedWords: [] };
}

/**
 * Live (non-intrusive) gibberish detector while the user is typing.
 * Checks all completed words (followed by whitespace or punctuation), plus the trailing
 * word only if it is already >= 5 characters and unmistakably gibberish.
 */
export function detectLiveGibberishWords(input: string): string[] {
  if (!input || input.trim().length < 3) return [];
  const cleaned = stripUrlOrEmailLike(input);
  const endsWithBoundary = /[\s.,!?;:\n]$/.test(cleaned);
  const tokens = extractWordTokens(cleaned);
  if (tokens.length === 0) return [];

  const flagged: string[] = [];
  const seen = new Set<string>();

  tokens.forEach((tok, idx) => {
    const isTrailingInProgress = !endsWithBoundary && idx === tokens.length - 1;
    // Wait until a trailing word is at least 5 chars before checking mid-word
    if (isTrailingInProgress && tok.length < 5) return;
    if (isGibberishWord(tok)) {
      const key = tok.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        flagged.push(tok);
      }
    }
  });

  return flagged.slice(0, 3);
}

/**
 * Validation for Step 2 custom clarifying answers.
 * Allows concise valid answers like "₹25,000", "$2,000", "2 weeks", "5 pages", "Yes", "No",
 * while blocking keyboard mash, pure punctuation, or gibberish words.
 */
export function validateCustomAnswer(input: string): InputValidationResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, reason: "empty", flaggedWords: [] };
  }

  // Must contain at least one letter or digit (blocks "???", "!!!", "---", "...")
  if (!/[\p{L}\d]/u.test(trimmed)) {
    return { valid: false, reason: "meaningless", flaggedWords: [] };
  }

  const tokens = extractWordTokens(trimmed);
  const flaggedSet = new Set<string>();
  for (const token of tokens) {
    if (isGibberishWord(token)) {
      flaggedSet.add(token);
    }
  }
  if (flaggedSet.size > 0) {
    return {
      valid: false,
      reason: "gibberish_words",
      flaggedWords: Array.from(flaggedSet).slice(0, 3),
    };
  }

  // Block pure nonsense words like "blah blah", "asdf", "gibberish", "lorem ipsum"
  const pureNonsenseAnswers = new Set([
    "blah", "bla", "blabla", "blahblah", "asdf", "qwerty", "qwertz", "zxcv",
    "gibberish", "nonsense", "lorem", "ipsum", "haha", "hahaha", "hehe", "lol",
    "lmao", "rofl", "abc", "abcd", "xyz", "foo", "bar", "baz",
  ]);
  if (
    tokens.length > 0 &&
    !/\d/.test(trimmed) &&
    tokens.every((t) => pureNonsenseAnswers.has(t.toLowerCase()))
  ) {
    return { valid: false, reason: "meaningless", flaggedWords: [] };
  }

  return { valid: true, flaggedWords: [] };
}
