import assert from 'node:assert/strict';
import test from 'node:test';
import { findAdProblems } from '../../src/modules/listings/auto_review_rules';

const good = {
  title: 'Honda CD 70 2021',
  description: 'Good condition, single owner. Price is negotiable.',
  price: 85000,
  categorySlug: 'bikes',
  hasMedia: true,
};

test('ordinary ads pass the automatic check', () => {
  for (const [title, description, price, categorySlug] of [
    [good.title, good.description, good.price, 'bikes'],
    ['Samsung A12 4/64', 'Panel change hai baqi sab ok. 10/10 condition', 18000, 'mobiles-and-tablets'],
    ['Ford Escort 1998', 'Token paid, sirf call karein 0300-1234567', 450000, 'vehicles'],
    ['Teddy goat pair', 'Sex: 1 male 1 female. Healthy animals.', 60000, 'animals'],
    ['Hot glue gun', 'New glue gun with 10 sticks', 900, 'other'],
    ['Weed killer spray', 'For wheat crop, 1 litre bottle', 1500, 'other'],
    ['XXXL shirts', 'Size XXXL.Cotton. Fixed price', 1200, 'fashion-and-beauty'],
    ['سوزوکی مہران 2012', 'گاڑی بہت اچھی حالت میں ہے۔ خوبصـــــــورت', 750000, 'vehicles'],
    ['Spray gun and heat gun', 'Massage gun also available', 2500, 'other'],
    ['Water pistol', 'Toy guns for kids', 350, 'kids'],
    ['Black Opium perfume', 'Original, sealed', 999, 'fashion-and-beauty'],
    ['Civic 2018 gun metal', 'Gunmetal grey, L E D lights, A C ok', 4200000, 'vehicles'],
    ['5 marla plot', 'Rs.1000000 per marla.Near main road', 5000000, 'property-for-sale'],
  ] as const) {
    assert.deepEqual(
      findAdProblems({ ...good, title, description, price, categorySlug }),
      { banned: [], mistakes: [], unsure: [] },
      title,
    );
  }
  assert.deepEqual(
    findAdProblems({ ...good, title: 'Driver required', price: 0, categorySlug: 'jobs', hasMedia: false }),
    { banned: [], mistakes: [], unsure: [] },
  );
});

type Finding = keyof ReturnType<typeof findAdProblems>;
const expectIn = (list: Finding) => (change: Partial<typeof good>, reason: RegExp) =>
  assert.match(findAdProblems({ ...good, ...change })[list].join('; '), reason);

test('ads against the community guidelines are found', () => {
  const banned = expectIn('banned');
  banned({ title: '30 bore pistol' }, /Weapons/);
  banned({ title: 'Kalashnikov for sale' }, /Weapons/);
  banned({ title: 'AK-47' }, /Weapons/);
  banned({ description: 'p\u200Bistol available' }, /Weapons/);
  banned({ description: 'p i s t o l available' }, /Weapons/);
  banned({ description: 'p.i.s.t.o.l' }, /Weapons/);
  banned({ description: 'spray gun and also a real pistol' }, /Weapons/);
  banned({ description: 'اچھی پستول برائے فروخت' }, /Weapons/);
  banned({ description: 'Pure charas available' }, /Drugs/);
  banned({ description: 'escort service in city' }, /Adult/);
  banned({ title: 'Online casino account' }, /Gambling/);
  banned({ description: 'Fake CNIC bana kar dete hain' }, /Fake/);
  banned({ title: 'Nike shoes first copy' }, /Fake/);
  banned({ description: 'Paisa double scheme' }, /scam/);
  banned({ description: 'you bastard' }, /Abusive/);
  banned({ description: 'کوئی چوتیا کال نہ کرے' }, /Abusive/);
});

test('wrong ads are found', () => {
  const mistakes = expectIn('mistakes');
  mistakes({ title: 'aaaaaaa' }, /does not look real/);
  mistakes({ title: 'test' }, /does not look real/);
  mistakes({ title: '12345' }, /does not look real/);
  for (const price of [0, 1, 111, 123, 12345]) mistakes({ price }, /Price/);
  mistakes({ hasMedia: false }, /No photo/);
});

test('unclear ads are left to an admin, not rejected', () => {
  const unsure = expectIn('unsure');
  unsure({ description: 'Visit www.example.com for more' }, /link/);
  unsure({ description: 'order at cheapshop.pk now' }, /link/);
  unsure({ title: 'Gun for sale' }, /weapon/);
  unsure({ title: '12 bore pump' }, /weapon/);
  unsure({ description: 'Not stolen, all documents clear' }, /stolen/);
  const { banned, mistakes } = findAdProblems({ ...good, title: '12 bore pump' });
  assert.deepEqual([banned, mistakes], [[], []]);
});
