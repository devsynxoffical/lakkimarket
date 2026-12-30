import { Prisma, PrismaClient, RoleName } from '@prisma/client';
import dotenv from 'dotenv';
import { DEFAULT_BANNERS } from './default_banners';

dotenv.config();

const prisma = new PrismaClient();

interface SeedCategory {
  name: string;
  slug: string;
  iconName: string;
  subcategories: { name: string; slug: string; iconName: string }[];
}

// Subcategory names must match MarketplaceCategories.subcategoriesByCategory in
// the app, which finds them by name. Existing slugs must not change.
const CATEGORIES: SeedCategory[] = [
  {
    name: 'Mobiles and Tablets',
    slug: 'mobiles-and-tablets',
    iconName: 'smartphone',
    subcategories: [
      { name: 'Mobile Phones', slug: 'mobile-phones', iconName: 'smartphone' },
      { name: 'Tablets', slug: 'tablets', iconName: 'tablet' },
      { name: 'Smart Watches', slug: 'smart-watches', iconName: 'smartphone' },
      { name: 'Accessories', slug: 'mobile-accessories', iconName: 'headphones' },
      { name: 'Smartphones', slug: 'smartphones', iconName: 'smartphone' },
      { name: 'Feature Phones', slug: 'feature-phones', iconName: 'smartphone' },
      { name: 'Mobile Accessories', slug: 'mobile-accessories-mobiles-and-tablets', iconName: 'smartphone' },
    ],
  },
  {
    name: 'Electronics and Home Appliances',
    slug: 'electronics-and-home-appliances',
    iconName: 'devices',
    subcategories: [
      { name: 'Laptops & Computers', slug: 'computers-and-laptops', iconName: 'laptop' },
      { name: 'TV, Video & Audio', slug: 'tvs-and-audio', iconName: 'tv' },
      { name: 'AC & Coolers', slug: 'ac-and-coolers', iconName: 'devices' },
      { name: 'Fridges & Freezers', slug: 'fridges-and-freezers', iconName: 'devices' },
      { name: 'Kitchen Appliances', slug: 'kitchen-appliances', iconName: 'devices' },
      { name: 'Solar & Inverters', slug: 'solar-and-inverters', iconName: 'devices' },
      { name: 'Laptops', slug: 'laptops', iconName: 'devices' },
      { name: 'Desktop PCs', slug: 'desktop-pcs', iconName: 'devices' },
      { name: 'Monitors & Printers', slug: 'monitors-and-printers', iconName: 'devices' },
      { name: 'Computer Accessories', slug: 'computer-accessories', iconName: 'devices' },
      { name: 'Washing Machines', slug: 'washing-machines', iconName: 'devices' },
      { name: 'Solar Panels', slug: 'solar-panels', iconName: 'devices' },
      { name: 'Solar Inverters', slug: 'solar-inverters', iconName: 'devices' },
      { name: 'Batteries & UPS', slug: 'batteries-and-ups', iconName: 'devices' },
      { name: 'Solar Lights & Fans', slug: 'solar-lights-and-fans', iconName: 'devices' },
      { name: 'Home Appliances', slug: 'home-appliances', iconName: 'kitchen' },
    ],
  },
  {
    name: 'Vehicles',
    slug: 'vehicles',
    iconName: 'directions_car',
    subcategories: [
      { name: 'Cars', slug: 'cars', iconName: 'directions_car' },
      { name: 'Tractors & Trailers', slug: 'tractors-and-trailers', iconName: 'agriculture' },
      { name: 'Rickshaws & Chingchi', slug: 'rickshaws-and-chingchi', iconName: 'directions_car' },
      { name: 'Buses & Vans', slug: 'buses-and-vans', iconName: 'directions_car' },
      { name: 'Spare Parts', slug: 'spare-parts', iconName: 'build' },
      { name: 'Car Parts & Tyres', slug: 'car-parts-and-tyres', iconName: 'directions_car' },
      { name: 'Bike Parts', slug: 'bike-parts-vehicles', iconName: 'directions_car' },
      { name: 'Engine Oils & Batteries', slug: 'engine-oils-and-batteries', iconName: 'directions_car' },
      { name: 'Car Accessories', slug: 'car-accessories', iconName: 'directions_car' },
      { name: 'Motorcycles', slug: 'motorcycles', iconName: 'two_wheeler' },
    ],
  },
  {
    name: 'Property for Sale',
    slug: 'property-for-sale',
    iconName: 'home_work',
    subcategories: [
      { name: 'Houses', slug: 'houses-for-sale', iconName: 'home' },
      { name: 'Plots & Land', slug: 'plots-and-land', iconName: 'landscape' },
      { name: 'Apartments & Flats', slug: 'apartments-and-flats', iconName: 'home_work' },
      { name: 'Shops & Offices', slug: 'commercial-for-sale', iconName: 'store' },
      { name: 'Portions & Rooms', slug: 'portions-and-rooms-property-for-sale', iconName: 'home_work' },
    ],
  },
  {
    name: 'Property for Rent',
    slug: 'property-for-rent',
    iconName: 'apartment',
    subcategories: [
      { name: 'Houses for Rent', slug: 'houses-for-rent', iconName: 'home' },
      { name: 'Portions & Rooms', slug: 'portions-and-rooms', iconName: 'meeting_room' },
      { name: 'Apartments & Flats', slug: 'apartments-and-flats-property-for-rent', iconName: 'apartment' },
      { name: 'Shops & Offices', slug: 'shops-and-offices', iconName: 'business' },
      { name: 'Hostels & PG', slug: 'hostels-and-pg', iconName: 'apartment' },
    ],
  },
  {
    name: 'Furniture and Home Decor',
    slug: 'furniture-and-home-decor',
    iconName: 'chair',
    subcategories: [
      { name: 'Sofa & Chairs', slug: 'sofa-and-chairs', iconName: 'chair' },
      { name: 'Beds & Wardrobes', slug: 'beds-and-wardrobes', iconName: 'bed' },
      { name: 'Tables & Dining', slug: 'tables-and-dining', iconName: 'chair' },
      { name: 'Home Decor', slug: 'home-decor', iconName: 'light' },
    ],
  },
  {
    name: 'Fashion and Beauty',
    slug: 'fashion-and-beauty',
    iconName: 'checkroom',
    subcategories: [
      { name: 'Men Clothing', slug: 'men-clothing', iconName: 'checkroom' },
      { name: 'Women Clothing', slug: 'women-clothing', iconName: 'checkroom' },
      { name: 'Shoes & Sneakers', slug: 'footwear-and-shoes', iconName: 'hiking' },
      { name: 'Watches & Jewelry', slug: 'watches-and-jewelry', iconName: 'watch' },
      { name: 'Makeup & Skincare', slug: 'makeup-and-skincare', iconName: 'checkroom' },
      { name: 'Kids Clothing', slug: 'kids-clothing-fashion-and-beauty', iconName: 'checkroom' },
      { name: 'Shalwar Kameez & Traditional', slug: 'shalwar-kameez-and-traditional', iconName: 'checkroom' },
      { name: 'Winter Wear', slug: 'winter-wear', iconName: 'checkroom' },
      { name: 'Men Shoes', slug: 'men-shoes', iconName: 'checkroom' },
      { name: 'Women Shoes', slug: 'women-shoes', iconName: 'checkroom' },
      { name: 'Sports & Sneakers', slug: 'sports-and-sneakers', iconName: 'checkroom' },
      { name: 'Sandals & Chappal', slug: 'sandals-and-chappal', iconName: 'checkroom' },
      { name: 'Kids Shoes', slug: 'kids-shoes', iconName: 'checkroom' },
      { name: 'Makeup', slug: 'makeup', iconName: 'checkroom' },
      { name: 'Skincare', slug: 'skincare', iconName: 'checkroom' },
      { name: 'Perfumes & Fragrances', slug: 'perfumes-and-fragrances', iconName: 'checkroom' },
      { name: 'Hair Care', slug: 'hair-care', iconName: 'checkroom' },
      { name: 'Watches', slug: 'watches', iconName: 'checkroom' },
      { name: 'Gold & Silver Jewellery', slug: 'gold-and-silver-jewellery', iconName: 'checkroom' },
      { name: 'Artificial Jewellery', slug: 'artificial-jewellery', iconName: 'checkroom' },
      { name: 'Rings & Bracelets', slug: 'rings-and-bracelets', iconName: 'checkroom' },
      { name: 'Clothing', slug: 'clothing', iconName: 'checkroom' },
    ],
  },
  {
    name: 'Sports and Hobbies',
    slug: 'sports-and-hobbies',
    iconName: 'sports_cricket',
    subcategories: [
      { name: 'Gym & Fitness', slug: 'gym-and-fitness', iconName: 'fitness_center' },
      { name: 'Cricket & Sports Gear', slug: 'sports-equipment', iconName: 'sports_cricket' },
      { name: 'Musical Instruments', slug: 'musical-instruments', iconName: 'sports_cricket' },
      { name: 'Cricket & Football Gear', slug: 'cricket-and-football-gear', iconName: 'sports_cricket' },
      { name: 'Gym & Dumbbells', slug: 'gym-and-dumbbells', iconName: 'sports_cricket' },
      { name: 'Sportswear', slug: 'sportswear', iconName: 'sports_cricket' },
      { name: 'Cycles & Outdoor', slug: 'cycles-and-outdoor', iconName: 'sports_cricket' },
    ],
  },
  {
    name: 'Books and Education',
    slug: 'books-and-education',
    iconName: 'menu_book',
    subcategories: [
      { name: 'Books & Magazines', slug: 'books-and-magazines', iconName: 'menu_book' },
      { name: 'School & College Books', slug: 'school-and-college-books', iconName: 'menu_book' },
      { name: 'Notebooks & Registers', slug: 'notebooks-and-registers', iconName: 'menu_book' },
      { name: 'Pens & Office Supplies', slug: 'pens-and-office-supplies', iconName: 'menu_book' },
      { name: 'Islamic & Literature Books', slug: 'islamic-and-literature-books', iconName: 'menu_book' },
      { name: 'Tuition & Courses', slug: 'tuition-and-courses', iconName: 'school' },
    ],
  },
  {
    name: 'Jobs',
    slug: 'jobs',
    iconName: 'work',
    subcategories: [
      { name: 'Security Guard', slug: 'security-guard', iconName: 'work' },
      { name: 'Waiter', slug: 'waiter', iconName: 'work' },
      { name: 'Cook / Chef', slug: 'cook-chef', iconName: 'work' },
      { name: 'Helper', slug: 'helper', iconName: 'work' },
      { name: 'Driver', slug: 'driver', iconName: 'work' },
      { name: 'Delivery Rider', slug: 'delivery-rider', iconName: 'work' },
      { name: 'Office Boy', slug: 'office-boy', iconName: 'work' },
      { name: 'Cleaner', slug: 'cleaner', iconName: 'work' },
      { name: 'Sales & Marketing', slug: 'sales-and-marketing', iconName: 'work' },
      { name: 'IT & Software', slug: 'it-and-software', iconName: 'work' },
      { name: 'Teaching & Education', slug: 'teaching-and-education', iconName: 'work' },
      { name: 'Other Jobs', slug: 'other-jobs', iconName: 'work' },
      { name: 'Full Time', slug: 'full-time-jobs', iconName: 'work' },
      { name: 'Part Time & Freelance', slug: 'part-time-jobs', iconName: 'schedule' },
    ],
  },
  {
    name: 'Services',
    slug: 'services',
    iconName: 'handyman',
    subcategories: [
      { name: 'Home Repair & Plumbing', slug: 'home-repair', iconName: 'handyman' },
      { name: 'Electrician & AC', slug: 'electrician-and-ac', iconName: 'handyman' },
      { name: 'Transport & Shifting', slug: 'drivers-and-delivery', iconName: 'local_shipping' },
      { name: 'Tuition & Training', slug: 'tuition-and-training', iconName: 'handyman' },
      { name: 'Other Services', slug: 'other-services', iconName: 'handyman' },
    ],
  },
  {
    name: 'Animals',
    slug: 'animals',
    iconName: 'pets',
    subcategories: [
      { name: 'Livestock (Cattle & Goats)', slug: 'livestock-and-cattle', iconName: 'pets' },
      { name: 'Poultry & Birds', slug: 'birds-and-pets', iconName: 'cruelty_free' },
      { name: 'Pets & Cats/Dogs', slug: 'pets-and-cats-dogs', iconName: 'pets' },
      { name: 'Animal Feed & Accessories', slug: 'animal-feed-and-accessories', iconName: 'pets' },
      { name: 'Cattle & Buffaloes', slug: 'cattle-and-buffaloes', iconName: 'pets' },
      { name: 'Goats & Sheep', slug: 'goats-and-sheep', iconName: 'pets' },
    ],
  },
  {
    name: 'Business and Industrial Equipment',
    slug: 'business-and-industrial-equipment',
    iconName: 'factory',
    subcategories: [
      { name: 'Business for Sale', slug: 'business-for-sale', iconName: 'factory' },
      { name: 'Industrial Machinery', slug: 'machinery-and-tools', iconName: 'precision_manufacturing' },
      { name: 'Farm Machinery', slug: 'farm-machinery', iconName: 'factory' },
      { name: 'Seeds & Fertilizers', slug: 'seeds-and-fertilizers', iconName: 'factory' },
      { name: 'Food & Grocery', slug: 'grocery-and-wholesale', iconName: 'local_grocery_store' },
      { name: 'Grains & Rice', slug: 'grains-and-rice', iconName: 'factory' },
      { name: 'Cooking Oil & Ghee', slug: 'cooking-oil-and-ghee', iconName: 'factory' },
      { name: 'Spices & Masala', slug: 'spices-and-masala', iconName: 'factory' },
      { name: 'Dry Fruits', slug: 'dry-fruits', iconName: 'factory' },
      { name: 'Beverages & Snacks', slug: 'beverages-and-snacks', iconName: 'factory' },
      { name: 'Power Tools', slug: 'power-tools', iconName: 'factory' },
      { name: 'Hand Tools', slug: 'hand-tools', iconName: 'factory' },
      { name: 'Locks & Hinges', slug: 'locks-and-hinges', iconName: 'factory' },
      { name: 'Electrical Hardware', slug: 'electrical-hardware', iconName: 'factory' },
      { name: 'Irrigation & Tools', slug: 'irrigation-and-tools', iconName: 'factory' },
      { name: 'Crops & Produce', slug: 'crops-and-produce', iconName: 'factory' },
      { name: 'Tiles & Marble', slug: 'tiles-and-marble', iconName: 'factory' },
      { name: 'Sanitary & Faucets', slug: 'sanitary-and-faucets', iconName: 'factory' },
      { name: 'Paint & Cement', slug: 'paint-and-cement', iconName: 'factory' },
      { name: 'Pipes & Fittings', slug: 'pipes-and-fittings', iconName: 'factory' },
    ],
  },
  {
    name: 'Bikes',
    slug: 'bikes',
    iconName: 'two_wheeler',
    subcategories: [
      { name: 'Standard Bikes', slug: 'standard-bikes', iconName: 'two_wheeler' },
      { name: 'Heavy Bikes', slug: 'heavy-bikes', iconName: 'two_wheeler' },
      { name: 'Electric Bikes', slug: 'electric-bikes', iconName: 'electric_bike' },
      { name: 'Scooters', slug: 'scooters', iconName: 'electric_scooter' },
      { name: 'Bike Parts', slug: 'bike-parts', iconName: 'build' },
    ],
  },
  {
    name: 'Kids',
    slug: 'kids',
    iconName: 'child_care',
    subcategories: [
      { name: 'Toys & Games', slug: 'toys-and-games', iconName: 'toys' },
      { name: 'Prams & Walkers', slug: 'prams-and-walkers', iconName: 'child_friendly' },
      { name: 'Kids Furniture', slug: 'kids-furniture', iconName: 'crib' },
      { name: 'Kids Clothing', slug: 'kids-clothing', iconName: 'checkroom' },
      { name: 'Kids Bikes & Cycles', slug: 'kids-bikes-and-cycles', iconName: 'pedal_bike' },
    ],
  },
  {
    name: 'Other',
    slug: 'other',
    iconName: 'category',
    subcategories: [
      { name: 'General Items', slug: 'general-items', iconName: 'category' },
      { name: 'Collectibles', slug: 'collectibles', iconName: 'diamond' },
      { name: 'Miscellaneous', slug: 'miscellaneous', iconName: 'more_horiz' },
      { name: 'Medicines', slug: 'medicines', iconName: 'category' },
      { name: 'Medical Devices', slug: 'medical-devices', iconName: 'category' },
      { name: 'First Aid & Surgical', slug: 'first-aid-and-surgical', iconName: 'category' },
      { name: 'Vitamins & Supplements', slug: 'vitamins-and-supplements', iconName: 'category' },
      { name: 'Cakes & Pastries', slug: 'cakes-and-pastries', iconName: 'category' },
      { name: 'Traditional Sweets', slug: 'traditional-sweets', iconName: 'category' },
      { name: 'Bread & Biscuits', slug: 'bread-and-biscuits', iconName: 'category' },
      { name: 'Snacks & Namkeen', slug: 'snacks-and-namkeen', iconName: 'category' },
    ],
  },
];

