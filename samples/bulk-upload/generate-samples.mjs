import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Deterministic Mulberry32 PRNG for reproducible sample datasets.
 */
function createPrng(seed = 20261125) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CATEGORIES = [
  {
    name: 'Gold Bullion & Coins',
    brands: ['Augmont', 'MMTC-PAMP', 'Tanishq', 'Malabar', 'Kalyan', 'PAMP Suisse', 'Valcambi'],
    items: ['24K 999 Gold Bar', '24K Sovereign Gold Coin', '22K Heritage Medallion', '24K Lotus Mint Bar', '999.9 Fortuna Bullion', '24K Festive Lakshmi Coin'],
    variants: ['1g', '2g', '5g', '8g', '10g', '20g', '50g', '100g'],
    minPrice: 7500,
    maxPrice: 825000,
  },
  {
    name: 'Silver Articles & Bars',
    brands: ['Augmont', 'MMTC-PAMP', 'Kundan', 'Joyalukkas', 'Senco', 'Bangalore Refinery'],
    items: ['999 Pure Silver Bar', '999.9 Silver Ingot', 'Sterling Pooja Kalash', 'Silver Diya Pair', 'Royal Silver Coin', 'Antiqued Silver Bowl'],
    variants: ['10g', '25g', '50g', '100g', '250g', '500g', '1kg'],
    minPrice: 950,
    maxPrice: 115000,
  },
  {
    name: 'Diamond Jewelry',
    brands: ['CaratLane', 'BlueStone', 'Tanishq', 'Zoya', 'Nirav Heritage', 'Orra'],
    items: ['Solitaire Ring', 'Pavé Tennis Bracelet', 'Halo Pendant', 'Stud Earrings', 'Eternity Band', 'Chandelier Necklace'],
    variants: ['18K White Gold', '18K Rose Gold', '18K Yellow Gold', 'Platinum 950'],
    minPrice: 18500,
    maxPrice: 495000,
  },
  {
    name: 'Platinum Collection',
    brands: ['Pt950 Atelier', 'Evara', 'Orra', 'Malabar', 'Senco'],
    items: ['Love Band', 'Brushed Cuff', 'Minimalist Chain', 'Engraved Signet Ring', 'Dual-Tone Pendant'],
    variants: ['4g', '6g', '10g', '15g', '22g'],
    minPrice: 22000,
    maxPrice: 210000,
  },
  {
    name: 'Gold Jewelry',
    brands: ['Tanishq', 'Kalyan', 'Malabar', 'PC Jeweller', 'TBZ', 'Reliance Jewels'],
    items: ['Temple Jhumka', 'Filigree Bangle', 'Mangalsutra Chain', 'Kundan Choker', 'Classic Rope Chain', 'Signet Ring'],
    variants: ['22K Matte', '22K Antique', '22K High Polish', '18K Contemporary'],
    minPrice: 14000,
    maxPrice: 360000,
  },
  {
    name: 'Gemstone Jewelry',
    brands: ['Amrapali', 'Jaipur Gems', 'Zoya', 'BlueStone', 'Navratna Guild'],
    items: ['Emerald Cocktail Ring', 'Ruby Drop Earrings', 'Blue Sapphire Pendant', 'Pearl Strand', 'Navratna Bracelet'],
    variants: ['18K Gold', '22K Gold', 'Sterling Vermeil'],
    minPrice: 8500,
    maxPrice: 280000,
  },
  {
    name: 'Numismatic Collectibles',
    brands: ['Royal Mint', 'Perth Mint', 'US Mint', 'Swiss Mint', 'Augmont Heritage'],
    items: ['Proof Edition Coin', 'Lunar Commemorative', 'Archival Medallion', 'Heritage Crown Replica', 'Anniversary Mint Set'],
    variants: ['1 oz', '2 oz', '5 oz', '1/2 oz', '1/4 oz'],
    minPrice: 4200,
    maxPrice: 195000,
  },
  {
    name: 'Corporate & Festive Gifting',
    brands: ['Augmont', 'MMTC-PAMP', 'Diviniti', 'Episod', 'Titan Nebula'],
    items: ['24K Gold Foil Frame', 'Silver Plated Ganesha', 'Bullion Gift Card', 'Executive Desk Emblem', 'Festive Coin Hamper'],
    variants: ['Standard Box', 'Velvet Edition', 'Collector Case', 'Engraved Pack'],
    minPrice: 1200,
    maxPrice: 65000,
  },
  {
    name: 'Luxury Watches',
    brands: ['Titan Nebula', 'Rado', 'Tissot', 'Longines', 'Seiko Presage', 'Frederique Constant'],
    items: ['18K Gold Dress Watch', 'Automatic Skeleton Watch', 'Chronograph Heritage', 'Mother-of-Pearl Dial'],
    variants: ['38mm Leather', '40mm Bracelet', '42mm Titanium', '34mm Rose Gold'],
    minPrice: 32000,
    maxPrice: 450000,
  },
  {
    name: 'Temple & Spiritual Artifacts',
    brands: ['Diviniti', 'Augmont', 'Vummidi', 'Popley', 'Kundan'],
    items: ['24K Foil Yantra', 'Silver Aarti Thali', 'Gold-Plated Murti', 'Panchdhatu Bell', 'Sacred Shankh Stand'],
    variants: ['Small', 'Medium', 'Large', 'Grand Altar'],
    minPrice: 1800,
    maxPrice: 140000,
  },
  {
    name: 'Storage & Care Accessories',
    brands: ['Wolf', 'Rapport', 'Augmont Vault', 'Safeguard'],
    items: ['Anti-Tarnish Travel Case', 'Biometric Jewelry Box', 'Coin Capsule Pack', 'Ultrasonic Cleaner', 'Microfiber Polishing Kit'],
    variants: ['Compact', '6-Slot', '12-Slot', 'Pro Edition'],
    minPrice: 499,
    maxPrice: 45000,
  },
  {
    name: 'Digital Gold Bundles',
    brands: ['Augmont DigiGold', 'SafeGold', 'BullionVault'],
    items: ['SIP Starter Pack', 'Vaulted Gold Allocation', 'Silver Savings Plan', 'Dual Metal Hedge Pack'],
    variants: ['Tier A', 'Tier B', 'Tier C', 'Institutional'],
    minPrice: 1000,
    maxPrice: 250000,
  },
  {
    name: 'Bridal Trousseau Sets',
    brands: ['Sabyasachi Fine', 'Tanishq Rivaah', 'Kalyan Muhurat', 'Malabar Bride'],
    items: ['Polki Bridal Haram', 'Jadau Matha Patti', 'Layered Rani Haar', 'Bridal Bangle Stack'],
    variants: ['Ruby Accent', 'Emerald Accent', 'Uncut Diamond', 'Classic Gold'],
    minPrice: 95000,
    maxPrice: 950000,
  },
  {
    name: 'Mens Accessories',
    brands: ['Montblanc', 'CaratLane', 'BlueStone', 'Augmont'],
    items: ['18K Gold Cufflinks', 'Platinum Kada', 'Rhodium Tie Bar', 'Braided Gold Bracelet', 'Minimalist Lapel Pin'],
    variants: ['Matte Finish', 'Mirror Polish', 'Textured', 'Brushed'],
    minPrice: 6500,
    maxPrice: 175000,
  },
  {
    name: 'Kids Keepsakes',
    brands: ['Mia', 'CaratLane Kids', 'Augmont', 'Kalyan'],
    items: ['Evil Eye Nazariya', 'Tiny Silver Anklet', '24K Birth Coin', 'Engraved Baby Bangle', 'Charm Pendant'],
    variants: ['Newborn', 'Toddler', 'Junior', 'Gift Boxed'],
    minPrice: 1100,
    maxPrice: 38000,
  },
];

