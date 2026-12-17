import { normalizeVi } from "./vector";
import type { ChatTurn } from "./gemini";

export interface NeedsAnalysis {
  allergies: string[]; // nguyÃªn liá»‡u khÃ¡ch Dá»Š á»¨NG (nghiÃªm trá»ng)
  dislikes: string[]; // nguyÃªn liá»‡u khÃ¡ch KHÃ”NG THÃCH (sá»Ÿ thÃ­ch)
  flags: string[]; // cÃ¡c tÃ¬nh huá»‘ng Ä‘áº·c biá»‡t phÃ¡t hiá»‡n Ä‘Æ°á»£c
  /** Dá»‹ á»©ng: khÃ´ng hiá»ƒn thá»‹ tháº» mÃ³n "gá»£i Ã½ nhanh" Ä‘á»ƒ trÃ¡nh ngáº§m kháº³ng Ä‘á»‹nh an toÃ n. */
  suppressCards: boolean;
  notes: string[]; // chá»‰ dáº«n xá»­ lÃ½ bá»• sung Ä‘Æ°a vÃ o prompt
}

const STOP = /\b(va|nhung|va|vi|nen|nha|nhe|ha|a|ah|thi|ma|voi|cho|toi|minh|em|anh|chi|vao|uong|mon|do)\b/;

function grabTerms(n: string, trigger: RegExp): string[] {
  const out: string[] = [];
  const re = new RegExp(`(?:${trigger.source})\\s+([a-z0-9 ]{2,40}?)(?=[,.;!?]|\\b(?:nhung|va|vi|nen|thi|ma)\\b|$)`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(n))) {
    const term = m[1]
      .split(STOP)[0]
      .replace(/^(an|uong|dung|nhung|cac|loai|mon|co|chua)\s+/g, "")
      .trim();
    if (term.length >= 2) out.push(term);
  }
  return out;
}