const LOCATIONS = [
  { province: 'KPK', district: 'Lakki Marwat', city: 'Lakki Marwat', area: 'Lakki City', latitude: 32.6079, longitude: 70.9114 },
  { province: 'KPK', district: 'Lakki Marwat', city: 'Lakki Marwat', area: 'Serai Naurang', latitude: 32.8256, longitude: 70.7819 },
  { province: 'KPK', district: 'Lakki Marwat', city: 'Lakki Marwat', area: 'Tajazai', latitude: 32.6584, longitude: 70.8712 },
  { province: 'KPK', district: 'Peshawar', city: 'Peshawar', area: 'Hayatabad', latitude: 33.9985, longitude: 71.4488 },
  { province: 'KPK', district: 'Peshawar', city: 'Peshawar', area: 'University Road', latitude: 34.008, longitude: 71.5785 },
  { province: 'KPK', district: 'Bannu', city: 'Bannu', area: 'Bannu City', latitude: 32.9889, longitude: 70.6056 },
  { province: 'KPK', district: 'Mardan', city: 'Mardan', area: 'Mardan City', latitude: 34.1986, longitude: 72.0404 },
  { province: 'Punjab', district: 'Lahore', city: 'Lahore', area: 'Gulberg III', latitude: 31.5204, longitude: 74.3587 },
  { province: 'Punjab', district: 'Lahore', city: 'Lahore', area: 'DHA Defence', latitude: 31.4715, longitude: 74.4088 },
  { province: 'Punjab', district: 'Rawalpindi', city: 'Rawalpindi', area: 'Saddar', latitude: 33.5973, longitude: 73.0479 },
  { province: 'Punjab', district: 'Faisalabad', city: 'Faisalabad', area: 'D Ground', latitude: 31.418, longitude: 73.0791 },
  { province: 'Punjab', district: 'Multan', city: 'Multan', area: 'Cantt', latitude: 30.1978, longitude: 71.4494 },
  { province: 'Sindh', district: 'Karachi', city: 'Karachi', area: 'Gulshan-e-Iqbal', latitude: 24.9204, longitude: 67.0822 },
  { province: 'Sindh', district: 'Karachi', city: 'Karachi', area: 'DHA Defence', latitude: 24.8047, longitude: 67.0644 },
  { province: 'Sindh', district: 'Hyderabad', city: 'Hyderabad', area: 'Latifabad', latitude: 25.3712, longitude: 68.3524 },
  { province: 'Balochistan', district: 'Quetta', city: 'Quetta', area: 'Jinnah Town', latitude: 30.1798, longitude: 66.975 },
  { province: 'Islamabad', district: 'Islamabad', city: 'Islamabad', area: 'F-7', latitude: 33.7215, longitude: 73.0561 },
  { province: 'Gilgit-Baltistan', district: 'Gilgit', city: 'Gilgit', area: 'Jutial', latitude: 35.9208, longitude: 74.308 },
  { province: 'AJK', district: 'Muzaffarabad', city: 'Muzaffarabad', area: 'Chattar', latitude: 34.37, longitude: 73.4711 },
];

