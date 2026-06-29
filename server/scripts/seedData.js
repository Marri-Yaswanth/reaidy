require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Sale = require('../models/Sale');

const products = [
  {
    productId: 'PROD001',
    name: 'Wireless Bluetooth Headphones',
    category: 'Electronics',
    description: 'Premium wireless headphones with noise cancellation',
    unitPrice: 79.99,
    currentStock: 450,
    reorderThreshold: 100,
    safetyStock: 50,
    leadTimeDays: 7,
    regions: ['North', 'South', 'East', 'West'],
    supplier: { name: 'AudioTech Inc', contactEmail: 'orders@audiotech.com' }
  },
  {
    productId: 'PROD002',
    name: 'USB-C Charging Cable',
    category: 'Electronics',
    description: 'Fast charging USB-C cable, 6ft',
    unitPrice: 14.99,
    currentStock: 1200,
    reorderThreshold: 300,
    safetyStock: 150,
    leadTimeDays: 5,
    regions: ['North', 'South', 'East', 'West'],
    supplier: { name: 'CableCo', contactEmail: 'sales@cableco.com' }
  },
  {
    productId: 'PROD003',
    name: 'Ergonomic Office Chair',
    category: 'Furniture',
    description: 'Adjustable ergonomic chair with lumbar support',
    unitPrice: 299.99,
    currentStock: 85,
    reorderThreshold: 30,
    safetyStock: 15,
    leadTimeDays: 14,
    regions: ['North', 'South', 'East', 'West'],
    supplier: { name: 'ComfortSeating', contactEmail: 'orders@comfortseating.com' }
  },
  {
    productId: 'PROD004',
    name: 'Stainless Steel Water Bottle',
    category: 'Home & Kitchen',
    description: 'Insulated water bottle, 32oz',
    unitPrice: 24.99,
    currentStock: 620,
    reorderThreshold: 150,
    safetyStock: 75,
    leadTimeDays: 7,
    regions: ['North', 'South', 'East', 'West'],
    supplier: { name: 'HydroGear', contactEmail: 'wholesale@hydrogear.com' }
  },
  {
    productId: 'PROD005',
    name: 'Mechanical Gaming Keyboard',
    category: 'Electronics',
    description: 'RGB mechanical keyboard with Cherry MX switches',
    unitPrice: 129.99,
    currentStock: 180,
    reorderThreshold: 50,
    safetyStock: 25,
    leadTimeDays: 10,
    regions: ['North', 'South', 'East', 'West'],
    supplier: { name: 'GameGear Pro', contactEmail: 'b2b@gamegearpro.com' }
  },
  {
    productId: 'PROD006',
    name: 'Yoga Mat Premium',
    category: 'Sports & Fitness',
    description: 'Non-slip yoga mat, 6mm thick',
    unitPrice: 39.99,
    currentStock: 340,
    reorderThreshold: 80,
    safetyStock: 40,
    leadTimeDays: 7,
    regions: ['North', 'South', 'East', 'West'],
    supplier: { name: 'FitLife Supplies', contactEmail: 'orders@fitlifesupplies.com' }
  },
  {
    productId: 'PROD007',
    name: 'Smart LED Desk Lamp',
    category: 'Home & Kitchen',
    description: 'Adjustable LED lamp with touch controls',
    unitPrice: 49.99,
    currentStock: 95,
    reorderThreshold: 40,
    safetyStock: 20,
    leadTimeDays: 10,
    regions: ['North', 'South', 'East', 'West'],
    supplier: { name: 'BrightHome', contactEmail: 'wholesale@brighthome.com' }
  },
  {
    productId: 'PROD008',
    name: 'Laptop Stand Aluminum',
    category: 'Electronics',
    description: 'Adjustable aluminum laptop stand',
    unitPrice: 44.99,
    currentStock: 210,
    reorderThreshold: 60,
    safetyStock: 30,
    leadTimeDays: 7,
    regions: ['North', 'South', 'East', 'West'],
    supplier: { name: 'DeskAccessories', contactEmail: 'orders@deskaccessories.com' }
  },
  {
    productId: 'PROD009',
    name: 'Portable Power Bank 20000mAh',
    category: 'Electronics',
    description: 'High capacity portable charger',
    unitPrice: 39.99,
    currentStock: 520,
    reorderThreshold: 120,
    safetyStock: 60,
    leadTimeDays: 7,
    regions: ['North', 'South', 'East', 'West'],
    supplier: { name: 'PowerTech', contactEmail: 'b2b@powertech.com' }
  },
  {
    productId: 'PROD010',
    name: 'Wireless Mouse Ergonomic',
    category: 'Electronics',
    description: 'Ergonomic wireless mouse with silent clicks',
    unitPrice: 29.99,
    currentStock: 380,
    reorderThreshold: 100,
    safetyStock: 50,
    leadTimeDays: 5,
    regions: ['North', 'South', 'East', 'West'],
    supplier: { name: 'PeripheralPro', contactEmail: 'sales@peripheralpro.com' }
  }
];