function analyzeOne(message: string): NeedsAnalysis {
  const n = normalizeVi(message);
  const a: NeedsAnalysis = { allergies: [], dislikes: [], flags: [], suppressCards: false, notes: [] };

  // --- Dá»‹ á»©ng (khÃ¡c vá»›i "khÃ´ng thÃ­ch")
  if (/\b(di ung|bi di ung|nhay cam voi|so bi (phat ban|noi me day))\b/.test(n)) {
    a.allergies.push(...grabTerms(n, /(?:di ung|nhay cam voi)/));
    a.flags.push("DI_UNG");
    a.suppressCards = true;
    a.notes.push(
      "KHÃCH NÃ“I Bá»Š Dá»Š á»¨NG: coi Ä‘Ã¢y lÃ  váº¥n Ä‘á» an toÃ n, KHÃ”NG pháº£i sá»Ÿ thÃ­ch. Chá»‰ dá»±a vÃ o nguyÃªn liá»‡u/cÃ´ng thá»©c/topping cÃ³ trong dá»¯ liá»‡u; liá»‡t kÃª thÃ nh pháº§n liÃªn quan. Náº¿u má»™t mÃ³n khÃ´ng cÃ³ dÃ²ng 'ThÃ´ng tin dá»‹ á»©ng Ä‘Ã£ xÃ¡c minh' hoáº·c thiáº¿u dá»¯ liá»‡u cÃ´ng thá»©c, nÃ³i rÃµ chÆ°a xÃ¡c minh Ä‘Æ°á»£c vÃ  KHÃ”NG kháº³ng Ä‘á»‹nh an toÃ n. Nháº¯c nguy cÆ¡ nhiá»…m chÃ©o (dá»¥ng cá»¥/mÃ¡y xay/topping dÃ¹ng chung) vÃ  khuyÃªn khÃ¡ch bÃ¡o trá»±c tiáº¿p vá»›i nhÃ¢n viÃªn cá»­a hÃ ng trÆ°á»›c khi Ä‘áº·t. KhÃ´ng gá»£i Ã½ mÃ³n chá»©a hoáº·c cÃ³ thá»ƒ chá»©a cháº¥t gÃ¢y dá»‹ á»©ng khÃ¡ch nÃªu."
    );
  }

  // --- KhÃ´ng thÃ­ch / kiÃªng nguyÃªn liá»‡u (sá»Ÿ thÃ­ch, má»©c Ä‘á»™ nháº¹ hÆ¡n dá»‹ á»©ng)
  if (/\b(khong thich|ghet|khong an duoc|khong uong duoc|tranh|bo|khong lay|khong muon)\b/.test(n)) {
    const terms = grabTerms(n, /(?:khong thich|ghet|khong an duoc|khong uong duoc|tranh|khong lay|khong muon(?: co)?)/).filter(
      (t) => !/^(da|duong|ngot|cay)$/.test(t)
    );
    if (terms.length) {
      a.dislikes.push(...terms);
      a.flags.push("KHONG_THICH");
      a.notes.push(
        "KhÃ¡ch KHÃ”NG THÃCH má»™t sá»‘ nguyÃªn liá»‡u (sá»Ÿ thÃ­ch, khÃ´ng pháº£i dá»‹ á»©ng): loáº¡i cÃ¡c mÃ³n cÃ³ nguyÃªn liá»‡u Ä‘Ã³ khá»i Ä‘á» xuáº¥t vÃ  ghi nhá»› cho cÃ¡c lÆ°á»£t sau."
      );
    }
  }

  // --- Cáº£m / ho / Ä‘au há»ng
  if (/\b(bi cam|cam cum|cam lanh|\bho\b|dau hong|viem hong|so mui|khan tieng|sot)\b/.test(n)) {
    a.flags.push("SUC_KHOE_NHE");
    a.notes.push(
      "KHÃCH ÄANG KHÃ“ CHá»ŠU (cáº£m/ho/Ä‘au há»ng): tráº£ lá»i tháº­n trá»ng, Ä‘á»“ng cáº£m. TUYá»†T Äá»I khÃ´ng nÃ³i Ä‘á»“ uá»‘ng chá»¯a/giáº£m/trá»‹ bá»‡nh hay cÃ³ tÃ¡c dá»¥ng Ä‘iá»u trá»‹. Chá»‰ nÃªu thÃ nh pháº§n vÃ  Ä‘áº·c Ä‘iá»ƒm tháº­t cá»§a mÃ³n (áº¥m hay láº¡nh náº¿u cÃ³ dá»¯ liá»‡u, Ä‘á»™ ngá»t, cÃ³ caffeine hay khÃ´ng náº¿u dá»¯ liá»‡u xÃ¡c nháº­n), gá»£i Ã½ theo nhu cáº§u khÃ¡ch nÃªu (vÃ­ dá»¥ Æ°u tiÃªn Ã­t Ä‘Ã¡ hoáº·c khÃ´ng Ä‘Ã¡ náº¿u khÃ¡ch muá»‘n). Náº¿u triá»‡u chá»©ng kÃ©o dÃ i hoáº·c náº·ng, khuyÃªn Ä‘i khÃ¡m/há»i Ã½ kiáº¿n cÆ¡ sá»Ÿ y táº¿."
    );
  }

  // --- TÃ¢m tráº¡ng
  if (/\b(met moi|buon|stress|cang thang|chan|can nang luong|thu gian|giai khat|oi buc|nong)\b/.test(n)) {
    a.flags.push("TAM_TRANG");
    a.notes.push(
      "KHÃCH NÃŠU TÃ‚M TRáº NG/NHU Cáº¦U: gá»£i Ã½ mÃ³n theo Ä‘áº·c Ä‘iá»ƒm tháº­t (vá»‹, Ä‘á»™ ngá»t, Ä‘á»™ bÃ©o, mÃ¡t/áº¥m, caffeine náº¿u cÃ³ dá»¯ liá»‡u) vÃ  giáº£i thÃ­ch lÃ½ do. KhÃ´ng cam káº¿t Ä‘á»“ uá»‘ng cáº£i thiá»‡n tÃ¢m lÃ½/sá»©c khoáº» hay 'tiáº¿p thÃªm nÄƒng lÆ°á»£ng' nhÆ° má»™t tÃ¡c dá»¥ng cháº¯c cháº¯n."
    );
  }

  // --- KiÃªng Ä‘Æ°á»ng / caffeine / Äƒn chay
  if (/\b(kieng duong|it duong|khong duong|an kieng|tieu duong|low sugar|giam can|it calo)\b/.test(n)) {
    a.flags.push("KIENG_DUONG");
    a.notes.push(
      "KHÃCH KIÃŠNG ÄÆ¯á»œNG: kiá»ƒm tra má»©c Ä‘Æ°á»ng tuá»³ chá»‰nh vÃ  topping (trÃ¢n chÃ¢u, siro, kem...) trong dá»¯ liá»‡u. KhÃ´ng kháº³ng Ä‘á»‹nh 'khÃ´ng chá»©a Ä‘Æ°á»ng' náº¿u chÆ°a cÃ³ thÃ´ng tin xÃ¡c nháº­n (nguyÃªn liá»‡u nhÆ° sá»¯a Ä‘áº·c, siro, topping váº«n cÃ³ thá»ƒ chá»©a Ä‘Æ°á»ng). Vá»›i ngÆ°á»i bá»‡nh (tiá»ƒu Ä‘Æ°á»ng...) khuyÃªn há»i Ã½ kiáº¿n bÃ¡c sÄ©."
    );
  }
  if (/\b(khong caffeine|khong cafein|ko caffeine|bo caffeine|decaf|mat ngu|uong toi|ngu khong duoc|co thai|mang thai)\b/.test(n)) {
    a.flags.push("CAFFEINE");
    a.notes.push(
      "KHÃCH TRÃNH CAFFEINE: trÃ  (Ã´ long, Ä‘en, xanh), matcha, cÃ  phÃª, ca cao thÆ°á»ng chá»©a caffeine. Chá»‰ kháº³ng Ä‘á»‹nh mÃ³n 'khÃ´ng caffeine' khi dá»¯ liá»‡u thÃ nh pháº§n xÃ¡c nháº­n; náº¿u khÃ´ng, nÃ³i rÃµ chÆ°a xÃ¡c nháº­n Ä‘Æ°á»£c. Vá»›i phá»¥ ná»¯ mang thai/bá»‡nh lÃ½ khuyÃªn há»i Ã½ kiáº¿n bÃ¡c sÄ©."
    );
  }
  if (/\b(an chay|do chay|thuan chay|vegan|chay truong|khong (an )?(thit|dong vat))\b/.test(n)) {
    a.flags.push("AN_CHAY");
    a.notes.push(
      "KHÃCH Ä‚N CHAY: kiá»ƒm tra má»i thÃ nh pháº§n cÃ³ thá»ƒ tá»« Ä‘á»™ng váº­t (sá»¯a, kem, kem cheese, trá»©ng/pudding, gelatin/tháº¡ch, máº­t ong) trong cÃ´ng thá»©c vÃ  topping. PhÃ¢n biá»‡t chay cÃ³ sá»¯a (lacto) vÃ  thuáº§n chay (vegan) â€“ há»i láº¡i khÃ¡ch thuá»™c loáº¡i nÃ o náº¿u chÆ°a rÃµ. Chá»‰ kháº³ng Ä‘á»‹nh 'chay' khi dá»¯ liá»‡u xÃ¡c nháº­n; náº¿u khÃ´ng, nÃ³i rÃµ chÆ°a xÃ¡c minh."
    );
  }

  // --- NgÃ¢n sÃ¡ch / khuyáº¿n mÃ£i (Ä‘Ã£ xá»­ lÃ½ á»Ÿ nÆ¡i khÃ¡c) â€“ chá»‰ gáº¯n cá»
  if (/\b(khuyen mai|giam gia|ma giam|voucher|coupon|uu dai)\b/.test(n)) a.flags.push("KHUYEN_MAI");

  // --- YÃªu cáº§u mÃ¢u thuáº«n
  const contradictions: string[] = [];
  if (/\b(khong|ko|bo)\s?(co\s)?sua\b/.test(n) && /\b(tra sua|co sua|them sua|nhieu sua|kem sua|beo sua|latte)\b/.test(n.replace(/\b(khong|ko|bo)\s?(co\s)?sua\b/g, "")))
    contradictions.push("khÃ´ng sá»¯a nhÆ°ng láº¡i muá»‘n mÃ³n cÃ³ sá»¯a/trÃ  sá»¯a");
  if (/\b(khong|ko)\s?(duong|ngot)\b/.test(n) && /\b(nhieu duong|rat ngot|ngot dam|100\s?%\s?duong)\b/.test(n))
    contradictions.push("khÃ´ng Ä‘Æ°á»ng nhÆ°ng láº¡i muá»‘n ráº¥t ngá»t");
  if (/\b(khong|ko)\s?da\b/.test(n) && /\b(nhieu da|da xay|da bao)\b/.test(n))
    contradictions.push("khÃ´ng Ä‘Ã¡ nhÆ°ng láº¡i muá»‘n nhiá»u Ä‘Ã¡");
  if (/\b(khong|ko)\s?caffeine\b/.test(n) && /\b(ca phe|matcha|tra den|tra dac)\b/.test(n))
    contradictions.push("khÃ´ng caffeine nhÆ°ng láº¡i muá»‘n mÃ³n thÆ°á»ng chá»©a caffeine");
  if (contradictions.length) {
    a.flags.push("MAU_THUAN");
    a.suppressCards = true;
    a.notes.push(
      `PHÃT HIá»†N YÃŠU Cáº¦U MÃ‚U THUáºªN (${contradictions.join("; ")}): KHÃ”NG Ä‘á» xuáº¥t mÃ³n ngay. NÃªu nháº¹ nhÃ ng Ä‘iá»ƒm mÃ¢u thuáº«n vÃ  há»i khÃ¡ch xÃ¡c nháº­n muá»‘n Æ°u tiÃªn yÃªu cáº§u nÃ o trÆ°á»›c khi tÆ° váº¥n hoáº·c thá»±c hiá»‡n thao tÃ¡c tiáº¿p theo.`
    );
  }

  // --- ChÆ°a biáº¿t chá»n gÃ¬
  if (/\b(khong biet (uong|chon)|uong gi|chon gi|goi y|tu van|gi cung duoc|tuy ban)\b/.test(n) && n.length < 60) {
    a.flags.push("CHUA_RO_NHU_CAU");
    a.notes.push(
      "KHÃCH CHÆ¯A RÃ• NHU Cáº¦U: Ä‘á»«ng liá»‡t kÃª dÃ i. Há»i NGáº®N Gá»ŒN, láº§n lÆ°á»£t 1â€“2 cÃ¢u (kháº©u vá»‹: ngá»t/Ã­t ngá»t, bÃ©o hay thanh mÃ¡t; ngÃ¢n sÃ¡ch; cÃ³ dá»‹ á»©ng/kiÃªng gÃ¬ khÃ´ng), kÃ¨m tá»‘i Ä‘a 2â€“3 gá»£i Ã½ tiÃªu biá»ƒu náº¿u Ä‘Ã£ cÃ³ dá»¯ liá»‡u."
    );
  }

  return a;
}

