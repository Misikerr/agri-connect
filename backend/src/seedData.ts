import bcrypt from 'bcryptjs';
import { connectDatabase } from './db.js';
import { User } from './models/User.js';
import { Product } from './models/Product.js';
import { Order } from './models/Order.js';
import { Delivery } from './models/Delivery.js';
import { Payment } from './models/Payment.js';
import { Message } from './models/Message.js';
import { Review } from './models/Review.js';
import { Notification } from './models/Notification.js';

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD ?? '1234';

const demoAccounts = [
  {
    key: 'farmer1',
    fullName: 'Abebe Tadesse',
    phoneNumber: '+251911000001',
    email: 'ziway.coop@agriconnect.et',
    role: 'farmer' as const,
    accountStatus: 'verified' as const,
    region: 'Oromia',
    zone: 'East Shewa',
    woreda: 'Ziway',
    address: 'Ziway Irrigation Cooperative, Plot 14',
    farmName: 'Ziway Rift Valley Growers Co-op'
  },
  {
    key: 'farmer2',
    fullName: 'Mekdes Alemu',
    phoneNumber: '+251911000002',
    email: 'yirgacheffe.union@agriconnect.et',
    role: 'farmer' as const,
    accountStatus: 'verified' as const,
    region: 'Sidama',
    zone: 'Gedeo',
    woreda: 'Yirgacheffe',
    address: 'Yirgacheffe Washing Station #3',
    farmName: 'Yirgacheffe Highland Coffee Union'
  },
  {
    key: 'farmer3',
    fullName: 'Bekele Girma',
    phoneNumber: '+251911000003',
    email: 'adaa.grains@agriconnect.et',
    role: 'farmer' as const,
    accountStatus: 'verified' as const,
    region: 'Oromia',
    zone: 'East Shewa',
    woreda: 'Bishoftu',
    address: 'Adaa Grain Warehouse, Kebele 04',
    farmName: "Ada'a & Bale Grain Cooperative"
  },
  {
    key: 'buyer1',
    fullName: 'Sara Hailu',
    phoneNumber: '+251922000001',
    email: 'procurement@selamhotel.et',
    role: 'buyer' as const,
    accountStatus: 'verified' as const,
    region: 'Addis Ababa',
    zone: 'Bole',
    woreda: 'Woreda 03',
    address: 'Bole Medhanialem, Selam Grand Hotel Loading Bay',
    businessName: 'Selam Grand Hotel & Catering'
  },
  {
    key: 'buyer2',
    fullName: 'Yohannes Kebede',
    phoneNumber: '+251922000002',
    email: 'orders@merkatosupply.et',
    role: 'buyer' as const,
    accountStatus: 'verified' as const,
    region: 'Oromia',
    zone: 'East Shewa',
    woreda: 'Adama',
    address: 'Adama Central Wholesale Market, Stall B-12',
    businessName: 'Adama Wholesale Produce Supply'
  },
  {
    key: 'transporter1',
    fullName: 'Dawit Tesfaye',
    phoneNumber: '+251933000001',
    email: 'dawit.cargo@agriconnect.et',
    role: 'transporter' as const,
    accountStatus: 'verified' as const,
    region: 'Oromia',
    zone: 'East Shewa',
    address: 'Adama Freight Yard',
    vehicleType: 'Isuzu FSR Box Truck',
    vehicleCapacity: 5000,
    operatingAreas: ['Oromia', 'Addis Ababa', 'Sidama']
  },
  {
    key: 'transporter2',
    fullName: 'Tigist Solomon',
    phoneNumber: '+251933000002',
    email: 'tigist.logistics@agriconnect.et',
    role: 'transporter' as const,
    accountStatus: 'verified' as const,
    region: 'Addis Ababa',
    zone: 'Akaki Kality',
    address: 'Kality Transport Hub',
    vehicleType: 'Isuzu NPR Refrigerated',
    vehicleCapacity: 3500,
    operatingAreas: ['Addis Ababa', 'Oromia']
  }
];