async function main() {
  // 1. Roles
  const roleNames: RoleName[] = [
    RoleName.USER,
    RoleName.MODERATOR,
    RoleName.ADMIN,
    RoleName.SUPER_ADMIN,
  ];
  for (const name of roleNames) {
    await prisma.role.upsert({
      where: { name },
      update: {},
      create: { name, description: `${name} role` },
    });
  }

  // 2. Categories & Subcategories
  // Existing ones stay as the admin set them up.
  for (let i = 0; i < CATEGORIES.length; i++) {
    const cat = CATEGORIES[i];
    const parent = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: {
        name: cat.name,
        slug: cat.slug,
        iconName: cat.iconName,
        sortOrder: i,
        isActive: true,
      },
    });
    for (let j = 0; j < cat.subcategories.length; j++) {
      const sub = cat.subcategories[j];
      await prisma.category.upsert({
        where: { slug: sub.slug },
        update: {},
        create: {
          name: sub.name,
          slug: sub.slug,
          iconName: sub.iconName,
          parentId: parent.id,
          sortOrder: j,
          isActive: true,
        },
      });
    }
  }

  // 3. Locations
  for (const loc of LOCATIONS) {
    await prisma.location.upsert({
      where: {
        province_district_area: {
          province: loc.province,
          district: loc.district,
          area: loc.area,
        },
      },
      update: {
        city: loc.city,
        latitude: loc.latitude,
        longitude: loc.longitude,
      },
      create: loc,
    });
  }

  // 4. Packages & Default App Settings
  // This runs on every start, so it must not undo what an admin changed.
  if ((await prisma.package.count()) === 0) {
    await prisma.package.createMany({
      data: [
        {
          name: 'Standard Listing',
          description: 'Single listing for 30 days',
          price: '50.00',
          durationDays: 30,
          maxListings: 1,
          isFeatured: false,
        },
        ...[
          { days: 7, price: '70.00' },
          { days: 15, price: '150.00' },
          { days: 30, price: '300.00' },
        ].map(({ days, price }) => ({
          name: `${days} Days Featured`,
          description: `Featured listing badge for ${days} days`,
          price,
          durationDays: days,
          maxListings: 1,
          isFeatured: true,
        })),
      ],
    });
  }

  await prisma.appSetting.upsert({
    where: { key: 'listing_moderation' },
    update: {},
    create: {
      key: 'listing_moderation',
      value: { autoApprove: false, autoReview: true, autoReviewDelayMinutes: 5, freePostLimit: 5, postFeePkr: 50 },
      description: 'Controls listing approval mode and posting limits',
    },
  });

  await prisma.appSetting.upsert({
    where: { key: 'owner_support' },
    update: {},
    create: {
      key: 'owner_support',
      value: {
        whatsappNumber: '+92 345 2652908',
        callNumber: '+92 345 2652908',
        supportEmail: 'support@lakkimarket.pk',
        shareBaseUrl: 'https://lakkimarket.pk',
        facebookUrl: 'https://www.facebook.com/share/1Gce5XorGq/',
        whatsappChannelUrl: 'https://whatsapp.com/channel/0029VbDnz4k8vd1VWu5CCU0R',
        youtubeUrl: 'https://youtube.com/@lakkimarket?si=Xwnsn5otNVBjmU7H',
        tiktokUrl: 'https://www.tiktok.com/@lakkimarket?_r=1&_t=ZS-93Fn0eTCaQ',
      },
      description: 'Official owner support and social links',
    },
  });

  await prisma.appSetting.upsert({
    where: { key: 'payment_config' },
    update: {},
    create: {
      key: 'payment_config',
      value: {
        adminWhatsapp: '+92 345 2652908',
        easyPaisaNumber: '03452652908',
        raastId: '03452652908',
        accountHolderName: 'Guldar Shah',
        instructionsEn: 'Transfer the fee via EasyPaisa/Raast and upload your Transaction ID or screenshot.',
        instructionsUr: 'ایزی پیسہ یا راست کے ذریعے فیس منتقل کریں اور ٹرانزیکشن آئی ڈی یا اسکرین شاٹ اپ لوڈ کریں۔',
      },
      description: 'Manual payment accounts and instructions shown in app',
    },
  });

  await prisma.appSetting.upsert({
    where: { key: 'monetization_config' },
    update: {},
    create: {
      key: 'monetization_config',
      value: {
        freeAdsQuota: 5,
        paidAdFeePkr: 50,
        shopSubscriptionFeePkr: 300,
        shopSubscriptionDurationDays: 30,
        freeShopProductsLimit: 5,
        shopDailyPostLimit: 10,
        referralBonusAds: 1,
        referralEnabled: true,
        requireShopPaymentOnApply: false,
      },
      description: 'Dynamic pricing, quotas, shop limits, and referral rewards',
    },
  });

  await prisma.appSetting.upsert({
    where: { key: 'media_config' },
    update: {},
    create: {
      key: 'media_config',
      value: {
        maxImagesPerPost: 15,
        maxVideoDurationSeconds: 300,
        maxImageSizeMb: 5,
        maxVideoSizeMb: 50,
        watermarkEnabled: true,
        watermarkOpacity: 0.1,
      },
      description: 'Media upload limits and watermark configuration',
    },
  });

  await prisma.appSetting.upsert({
    where: { key: 'app_control' },
    update: {},
    create: {
      key: 'app_control',
      value: {
        maintenanceMode: false,
        maintenanceMessage: 'Lakki Market is undergoing scheduled maintenance. Please check back shortly.',
        minAppVersion: '1.0.0',
        guestBrowsingEnabled: true,
        videoUploadsEnabled: true,
        announcementsEnabled: true,
        translationEnabled: true,
      },
      description: 'App-wide maintenance mode, force update, and feature flags',
    },
  });

  // 5. Controlled SUPER_ADMIN bootstrap (supports single or comma-separated UID/email pairs)
  const rawUids = (process.env.SEED_SUPER_ADMIN_UID ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const rawEmails = (process.env.SEED_SUPER_ADMIN_EMAIL ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawUids.length > 0 && rawUids.length === rawEmails.length) {
    const superRole = await prisma.role.findUnique({
      where: { name: RoleName.SUPER_ADMIN },
    });

    for (let i = 0; i < rawUids.length; i += 1) {
      const uid = rawUids[i];
      const email = rawEmails[i];

      const existingByUid = await prisma.user.findUnique({
        where: { firebaseUid: uid },
      });
      const existingByEmail = await prisma.user.findUnique({
        where: { email },
      });

      let adminUser;
      if (existingByUid) {
        adminUser = await prisma.user.update({
          where: { id: existingByUid.id },
          data: { email, isVerified: true },
        });
      } else if (existingByEmail) {
        adminUser = await prisma.user.update({
          where: { id: existingByEmail.id },
          data: { firebaseUid: uid, isVerified: true },
        });
      } else {
        adminUser = await prisma.user.create({
          data: {
            firebaseUid: uid,
            name: 'Lakki Market Super Admin',
            email,
            isVerified: true,
          },
        });
      }

      if (superRole) {
        await prisma.userRole.upsert({
          where: {
            userId_roleId: { userId: adminUser.id, roleId: superRole.id },
          },
          update: {},
          create: { userId: adminUser.id, roleId: superRole.id },
        });
      }
    }
  }

  await releaseIdRequestsWithoutPhotos();
  await removeSamplePhones();
  await turnOnAutoReviewOnce();
  await addDefaultBannersOnce();

  console.log('Seed completed successfully.');
}