const regions = ['North', 'South', 'East', 'West'];
const channels = ['online', 'retail', 'wholesale', 'distributor'];

function generateSalesData() {
  const sales = [];
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 180); // 6 months of data

  for (const product of products) {
    // Base daily sales varies by product
    const baseSales = Math.floor(Math.random() * 30) + 10;
    
    for (let day = 0; day < 180; day++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + day);

      // Add some seasonality - higher sales on weekends
      const dayOfWeek = date.getDay();
      const weekendBoost = (dayOfWeek === 0 || dayOfWeek === 6) ? 1.3 : 1;

      // Add monthly seasonality - higher at month end
      const dayOfMonth = date.getDate();
      const monthEndBoost = dayOfMonth > 25 ? 1.2 : 1;

      // Add trend - slight increase over time
      const trendFactor = 1 + (day / 180) * 0.2;

      // Generate sales for each region
      for (const region of regions) {
        // Not every region has sales every day
        if (Math.random() > 0.7) continue;

        const regionFactor = {
          'North': 1.2,
          'South': 1.0,
          'East': 0.9,
          'West': 1.1
        }[region];

        const quantity = Math.max(1, Math.round(
          baseSales * 
          weekendBoost * 
          monthEndBoost * 
          trendFactor * 
          regionFactor * 
          (0.5 + Math.random())
        ));

        // Add some noise and occasional spikes
        const spike = Math.random() > 0.95 ? 2.5 : 1;

        sales.push({
          productId: product.productId,
          productName: product.name,
          quantity: Math.round(quantity * spike),
          unitPrice: product.unitPrice,
          totalAmount: Math.round(quantity * spike * product.unitPrice * 100) / 100,
          date,
          region,
          category: product.category,
          channel: channels[Math.floor(Math.random() * channels.length)]
        });
      }
    }
  }

  return sales;
}

async function seedDatabase() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/inventory-forecast');
    console.log('Connected to MongoDB');

    // Clear existing data
    await Product.deleteMany({});
    await Sale.deleteMany({});
    console.log('Cleared existing data');

    // Insert products
    await Product.insertMany(products);
    console.log(`Inserted ${products.length} products`);

    // Generate and insert sales
    const sales = generateSalesData();
    
    // Insert in batches for better performance
    const batchSize = 1000;
    for (let i = 0; i < sales.length; i += batchSize) {
      const batch = sales.slice(i, i + batchSize);
      await Sale.insertMany(batch);
      console.log(`Inserted sales batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(sales.length / batchSize)}`);
    }

    console.log(`\n✅ Database seeded successfully!`);
    console.log(`   - ${products.length} products`);
    console.log(`   - ${sales.length} sales records`);
    console.log(`   - Date range: ${new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toLocaleDateString()} to ${new Date().toLocaleDateString()}`);

  } catch (error) {
    console.error('Seeding error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB');
  }
}

seedDatabase();