const demoProducts = [
  {
    farmerKey: 'farmer1',
    name: 'Fresh Roma Plum Tomatoes',
    category: 'Vegetables',
    description: 'Firm, vine-ripened Roma tomatoes sorted in 25 kg ventilated crates for hotels, restaurants, and wholesale buyers.',
    pricePerUnit: 58,
    quantityAvailable: 2400,
    unit: 'kg',
    minimumOrder: 50,
    region: 'Oromia',
    zone: 'East Shewa',
    woreda: 'Ziway',
    grade: 'Grade A',
    estimatedDistanceKm: 160,
    transportRatePerKm: 18,
    buyerTransportPercent: 50,
    transportShareOptions: [50, 75],
    imageUrls: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Tomato_je.jpg?width=800',
      'https://images.unsplash.com/photo-1466637574441-749b8f19452f?auto=format&fit=crop&w=900&q=80'
    ]
  },
  {
    farmerKey: 'farmer1',
    name: 'Adama Red Onions (Dry Cured)',
    category: 'Vegetables',
    description: 'Deep-purple, dry-cured Rift Valley red onions packed in breathable 50 kg mesh sacks with long shelf life.',
    pricePerUnit: 72,
    quantityAvailable: 4500,
    unit: 'kg',
    minimumOrder: 100,
    region: 'Oromia',
    zone: 'East Shewa',
    woreda: 'Ziway',
    grade: 'Export / Hotel Grade',
    estimatedDistanceKm: 95,
    transportRatePerKm: 20,
    buyerTransportPercent: 50,
    transportShareOptions: [25, 50, 75],
    imageUrls: [
      'https://commons.wikimedia.org/wiki/Special:FilePath/Red_onions.jpg?width=800',
      'https://images.unsplash.com/photo-1594756202469-9ff9799b2e4e?auto=format&fit=crop&w=900&q=80'
    ]
  },
  {
    farmerKey: 'farmer1',
    name: 'Rift Valley Hass Avocados',
    category: 'Fruits',
    description: 'Creamy, oil-rich Hass avocados harvested at peak maturity from cooperative orchards.',
    pricePerUnit: 95,
    quantityAvailable: 900,
    unit: 'kg',
    minimumOrder: 25,
    region: 'Oromia',
    zone: 'East Shewa',
    woreda: 'Ziway',
    grade: 'Grade A',
    estimatedDistanceKm: 160,
    transportRatePerKm: 18,
    buyerTransportPercent: 75,
    transportShareOptions: [50, 75],
    imageUrls: ['https://commons.wikimedia.org/wiki/Special:FilePath/Avocado_with_cross_section_edit.jpg?width=800']
  },
  {
    farmerKey: 'farmer2',
    name: 'Washed Yirgacheffe Coffee Beans',
    category: 'Coffee & Spices',
    description: 'Single-origin Grade 1 Yirgacheffe Arabica coffee with floral and citrus notes, ready for roasters and hospitality buyers.',
    pricePerUnit: 540,
    quantityAvailable: 1200,
    unit: 'kg',
    minimumOrder: 30,
    region: 'Sidama',
    zone: 'Gedeo',
    woreda: 'Yirgacheffe',
    grade: 'Grade 1',
    estimatedDistanceKm: 400,
    transportRatePerKm: 22,
    buyerTransportPercent: 50,
    transportShareOptions: [50, 75],
    imageUrls: [
      'https://images.unsplash.com/photo-1414808549009-35951c724e9f?auto=format&fit=crop&w=900&q=80',
      'https://commons.wikimedia.org/wiki/Special:FilePath/Roasted_coffee_beans.jpg?width=800'
    ]
  },
  {
    farmerKey: 'farmer2',
    name: 'Southern Fresh Mangoes',
    category: 'Fruits',
    description: 'Naturally sweet, fiber-free mangoes packed in cushioned crates for juice bars, supermarkets, and wholesalers.',
    pricePerUnit: 68,
    quantityAvailable: 1600,
    unit: 'kg',
    minimumOrder: 40,
    region: 'Sidama',
    zone: 'Gedeo',
    woreda: 'Yirgacheffe',
    grade: 'Grade A',
    estimatedDistanceKm: 380,
    transportRatePerKm: 18,
    buyerTransportPercent: 50,
    transportShareOptions: [50, 75, 100],
    imageUrls: ['https://commons.wikimedia.org/wiki/Special:FilePath/Mangos_-_single_and_halved.jpg?width=800']
  },
  {
    farmerKey: 'farmer3',
    name: "Ada'a Magna White Teff",
    category: 'Grains',
    description: 'Cleaned, stone-free Magna white teff harvested from Ada’a plains and bagged in 100 kg woven sacks.',
    pricePerUnit: 135,
    quantityAvailable: 6000,
    unit: 'kg',
    minimumOrder: 100,
    region: 'Oromia',
    zone: 'East Shewa',
    woreda: 'Bishoftu',
    grade: 'First Grade Cleaned',
    estimatedDistanceKm: 55,
    transportRatePerKm: 16,
    buyerTransportPercent: 50,
    transportShareOptions: [25, 50],
    imageUrls: ['https://commons.wikimedia.org/wiki/Special:FilePath/Teff_pluim_Eragrostis_tef.jpg?width=800']
  },
  {
    farmerKey: 'farmer3',
    name: 'Bale Highland Milling Wheat',
    category: 'Grains',
    description: 'High-protein dry wheat grain suitable for commercial bakeries, flour mills, and bulk grain traders.',
    pricePerUnit: 78,
    quantityAvailable: 8000,
    unit: 'kg',
    minimumOrder: 200,
    region: 'Oromia',
    zone: 'East Shewa',
    woreda: 'Bishoftu',
    grade: 'Milling Grade',
    estimatedDistanceKm: 55,
    transportRatePerKm: 16,
    buyerTransportPercent: 75,
    transportShareOptions: [50, 75],
    imageUrls: ['https://images.unsplash.com/photo-1507662228758-08d030c4820b?auto=format&fit=crop&w=900&q=80']
  },
  {
    farmerKey: 'farmer3',
    name: 'Highland Potatoes (Washed)',
    category: 'Vegetables',
    description: 'Clean, uniform boiling and frying potatoes packed in 50 kg sacks for restaurants and retail markets.',
    pricePerUnit: 42,
    quantityAvailable: 3500,
    unit: 'kg',
    minimumOrder: 100,
    region: 'Oromia',
    zone: 'East Shewa',
    woreda: 'Bishoftu',
    grade: 'Grade A',
    estimatedDistanceKm: 55,
    transportRatePerKm: 16,
    buyerTransportPercent: 50,
    transportShareOptions: [50, 75],
    imageUrls: ['https://commons.wikimedia.org/wiki/Special:FilePath/Potatoes.jpg?width=800']
  },
  {
    farmerKey: 'farmer3',
    name: 'Cleaned Red Lentils (Misir)',
    category: 'Legumes',
    description: 'Sorted highland red lentils ready for catering kitchens and wholesale distributors.',
    pricePerUnit: 145,
    quantityAvailable: 2200,
    unit: 'kg',
    minimumOrder: 50,
    region: 'Oromia',
    zone: 'East Shewa',
    woreda: 'Bishoftu',
    grade: 'Sorted Grade A',
    estimatedDistanceKm: 55,
    transportRatePerKm: 16,
    buyerTransportPercent: 50,
    transportShareOptions: [50, 75],
    imageUrls: ['https://commons.wikimedia.org/wiki/Special:FilePath/3_types_of_lentil.jpg?width=800']
  }
];

