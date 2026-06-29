const express = require('express');
const router = express.Router();
const Forecast = require('../models/Forecast');
const forecastService = require('../services/forecastService');

// Generate new forecast
router.post('/generate', async (req, res) => {
  try {
    const { productId, region = 'All', forecastDays = 30, useAI = true } = req.body;
    
    if (!productId) {
      return res.status(400).json({ error: 'productId is required' });
    }

    const forecast = await forecastService.generateForecast(productId, region, {
      forecastDays,
      useAI
    });

    res.status(201).json(forecast);
  } catch (error) {
    console.error('Forecast generation error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Generate forecasts for multiple products
router.post('/generate-bulk', async (req, res) => {
  try {
    const { productIds, region = 'All', forecastDays = 30, useAI = true } = req.body;
    
    if (!productIds || !Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({ error: 'productIds array is required' });
    }

    const results = {
      successful: [],
      failed: []
    };

    for (const productId of productIds) {
      try {
        const forecast = await forecastService.generateForecast(productId, region, {
          forecastDays,
          useAI
        });
        results.successful.push({ productId, forecastId: forecast._id });
      } catch (error) {
        results.failed.push({ productId, error: error.message });
      }
    }

    res.json({
      message: `Generated ${results.successful.length} forecasts, ${results.failed.length} failed`,
      ...results
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all forecasts
router.get('/', async (req, res) => {
  try {
    const { productId, region, status, page = 1, limit = 50 } = req.query;
    
    const query = {};
    if (productId) query.productId = productId;
    if (region) query.region = region;
    if (status) query.status = status;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [forecasts, total] = await Promise.all([
      Forecast.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Forecast.countDocuments(query)
    ]);

    res.json({
      forecasts,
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

// Get latest forecasts with product info
router.get('/latest', async (req, res) => {
  try {
    const { region, category, limit = 50 } = req.query;
    
    const forecasts = await forecastService.getAllLatestForecasts({
      region,
      category,
      limit: parseInt(limit)
    });

    res.json(forecasts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get reorder alerts
router.get('/alerts', async (req, res) => {
  try {
    const { urgency, limit = 50 } = req.query;
    
    const alerts = await forecastService.getReorderAlerts({
      urgency,
      limit: parseInt(limit)
    });

    res.json(alerts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single forecast
router.get('/:id', async (req, res) => {
  try {
    const forecast = await Forecast.findById(req.params.id).lean();
    
    if (!forecast) {
      return res.status(404).json({ error: 'Forecast not found' });
    }
    
    res.json(forecast);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get latest forecast for a product
router.get('/product/:productId', async (req, res) => {
  try {
    const { region = 'All' } = req.query;
    
    const forecast = await forecastService.getLatestForecast(
      req.params.productId,
      region
    );
    
    if (!forecast) {
      return res.status(404).json({ error: 'No forecast found for this product' });
    }
    
    res.json(forecast);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete forecast
router.delete('/:id', async (req, res) => {
  try {
    const forecast = await Forecast.findByIdAndDelete(req.params.id);
    
    if (!forecast) {
      return res.status(404).json({ error: 'Forecast not found' });
    }
    
    res.json({ message: 'Forecast deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get forecast statistics
router.get('/stats/overview', async (req, res) => {
  try {
    const stats = await Forecast.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: null,
          totalForecasts: { $sum: 1 },
          avgConfidence: { $avg: '$summary.confidenceScore' },
          alertsCount: {
            $sum: { $cond: ['$reorderRecommendation.shouldReorder', 1, 0] }
          },
          criticalAlerts: {
            $sum: { 
              $cond: [
                { $eq: ['$reorderRecommendation.urgency', 'critical'] }, 
                1, 
                0
              ] 
            }
          },
          highAlerts: {
            $sum: { 
              $cond: [
                { $eq: ['$reorderRecommendation.urgency', 'high'] }, 
                1, 
                0
              ] 
            }
          }
        }
      }
    ]);

    res.json(stats[0] || {
      totalForecasts: 0,
      avgConfidence: 0,
      alertsCount: 0,
      criticalAlerts: 0,
      highAlerts: 0
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
