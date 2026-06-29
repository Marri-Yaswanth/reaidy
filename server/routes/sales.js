const express = require('express');
const router = express.Router();
const multer = require('multer');
const { parse } = require('csv-parse');
const Sale = require('../models/Sale');
const Product = require('../models/Product');

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  }
});

// Get sales with filters
router.get('/', async (req, res) => {
  try {
    const { 
      productId, 
      region, 
      category,
      startDate, 
      endDate, 
      page = 1, 
      limit = 100 
    } = req.query;
    
    const query = {};
    
    if (productId) query.productId = productId;
    if (region) query.region = region;
    if (category) query.category = category;
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [sales, total] = await Promise.all([
      Sale.find(query)
        .sort({ date: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Sale.countDocuments(query)
    ]);

    res.json({
      sales,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get sales summary
router.get('/summary', async (req, res) => {
  try {
    const { startDate, endDate, productId, region, category } = req.query;
    
    const summary = await Sale.getSalesSummary({
      startDate,
      endDate,
      productId,
      region,
      category
    });
    
    res.json(summary);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get time series data
router.get('/timeseries', async (req, res) => {
  try {
    const { productId, granularity = 'daily' } = req.query;
    
    const timeSeries = await Sale.getTimeSeries(productId, granularity);
    
    // Format dates for better chart compatibility
    const formatted = timeSeries.map(item => {
      let dateStr;
      if (granularity === 'daily') {
        dateStr = `${item._id.year}-${String(item._id.month).padStart(2, '0')}-${String(item._id.day).padStart(2, '0')}`;
      } else if (granularity === 'weekly') {
        dateStr = `${item._id.year}-W${String(item._id.week).padStart(2, '0')}`;
      } else {
        dateStr = `${item._id.year}-${String(item._id.month).padStart(2, '0')}`;
      }
      
      return {
        date: dateStr,
        quantity: item.totalQuantity,
        revenue: item.totalRevenue,
        count: item.salesCount
      };
    });
    
    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create single sale
router.post('/', async (req, res) => {
  try {
    const sale = new Sale(req.body);
    await sale.save();
    
    // Update product stock
    await Product.findOneAndUpdate(
      { productId: sale.productId },
      { $inc: { currentStock: -sale.quantity } }
    );
    
    res.status(201).json(sale);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Upload CSV
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const records = [];
    const errors = [];
    
    const parser = parse(req.file.buffer.toString(), {
      columns: true,
      skip_empty_lines: true,
      trim: true
    });

    for await (const record of parser) {
      try {
        // Map CSV columns to schema
        const saleData = {
          date: new Date(record.date || record.Date || record.DATE),
          productId: record.product_id || record.productId || record.ProductId || record.PRODUCT_ID,
          productName: record.product_name || record.productName || record.ProductName || record.PRODUCT_NAME,
          quantity: parseInt(record.quantity || record.Quantity || record.QUANTITY),
          unitPrice: parseFloat(record.unit_price || record.unitPrice || record.UnitPrice || record.UNIT_PRICE || record.price),
          region: record.region || record.Region || record.REGION || 'Unknown',
          category: record.category || record.Category || record.CATEGORY || 'General',
          channel: record.channel || record.Channel || 'retail'
        };

        // Calculate total
        saleData.totalAmount = saleData.quantity * saleData.unitPrice;

        // Validate required fields
        if (!saleData.productId || !saleData.quantity || isNaN(saleData.date.getTime())) {
          errors.push({ record, error: 'Missing required fields' });
          continue;
        }

        records.push(saleData);
      } catch (parseError) {
        errors.push({ record, error: parseError.message });
      }
    }

    // Bulk insert valid records
    let inserted = 0;
    if (records.length > 0) {
      const result = await Sale.insertMany(records, { ordered: false });
      inserted = result.length;

      // Update product catalog if needed
      const uniqueProducts = [...new Set(records.map(r => JSON.stringify({
        productId: r.productId,
        name: r.productName,
        category: r.category
      })))].map(JSON.parse);

      for (const prod of uniqueProducts) {
        await Product.findOneAndUpdate(
          { productId: prod.productId },
          {
            $setOnInsert: {
              productId: prod.productId,
              name: prod.name,
              category: prod.category,
              unitPrice: records.find(r => r.productId === prod.productId)?.unitPrice || 0,
              currentStock: 1000, // Default stock
              reorderThreshold: 100,
              safetyStock: 50,
              leadTimeDays: 7
            },
            $addToSet: { regions: { $each: records.filter(r => r.productId === prod.productId).map(r => r.region) } }
          },
          { upsert: true, new: true }
        );
      }
    }

    res.json({
      success: true,
      message: `Successfully imported ${inserted} sales records`,
      imported: inserted,
      errors: errors.length,
      errorDetails: errors.slice(0, 10) // Return first 10 errors
    });
  } catch (error) {
    console.error('CSV Upload error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get distinct regions
router.get('/meta/regions', async (req, res) => {
  try {
    const regions = await Sale.distinct('region');
    res.json(regions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get distinct categories
router.get('/meta/categories', async (req, res) => {
  try {
    const categories = await Sale.distinct('category');
    res.json(categories);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete sales by date range
router.delete('/bulk', async (req, res) => {
  try {
    const { startDate, endDate, productId } = req.body;
    
    const query = {};
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }
    if (productId) query.productId = productId;
    
    const result = await Sale.deleteMany(query);
    
    res.json({ 
      message: `Deleted ${result.deletedCount} sales records`,
      deletedCount: result.deletedCount 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