/**
 * Older app versions sent only the location of the ID photos on the phone, so
 * nobody can review those requests. Lets the people send their photos again.
 */
async function releaseIdRequestsWithoutPhotos() {
  const reason =
    'Your photos did not reach us. Please update the app and send them again.';
  const where = {
    status: 'PENDING',
    cnicFrontKey: { startsWith: 'private/' },
  } as const;
  const rejected = {
    verificationStatus: 'REJECTED',
    verificationRejectionReason: reason,
  } as const;
  const closed = { status: 'REJECTED', rejectionReason: reason } as const;
  const notice = (userId: string) => ({
    data: {
      userId,
      type: 'ACCOUNT' as const,
      title: 'Please Send Your ID Photos Again',
      body: reason,
    },
  });

  for (const r of await prisma.userVerification.findMany({ where })) {
    await prisma.$transaction([
      prisma.userVerification.update({ where: { id: r.id }, data: closed }),
      prisma.user.updateMany({
        where: { id: r.userId, verificationStatus: 'PENDING' },
        data: rejected,
      }),
      prisma.notification.create(notice(r.userId)),
    ]);
  }
  for (const r of await prisma.shopVerification.findMany({ where })) {
    await prisma.$transaction([
      prisma.shopVerification.update({ where: { id: r.id }, data: closed }),
      prisma.shop.updateMany({
        where: { id: r.shopId, verificationStatus: 'PENDING' },
        data: rejected,
      }),
      prisma.notification.create(notice(r.ownerId)),
    ]);
  }
}

