/**
 * Basic automatic check of a new or edited ad. It looks at the text, price and
 * whether there is a photo; it does not look at what a photo shows.
 */
export interface AdToCheck {
  title: string;
  description: string;
  titleUr?: string | null;
  descriptionUr?: string | null;
  attributes?: string[];
  price: number;
  categorySlug: string;
  hasMedia: boolean;
}

const NO_PRICE_CATEGORIES = new Set(['jobs', 'services']);

/** Words in English, Roman Urdu and Urdu. `\p{L}` borders avoid partial hits. */
function words(...patterns: string[]): RegExp {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${patterns.join('|')})(?![\\p{L}\\p{N}])`,
    'iu',
  );
}

const BANNED: Array<[reason: string, pattern: RegExp]> = [
  [
    'Weapons',
    words(
      'pistols?',
      'revolvers?',
      'rifles?',
      'shot ?guns?',
      'machine ?guns?',
      '[ck]al[ai]?shnik?ovs?',
      'klashn?ik?ovs?',
      'ak ?-?47',
      '(?:12|30|32|222|223) ?bore',
      'ammo',
      'ammunition',
      'grenades?',
      'explosives?',
      'band[ou]+[kq]',
      'پستول',
      'بندوق',
      'کلاشنکوف',
      'رائفل',
      'اسلحہ',
    ),
  ],
  [
    'Drugs or alcohol',
    words(
      'heroin',
      'cocaine',
      'hashish',
      'charas',
      'cannabis',
      'marijuana',
      'crystal meth',
      'methamphetamine',
      'opium',
      'afeem',
      'whisk(?:e)?y',
      'vodka',
      'liquor',
      'sharab',
      'چرس',
      'ہیروئن',
      'افیون',
      'شراب',
    ),
  ],
  [
    'Adult content',
    words(
      'porn\\p{L}*',
      'xxx (?:video|movie)s?',
      'sexy',
      'sex (?:toy|video|service|chat|power)s?',
      'nudes?',
      'escort (?:service|girl)s?',
      'call girls?',
      'viagra',
      'سیکس',
    ),
  ],
  [
    'Gambling',
    words('casino', 'gambling', 'satta', 'betting', '1x ?bet', 'جوا', 'سٹہ'),
  ],
  [
    'Fake documents or stolen goods',
    words(
      '(?:fake|duplicate|jaa?li) (?:currency|notes?|cnic|id cards?|degrees?|licen[cs]es?|passports?|visas?)',
      'stolen',
      'hacked accounts?',
      'kidney (?:for sale|donors?|sellers?)',
    ),
  ],
  [
    'Possible scam',
    words(
      'double (?:your )?money',
      'money double',
      'pais[ae] double',
      'guaranteed (?:profit|income|returns?)',
    ),
  ],
  [
    'Abusive language',
    words(
      'fuck\\p{L}*',
      'bastards?',
      'mada?r ?chod',
      'beh?a?n ?chod',
      'chu+tiya',
      'gandu',
      'randi',
    ),
  ],
];

const LINK =
  /https?:\/\/|www\.|(?<![\p{L}\p{N}])(?:wa\.me|t\.me|bit\.ly)\/|[a-z0-9-]{3,}\.(?:com|net|org|pk|xyz)(?![\p{L}\p{N}])/iu;

/** The same letter five or more times, except the Urdu stretching mark. */
const REPEATED_LETTER = /(?!ـ)(\p{L})\1{4,}/iu;
const TEST_TITLE = /^(?:test(?:ing)?(?: ?ad)?|asdf\w*|qwerty\w*|abc|xyz)\W*\d*$/i;

/** 1, 111, 12345 and similar prices that sellers type instead of a real one. */
function isPlaceholderPrice(price: number): boolean {
  if (price < 10) return true;
  const digits = String(price);
  return /^(\d)\1{2,}$/.test(digits)
    ? digits[0] !== '0'
    : digits.length >= 3 && '123456789'.startsWith(digits);
}

/** Returns the reasons an admin should look at this ad; empty when it is fine. */
export function findAdProblems(ad: AdToCheck): string[] {
  const problems: string[] = [];
  const text = [
    ad.title,
    ad.description,
    ad.titleUr,
    ad.descriptionUr,
    ...(ad.attributes ?? []),
  ]
    .filter(Boolean)
    .join('\n')
    .normalize('NFKC')
    // Invisible characters can be used to split a banned word.
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, '');
  const singleSpaced = text.replace(/[ \t_*.-]+/g, ' ');

  for (const [reason, pattern] of BANNED) {
    const found = singleSpaced.match(pattern) ?? text.match(pattern);
    if (found) problems.push(`${reason}: "${found[0]}"`);
  }
  if (LINK.test(text)) problems.push('Contains a website link');

  const letters = ad.title.match(/\p{L}/gu)?.length ?? 0;
  if (
    letters < 2 ||
    TEST_TITLE.test(ad.title.trim()) ||
    REPEATED_LETTER.test(text)
  ) {
    problems.push('Title or description does not look real');
  }

  const priceOptional = NO_PRICE_CATEGORIES.has(ad.categorySlug);
  if (!priceOptional && isPlaceholderPrice(ad.price)) {
    problems.push('Price does not look real');
  }
  if (!priceOptional && !ad.hasMedia) problems.push('No photo or video');
  return problems;
}