function computeOrderTotals(quantity: number, unitPrice: number, commissionRate = 0.05) {
  const subtotal = Math.round(quantity * unitPrice * 100) / 100;
  const commissionAmount = Math.round(subtotal * commissionRate * 100) / 100;
  return { subtotal, commissionRate, commissionAmount, farmerEarnings: Math.round((subtotal - commissionAmount) * 100) / 100 };
}

await connectDatabase();

const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
const usersByKey = new Map<string, InstanceType<typeof User>>();

for (const account of demoAccounts) {
  const { key, ...fields } = account;
  const user = await User.findOneAndUpdate(
    { phoneNumber: fields.phoneNumber },
    { ...fields, passwordHash },
    { upsert: true, new: true, runValidators: true }
  );
  usersByKey.set(key, user);
}

const demoUserIds = [...usersByKey.values()].map(user => user._id);
const existingDemoProducts = await Product.countDocuments({ farmer: { $in: demoUserIds } });
const shouldReset = process.argv.includes('--reset') || existingDemoProducts === 0;

if (shouldReset) {
  const oldOrders = await Order.find({ $or: [{ buyer: { $in: demoUserIds } }, { farmer: { $in: demoUserIds } }] }).select('_id');
  const oldOrderIds = oldOrders.map(order => order._id);
  await Promise.all([
    Product.deleteMany({ farmer: { $in: demoUserIds } }),
    Order.deleteMany({ _id: { $in: oldOrderIds } }),
    Delivery.deleteMany({ order: { $in: oldOrderIds } }),
    Payment.deleteMany({ order: { $in: oldOrderIds } }),
    Message.deleteMany({ order: { $in: oldOrderIds } }),
    Review.deleteMany({ order: { $in: oldOrderIds } }),
    Notification.deleteMany({ user: { $in: demoUserIds } })
  ]);

  const createdProducts = new Map<string, InstanceType<typeof Product>>();
  for (const item of demoProducts) {
    const farmer = usersByKey.get(item.farmerKey)!;
    const { farmerKey: _ignored, ...productData } = item;
    const product = await Product.create({
      ...productData,
      farmer: farmer._id,
      harvestDate: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      status: 'active'
    });
    createdProducts.set(item.name, product);
  }

  const buyer1 = usersByKey.get('buyer1')!;
  const buyer2 = usersByKey.get('buyer2')!;
  const farmer1 = usersByKey.get('farmer1')!;
  const farmer2 = usersByKey.get('farmer2')!;
  const farmer3 = usersByKey.get('farmer3')!;
  const transporter1 = usersByKey.get('transporter1')!;
  const admin = await User.findOne({ role: 'admin' }).select('_id');

  const tomatoes = createdProducts.get('Fresh Roma Plum Tomatoes')!;
  const onions = createdProducts.get('Adama Red Onions (Dry Cured)')!;
  const coffee = createdProducts.get('Washed Yirgacheffe Coffee Beans')!;
  const teff = createdProducts.get("Ada'a Magna White Teff")!;
  const potatoes = createdProducts.get('Highland Potatoes (Washed)')!;

  const requestedOrder = await Order.create({
    buyer: buyer1._id,
    farmer: farmer1._id,
    product: tomatoes._id,
    productName: tomatoes.name,
    category: tomatoes.category,
    quantity: 120,
    unit: tomatoes.unit,
    unitPrice: tomatoes.pricePerUnit,
    ...computeOrderTotals(120, tomatoes.pricePerUnit),
    deliveryRegion: 'Addis Ababa',
    deliveryZone: 'Bole',
    deliveryAddress: buyer1.address!,
    status: 'requested',
    paymentStatus: 'unpaid'
  });

  const readyPinHash = await bcrypt.hash('4829', 8);
  const readyOrder = await Order.create({
    buyer: buyer2._id,
    farmer: farmer1._id,
    product: onions._id,
    productName: onions.name,
    category: onions.category,
    quantity: 250,
    unit: onions.unit,
    unitPrice: onions.pricePerUnit,
    ...computeOrderTotals(250, onions.pricePerUnit),
    deliveryRegion: 'Oromia',
    deliveryZone: 'East Shewa',
    deliveryAddress: buyer2.address!,
    deliveryDistanceKm: 95,
    deliveryRatePerKm: 20,
    deliveryFee: 1900,
    buyerTransportPercent: 60,
    buyerTransportFee: 1140,
    farmerTransportFee: 760,
    handoverPin: '4829',
    status: 'ready_for_pickup',
    paymentStatus: 'unpaid'
  });

  await Delivery.create({
    order: readyOrder._id,
    farmer: farmer1._id,
    pickupAddress: farmer1.address!,
    dropoffAddress: readyOrder.deliveryAddress,
    region: readyOrder.deliveryRegion,
    distanceKm: 95,
    ratePerKm: 20,
    offeredFee: 1900,
    buyerSharePercent: 60,
    buyerTransportFee: 1140,
    farmerTransportFee: 760,
    feeStatus: 'offered',
    handoverPinHash: readyPinHash,
    status: 'available'
  });

  const transitOrder = await Order.create({
    buyer: buyer1._id,
    farmer: farmer3._id,
    product: potatoes._id,
    productName: potatoes.name,
    category: potatoes.category,
    quantity: 300,
    unit: potatoes.unit,
    unitPrice: potatoes.pricePerUnit,
    ...computeOrderTotals(300, potatoes.pricePerUnit),
    deliveryRegion: 'Addis Ababa',
    deliveryZone: 'Bole',
    deliveryAddress: buyer1.address!,
    status: 'in_transit',
    paymentStatus: 'unpaid',
    transporter: transporter1._id
  });

  await Delivery.create({
    order: transitOrder._id,
    farmer: farmer3._id,
    transporter: transporter1._id,
    pickupAddress: farmer3.address!,
    dropoffAddress: transitOrder.deliveryAddress,
    region: 'Oromia',
    status: 'in_transit',
    acceptedAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
    pickedUpAt: new Date(Date.now() - 2 * 60 * 60 * 1000)
  });

  const deliveredOrder = await Order.create({
    buyer: buyer1._id,
    farmer: farmer2._id,
    product: coffee._id,
    productName: coffee.name,
    category: coffee.category,
    quantity: 60,
    unit: coffee.unit,
    unitPrice: coffee.pricePerUnit,
    ...computeOrderTotals(60, coffee.pricePerUnit),
    deliveryRegion: 'Addis Ababa',
    deliveryZone: 'Bole',
    deliveryAddress: buyer1.address!,
    status: 'delivered',
    paymentStatus: 'submitted',
    transporter: transporter1._id
  });

  await Delivery.create({
    order: deliveredOrder._id,
    farmer: farmer2._id,
    transporter: transporter1._id,
    pickupAddress: farmer2.address!,
    dropoffAddress: deliveredOrder.deliveryAddress,
    region: 'Sidama',
    status: 'delivered',
    acceptedAt: new Date(Date.now() - 30 * 60 * 60 * 1000),
    pickedUpAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    deliveredAt: new Date(Date.now() - 3 * 60 * 60 * 1000)
  });

  await Payment.create({
    order: deliveredOrder._id,
    buyer: buyer1._id,
    method: 'manual_transfer',
    amount: deliveredOrder.subtotal,
    proofUrl: 'https://example.com/receipts/cbe-transfer-2026-8841',
    status: 'submitted'
  });

  const completedTeffOrder = await Order.create({
    buyer: buyer1._id,
    farmer: farmer3._id,
    product: teff._id,
    productName: teff.name,
    category: teff.category,
    quantity: 500,
    unit: teff.unit,
    unitPrice: teff.pricePerUnit,
    ...computeOrderTotals(500, teff.pricePerUnit),
    deliveryRegion: 'Addis Ababa',
    deliveryZone: 'Bole',
    deliveryAddress: buyer1.address!,
    status: 'completed',
    paymentStatus: 'verified',
    transporter: transporter1._id
  });

  const completedTomatoOrder = await Order.create({
    buyer: buyer2._id,
    farmer: farmer1._id,
    product: tomatoes._id,
    productName: tomatoes.name,
    category: tomatoes.category,
    quantity: 400,
    unit: tomatoes.unit,
    unitPrice: tomatoes.pricePerUnit,
    ...computeOrderTotals(400, tomatoes.pricePerUnit),
    deliveryRegion: 'Oromia',
    deliveryZone: 'East Shewa',
    deliveryAddress: buyer2.address!,
    status: 'completed',
    paymentStatus: 'verified',
    transporter: transporter1._id
  });

  await Payment.create([
    {
      order: completedTeffOrder._id,
      buyer: buyer1._id,
      method: 'manual_transfer',
      amount: completedTeffOrder.subtotal,
      proofUrl: 'https://example.com/receipts/cbe-transfer-2026-7710',
      status: 'verified',
      verifiedBy: admin?._id,
      verifiedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
    },
    {
      order: completedTomatoOrder._id,
      buyer: buyer2._id,
      method: 'cash_on_delivery',
      amount: completedTomatoOrder.subtotal,
      status: 'verified',
      verifiedBy: admin?._id,
      verifiedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
    }
  ]);

  await Review.create([
    {
      order: completedTeffOrder._id,
      buyer: buyer1._id,
      farmer: farmer3._id,
      rating: 5,
      comment: 'Clean white teff with zero stones and exact 100 kg sack weights.'
    },
    {
      order: completedTomatoOrder._id,
      buyer: buyer2._id,
      farmer: farmer1._id,
      rating: 5,
      comment: 'Fresh crate sorting and fast dispatch from Ziway.'
    }
  ]);

  await Message.create([
    {
      order: requestedOrder._id,
      sender: buyer1._id,
      recipient: farmer1._id,
      body: 'Hello Abebe, can these 120 kg of tomatoes arrive at Bole before 9 AM tomorrow?'
    },
    {
      order: readyOrder._id,
      sender: farmer1._id,
      recipient: buyer2._id,
      body: 'Your 250 kg of red onions are bagged and staged at Ziway gate for pickup.'
    }
  ]);

  await Notification.create([
    {
      user: farmer1._id,
      kind: 'order',
      title: 'New order request',
      body: 'Selam Grand Hotel requested 120 kg of Fresh Roma Plum Tomatoes.',
      relatedOrder: requestedOrder._id
    },
    {
      user: buyer1._id,
      kind: 'delivery',
      title: 'Delivery in transit',
      body: '300 kg of Highland Potatoes (Washed) is on the way with Dawit Cargo.',
      relatedOrder: transitOrder._id
    },
    {
      user: transporter1._id,
      kind: 'delivery',
      title: 'New pickup available in Oromia',
      body: '250 kg of Adama Red Onions is ready for pickup in Ziway.',
      relatedOrder: readyOrder._id
    }
  ]);

  console.info(`Seeded ${demoProducts.length} real products, 7 demo accounts, orders, deliveries, payments, reviews, and messages.`);
} else {
  console.info('Demo data already present (pass --reset to recreate demo listings and orders).');
}

console.info('Demo login accounts (password: ' + DEMO_PASSWORD + '):');
for (const account of demoAccounts) {
  console.info(`  ${account.role.padEnd(12)} ${account.phoneNumber} (${account.farmName || account.businessName || account.fullName})`);
}
process.exit(0);