// Same rule as src/utils/sample_phone.ts, which the deployed image lacks.
const isSamplePhone = (phone: string | null) =>
  /^(0|92|0092)?3005551234$/.test((phone ?? '').replace(/\D/g, ''));

/** Clears the app's example number where older app versions saved it. */
async function removeSamplePhones() {
  const like = { contains: '555' };
  const users = await prisma.user.findMany({
    where: { phone: like },
    select: { id: true, phone: true },
  });
  for (const u of users.filter((x) => isSamplePhone(x.phone))) {
    await prisma.user.update({ where: { id: u.id }, data: { phone: null } });
  }

  const listings = await prisma.listing.findMany({
    where: { OR: [{ contactPhone: like }, { whatsappPhone: like }] },
    select: { id: true, contactPhone: true, whatsappPhone: true },
  });
  for (const l of listings) {
    const data = {
      ...(isSamplePhone(l.contactPhone) ? { contactPhone: null } : {}),
      ...(isSamplePhone(l.whatsappPhone) ? { whatsappPhone: null } : {}),
    };
    if (Object.keys(data).length > 0) {
      await prisma.listing.update({ where: { id: l.id }, data });
    }
  }
}

/**
 * The owner asked for ads to be published and rejected automatically. Turns
 * this on one time and checks the waiting ads again; admins can still turn it
 * off later in Settings.
 */
