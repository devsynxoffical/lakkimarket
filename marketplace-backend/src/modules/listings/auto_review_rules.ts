/**
 * Basic automatic check of the text and price of a new or edited ad. What the
 * photos show is checked in `picture_check.ts`.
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

export interface AdFindings {
  /** Against the community guidelines: weapons, abuse, fakes and so on. */
  banned: string[];
  /** Wrong but fixable, such as a missing photo or a made-up price. */
  mistakes: string[];
  /** Could be fine; an admin should decide. */
  unsure: string[];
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
      'ganja',
      'tramadol',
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
      'sex (?:toy|video|service|chat|power)s?',
      'nudes?',
      'escort (?:service|girl)s?',
      'call girls?',
      'viagra',
      'xnxx',
      'nangi',
      'سیکس',
    ),
  ],
  [
    'Gambling',
    words('casino', 'gambling', 'satta', '1x ?bet', 'جوا', 'سٹہ'),
  ],
  [
    'Fake documents or goods',
    words(
      '(?:fake|jaa?li) (?:currency|notes?|cnic|id cards?|degrees?|licen[cs]es?|passports?|visas?)',
      'hacked accounts?',
      'counterfeit',
      '(?:first|1st|master) copy',
      'replica (?:watch(?:es)?|shoes?|bags?|sneakers?|mobiles?|phones?)',
      'kidney (?:for sale|donors?|sellers?)',
    ),
  ],
  [
    'Possible scam',
    words(
      'double (?:your )?money',
      'money double',
      'pais[ae] double',
    ),
  ],
  [
    'Abusive language',
    words(
      'fuck\\p{L}*',
      'mother ?f\\p{L}*ker\\p{L}*',
      'ass ?holes?',
      'bastards?',
      'haramzad\\p{L}*',
      'bhosd\\p{L}*',
      'gashti',
      'mada?r ?chod',
      'beh?a?n ?chod',
      'chu+tiya',
      'gandu',
      'randi',
      'مادر ?چود',
      'بہن ?چود',
      'چوتیا',
      'گانڈو',
      'رنڈی',
      'حرامی',
      'حرامزاد\\p{L}*',
    ),
  ],
];

/** Words that are often innocent. */
const UNSURE: Array<[reason: string, pattern: RegExp]> = [
  ['Possible weapon', words('guns?', '(?:12|30|32|222|223) ?bore')],
  ['Possible alcohol', words('beers?')],
  ['Possible adult content', words('sexy')],
  ['Possible gambling', words('betting')],
  ['Possible stolen or fake item', words('stolen', 'duplicate (?:cnic|id cards?|degrees?|licen[cs]es?|passports?)')],
  ['Possible scam', words('guaranteed (?:profit|income|returns?)')],
];

/** Everyday items whose names contain a banned word. */
const HARMLESS = new RegExp(
  words(
    '(?:glue|spray|massage|heat|hot air|grease|water|toys?|nerf|bubble|plastic|paint|nail|fogging|temperature|infrared|price|label|tag(?:ging)?|solder(?:ing)?|car wash|pressure|wash(?:ing)?|foam|cleaning|air blow|blow|silicone?|staple|barcode|rivet|rice|kids) (?:pistols?|guns?|rifles?)',
    '(?:pistols?|guns?) (?:toys?|metal|gr[ea]y)',
    'gunmetal',
    'shotgun mic(?:rophone)?s?',
    'black opium',
  ).source,
  'giu',
);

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
    ? !'09'.includes(digits[0])
    : digits.length >= 3 && '123456789'.startsWith(digits);
}

/** "p i s t o l" becomes "pistol". */
function joinSpacedLetters(text: string): string {
  return text.replace(/(?<!\p{L})(?:\p{L} ){3,}\p{L}(?!\p{L})/gu, (letters) =>
    letters.replace(/ /g, ''),
  );
}

export function findAdProblems(ad: AdToCheck): AdFindings {
  const found: AdFindings = { banned: [], mistakes: [], unsure: [] };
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
  const versions = [singleSpaced, text, joinSpacedLetters(singleSpaced)].map(
    (version) => version.replace(HARMLESS, ' '),
  );

  for (const [list, patterns] of [
    [found.banned, BANNED],
    [found.unsure, UNSURE],
  ] as const) {
    for (const [reason, pattern] of patterns) {
      const hit = versions.map((v) => v.match(pattern)).find(Boolean);
      if (hit) list.push(`${reason}: "${hit[0]}"`);
    }
  }
  if (LINK.test(text)) found.unsure.push('Contains a website link');

  const letters = ad.title.match(/\p{L}/gu)?.length ?? 0;
  if (
    letters < 2 ||
    TEST_TITLE.test(ad.title.trim()) ||
    REPEATED_LETTER.test(text)
  ) {
    found.mistakes.push('Title or description does not look real');
  }

  const priceOptional = NO_PRICE_CATEGORIES.has(ad.categorySlug);
  if (!priceOptional && isPlaceholderPrice(ad.price)) {
    found.mistakes.push('Price does not look real');
  }
  if (!priceOptional && !ad.hasMedia) found.mistakes.push('No photo or video');
  return found;
}