const EDITIONS = ['Series I', 'Series II', 'Prime', 'Signature', 'Limited', 'Vault', 'Classic', 'Reserve', 'Elite', 'Heritage'];

function escapeCsv(value) {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatPrice(rand, minPrice, maxPrice) {
  const raw = minPrice + rand() * (maxPrice - minPrice);
  return (Math.round(raw * 100) / 100).toFixed(2);
}

/**
 * Generates a dataset with strictly unique (Product Name, Category Name) pairs
 * so PostgreSQL ON CONFLICT DO UPDATE never hits the same key twice in a 1,000-row batch.
 */
function generateCleanCsv(outputPath, rowCount, categoryLimit, seed) {
  const rand = createPrng(seed);
  const activeCategories = CATEGORIES.slice(0, Math.min(categoryLimit, CATEGORIES.length));
  const seenKeys = new Set();

  const stream = fs.createWriteStream(outputPath, { encoding: 'utf8' });
  stream.write('Product Name,Category Name,Price\n');

  let generated = 0;
  let seq = 1;

  while (generated < rowCount) {
    const cat = activeCategories[generated % activeCategories.length];
    const brand = cat.brands[Math.floor(rand() * cat.brands.length)];
    const item = cat.items[Math.floor(rand() * cat.items.length)];
    const variant = cat.variants[Math.floor(rand() * cat.variants.length)];
    const edition = EDITIONS[Math.floor(rand() * EDITIONS.length)];

    const productName = `${brand} ${item} ${variant} ${edition} #${String(seq).padStart(6, '0')}`;
    const compositeKey = `${productName.toLowerCase()}::${cat.name.toLowerCase()}`;
    seq++;

    if (seenKeys.has(compositeKey)) {
      continue;
    }
    seenKeys.add(compositeKey);

    const price = formatPrice(rand, cat.minPrice, cat.maxPrice);
    stream.write(`${escapeCsv(productName)},${escapeCsv(cat.name)},${price}\n`);
    generated++;
  }

  return new Promise((resolve, reject) => {
    stream.on('finish', resolve);
    stream.on('error', reject);
    stream.end();
  });
}

/**
 * Generates a mixed validation CSV (1,200 rows) containing:
 * - Valid standard rows across 2 batches (1,000 + 200)
 * - Currency-formatted valid prices (e.g. "$1,499.99")
 * - Deliberate invalid rows (missing name, missing category, missing price, negative price, non-numeric price)
 */
function generateMixedValidationCsv(outputPath, totalRows = 1200, seed = 998877) {
  const rand = createPrng(seed);
  const activeCategories = CATEGORIES.slice(0, 8);
  const stream = fs.createWriteStream(outputPath, { encoding: 'utf8' });
  stream.write('Product Name,Category Name,Price\n');

  const invalidTemplates = [
    (i) => `,Gold Bullion & Coins,12500.00`,
    (i) => `Invalid Product Missing Category #${i},,9999.00`,
    (i) => `Invalid Product Missing Price #${i},Silver Articles & Bars,`,
    (i) => `Invalid Negative Price #${i},Diamond Jewelry,-450.00`,
    (i) => `Invalid Non-Numeric Price #${i},Platinum Collection,NOT_A_PRICE`,
  ];

  for (let i = 1; i <= totalRows; i++) {
    // Inject an invalid row every 50th row (24 invalid rows total)
    if (i % 50 === 0) {
      const template = invalidTemplates[(i / 50 - 1) % invalidTemplates.length];
      stream.write(`${template(i)}\n`);
      continue;
    }

    const cat = activeCategories[i % activeCategories.length];
    const brand = cat.brands[Math.floor(rand() * cat.brands.length)];
    const item = cat.items[Math.floor(rand() * cat.items.length)];
    const variant = cat.variants[Math.floor(rand() * cat.variants.length)];
    const productName = `${brand} ${item} ${variant} MIX-${String(i).padStart(5, '0')}`;
    const numericPrice = formatPrice(rand, cat.minPrice, cat.maxPrice);

    // Format every 10th valid row with "$" and thousands separator to verify sanitizer
    const priceCell =
      i % 10 === 0
        ? escapeCsv(`$${Number(numericPrice).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
        : numericPrice;

    stream.write(`${escapeCsv(productName)},${escapeCsv(cat.name)},${priceCell}\n`);
  }

  return new Promise((resolve, reject) => {
    stream.on('finish', resolve);
    stream.on('error', reject);
    stream.end();
  });
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length >= 1) {
    const customCount = Number.parseInt(args[0], 10);
    if (!Number.isFinite(customCount) || customCount <= 0) {
      console.error('Usage: node generate-samples.mjs [rowCount] [outputFileName]');
      process.exit(1);
    }
    const fileName = args[1] || `products_sample_${customCount}.csv`;
    const targetPath = path.isAbsolute(fileName) ? fileName : path.join(__dirname, fileName);
    await generateCleanCsv(targetPath, customCount, CATEGORIES.length, 20261125 + customCount);
    console.log(`Generated ${customCount} rows -> ${targetPath}`);
    return;
  }

  const presets = [
    { file: 'products_sample_100.csv', rows: 100, categories: 6, seed: 1001 },
    { file: 'products_sample_2500.csv', rows: 2500, categories: 10, seed: 2500 },
    { file: 'products_sample_10000.csv', rows: 10000, categories: 12, seed: 10000 },
    { file: 'products_sample_25000.csv', rows: 25000, categories: 15, seed: 25000 },
  ];

  for (const preset of presets) {
    const outPath = path.join(__dirname, preset.file);
    await generateCleanCsv(outPath, preset.rows, preset.categories, preset.seed);
    console.log(`Generated ${preset.rows} rows (${preset.categories} categories) -> ${preset.file}`);
  }

  const mixedPath = path.join(__dirname, 'products_sample_mixed_validation.csv');
  await generateMixedValidationCsv(mixedPath, 1200, 998877);
  console.log('Generated 1200 rows (1176 valid + 24 invalid) -> products_sample_mixed_validation.csv');
}

main().catch((err) => {
  console.error('Failed to generate sample datasets:', err);
  process.exit(1);
});