async function turnOnAutoReviewOnce() {
  const marker = 'auto_review_with_rejection_applied';
  if (await prisma.appSetting.findUnique({ where: { key: marker } })) return;
  const setting = await prisma.appSetting.findUniqueOrThrow({
    where: { key: 'listing_moderation' },
  });
  await prisma.$transaction([
    prisma.appSetting.update({
      where: { key: 'listing_moderation' },
      data: {
        value: {
          ...(setting.value as Prisma.JsonObject),
          autoReview: true,
          autoApprove: false,
        },
      },
    }),
    prisma.listing.updateMany({
      where: { status: 'PENDING' },
      data: { autoReviewedAt: null },
    }),
    prisma.appSetting.create({
      data: {
        key: marker,
        value: true,
        description: 'Automatic review of ads was turned on once',
      },
    }),
  ]);
}

/**
 * Puts the app's built-in Home slides into the admin panel. Only once, so that
 * slides an admin deletes or changes stay that way.
 */
async function addDefaultBannersOnce() {
  const marker = 'default_banners_added';
  if (await prisma.appSetting.findUnique({ where: { key: marker } })) return;
  const host =
    process.env.RAILWAY_PUBLIC_DOMAIN?.trim() ||
    'backend-production-0ef3ea89.up.railway.app';
  await prisma.$transaction([
    prisma.promotionalBanner.createMany({
      data: DEFAULT_BANNERS.map(({ image, ...banner }, index) => ({
        ...banner,
        imageUrl: `https://${host}/static/banners/${image}`,
        sortOrder: index,
      })),
    }),
    prisma.appSetting.create({
      data: {
        key: marker,
        value: true,
        description: 'The built-in Home slides were added once',
      },
    }),
  ]);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
