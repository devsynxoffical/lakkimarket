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
    ['5 marla plot', 'Rs.1000000 per marla.Near main road', 5000000, 'property-for-sale'],
  ] as const) {
    assert.deepEqual(
      findAdProblems({ ...good, title, description, price, categorySlug }),
      [],
      title,
    );
  }
  assert.deepEqual(
    findAdProblems({ ...good, title: 'Driver required', price: 0, categorySlug: 'jobs', hasMedia: false }),
    [],
  );
});

test('ads with a problem are held with a reason', () => {
  const held = (change: Partial<typeof good>, reason: RegExp) =>
    assert.match(findAdProblems({ ...good, ...change }).join('; '), reason);
  held({ title: '30 bore pistol' }, /Weapons/);
  held({ title: 'Kalashnikov for sale' }, /Weapons/);
  held({ title: 'AK-47' }, /Weapons/);
  held({ description: 'p\u200Bistol available' }, /Weapons/);
  held({ description: 'اچھی پستول برائے فروخت' }, /Weapons/);
  held({ description: 'Pure charas available' }, /Drugs/);
  held({ description: 'escort service in city' }, /Adult/);
  held({ title: 'Online casino account' }, /Gambling/);
  held({ description: 'Fake CNIC bana kar dete hain' }, /Fake/);
  held({ description: 'Paisa double scheme' }, /scam/);
  held({ description: 'Visit www.example.com for more' }, /link/);
  held({ description: 'order at cheapshop.pk now' }, /link/);
  held({ title: 'aaaaaaa' }, /does not look real/);
  held({ title: 'test' }, /does not look real/);
  held({ title: '12345' }, /does not look real/);
  for (const price of [0, 1, 111, 123, 12345]) held({ price }, /Price/);
  held({ hasMedia: false }, /No photo/);
});