/** Gá»™p phÃ¢n tÃ­ch tá»« lá»‹ch sá»­ user + tin hiá»‡n táº¡i: dá»‹ á»©ng/khÃ´ng thÃ­ch Ä‘Ã£ nÃªu trÆ°á»›c Ä‘Ã³ váº«n Ä‘Æ°á»£c ghi nhá»›. */
export function analyzeNeeds(history: ChatTurn[], message: string): NeedsAnalysis {
  const merged: NeedsAnalysis = { allergies: [], dislikes: [], flags: [], suppressCards: false, notes: [] };
  const turns = [...history.filter((h) => h.role === "user").map((h) => h.content), message];
  turns.forEach((text, idx) => {
    const a = analyzeOne(text);
    merged.allergies.push(...a.allergies);
    merged.dislikes.push(...a.dislikes);
    if (a.allergies.length || a.flags.includes("DI_UNG")) merged.suppressCards = true;
    const isCurrent = idx === turns.length - 1;
    // RÃ ng buá»™c an toÃ n (dá»‹ á»©ng) giá»¯ cho cáº£ há»™i thoáº¡i; cÃ¡c ghi chÃº khÃ¡c chá»‰ Ã¡p dá»¥ng cho tin hiá»‡n táº¡i.
    if (isCurrent) {
      merged.flags.push(...a.flags);
      merged.notes.push(...a.notes);
      if (a.flags.includes("MAU_THUAN")) merged.suppressCards = true;
    } else if (a.flags.includes("DI_UNG")) {
      if (!merged.flags.includes("DI_UNG")) merged.flags.push("DI_UNG");
      merged.notes.push(a.notes[0]);
    }
  });
  merged.allergies = [...new Set(merged.allergies)];
  merged.dislikes = [...new Set(merged.dislikes)];
  merged.flags = [...new Set(merged.flags)];
  merged.notes = [...new Set(merged.notes)];
  return merged;
}

/** MÃ³n cÃ³ chá»©a nguyÃªn liá»‡u bá»‹ loáº¡i (dá»‹ á»©ng/khÃ´ng thÃ­ch) theo dá»¯ liá»‡u cÃ´ng thá»©c hay khÃ´ng. */
export function containsExcluded(ingredients: string[], name: string, terms: string[]): boolean {
  if (terms.length === 0) return false;
  const hay = normalizeVi([...ingredients, name].join(" | "));
  return terms.some((t) => t.length >= 2 && hay.includes(normalizeVi(t)));
}

