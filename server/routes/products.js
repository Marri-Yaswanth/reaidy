const express = require('express');
const router = express.Router();
const Product = require('../models/Product');

// Get all products
router.get('/', async (req, res) => {
  try {
    const { category, status, search, page = 1, limit = 50 } = req.query;
    
    const query = {};
    
    if (category) query.category = category;
    if (status === 'active') query.isActive = true;
    if (status === 'inactive') query.isActive = false;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { productId: { $regex: search, $options: 'i' } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [products, total] = await Promise.all([
      Product.find(query)
        .sort({ name: 1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Product.countDocuments(query)
    ]);

    res.json({
      products,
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

// Get single product
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findOne({ 
      $or: [
        { _id: req.params.id },
        { productId: req.params.id }
      ]
    });
    
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    
    res.json(product);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create product
router.post('/', async (req, res) => {
  try {
    const product = new Product(req.body);
    await product.save();
    res.status(201).json(product);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ error: 'Product ID already exists' });
    }
    res.status(400).json({ error: error.message });
  }
});

// Update product
router.put('/:id', async (req, res) => {
  try {
    const product = await Product.findOneAndUpdate(
      { $or: [{ _id: req.params.id }, { productId: req.params.id }] },
      req.body,
      { new: true, runValidators: true }
    );
    
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    
    res.json(product);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Delete product
router.delete('/:id', async (req, res) => {
  try {
    const product = await Product.findOneAndDelete({
      $or: [{ _id: req.params.id }, { productId: req.params.id }]
    });
    
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    
    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update stock
router.patch('/:id/stock', async (req, res) => {
  try {
    const { quantity, operation } = req.body;
    
    const product = await Product.findOne({
      $or: [{ _id: req.params.id }, { productId: req.params.id }]
    });
    
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }
    
    if (operation === 'add') {
      product.currentStock += quantity;
    } else if (operation === 'subtract') {
      product.currentStock = Math.max(0, product.currentStock - quantity);
    } else {
      product.currentStock = quantity;
    }
    
    await product.save();
    res.json(product);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Get categories
router.get('/meta/categories', async (req, res) => {
  try {
    const categories = await Product.distinct('category');
    res.json(categories);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get regions
router.get('/meta/regions', async (req, res) => {
  try {
    const regions = await Product.distinct('regions');
    res.json(regions.flat().filter(Boolean));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get stock alerts
router.get('/alerts/low-stock', async (req, res) => {
  try {
    const products = await Product.find({
      $expr: { $lte: ['$currentStock', '$reorderThreshold'] },
      isActive: true
    }).sort({ currentStock: 1 });
    
    res.json(products);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
