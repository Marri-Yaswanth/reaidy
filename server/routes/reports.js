const express = require('express');
const router = express.Router();
const Forecast = require('../models/Forecast');
const Product = require('../models/Product');
const Sale = require('../models/Sale');

// Generate report data for PDF export
router.post('/pdf', async (req, res) => {
  try {
    const { 
      productIds, 
      region, 
      includeChartData = true,
      includeSummary = true,
      includeAlerts = true,
      includeRecommendations = true 
    } = req.body;

    const reportData = {
      generatedAt: new Date().toISOString(),
      title: 'Inventory Forecast Report',
      period: {
        start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      },
      products: [],
      summary: null,
      alerts: [],
      overallRecommendations: []
    };

    // Build query for forecasts
    const forecastQuery = { status: 'completed' };
    if (productIds && productIds.length > 0) {
      forecastQuery.productId = { $in: productIds };
    }
    if (region && region !== 'All') {
      forecastQuery.region = region;
    }

    // Get forecasts with latest per product
    const forecasts = await Forecast.aggregate([
      { $match: forecastQuery },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$productId',
          forecast: { $first: '$$ROOT' }
        }
      },
      { $replaceRoot: { newRoot: '$forecast' } }
    ]);

    // Enrich forecast data with product info
    for (const forecast of forecasts) {
      const product = await Product.findOne({ productId: forecast.productId }).lean();
      
      const productReport = {
        productId: forecast.productId,
        productName: forecast.productName,
        category: product?.category || 'Unknown',
        currentStock: product?.currentStock || 0,
        reorderThreshold: product?.reorderThreshold || 100,
        stockStatus: product?.stockStatus || 'unknown',
        forecast: {
          period: forecast.forecastPeriod,
          summary: forecast.summary,
          trend: forecast.summary?.trendDirection,
          totalPredictedDemand: forecast.summary?.totalPredictedDemand,
          avgDailyDemand: forecast.summary?.avgDailyDemand,
          confidenceScore: forecast.summary?.confidenceScore
        },
        reorderRecommendation: forecast.reorderRecommendation,
        aiInsights: forecast.aiAnalysis?.insights,
        recommendations: forecast.aiAnalysis?.recommendations || []
      };

      if (includeChartData && forecast.predictions) {
        productReport.chartData = {
          labels: forecast.predictions.map(p => 
            new Date(p.date).toLocaleDateString()
          ),
          predicted: forecast.predictions.map(p => p.predictedDemand),
          confidenceLow: forecast.predictions.map(p => p.confidenceLow),
          confidenceHigh: forecast.predictions.map(p => p.confidenceHigh),
          projectedStock: forecast.predictions.map(p => p.projectedStock)
        };
      }

      reportData.products.push(productReport);

      // Collect alerts
      if (includeAlerts && forecast.reorderRecommendation?.shouldReorder) {
        reportData.alerts.push({
          productId: forecast.productId,
          productName: forecast.productName,
          urgency: forecast.reorderRecommendation.urgency,
          message: forecast.reorderRecommendation.message,
          recommendedQuantity: forecast.reorderRecommendation.recommendedQuantity,
          daysUntilStockout: forecast.reorderRecommendation.daysUntilStockout
        });
      }
    }

    // Sort alerts by urgency
    const urgencyOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    reportData.alerts.sort((a, b) => urgencyOrder[a.urgency] - urgencyOrder[b.urgency]);

    // Calculate overall summary
    if (includeSummary) {
      const totalProducts = reportData.products.length;
      const totalPredictedDemand = reportData.products.reduce(
        (sum, p) => sum + (p.forecast.totalPredictedDemand || 0), 0
      );
      const avgConfidence = reportData.products.reduce(
        (sum, p) => sum + (p.forecast.confidenceScore || 0), 0
      ) / (totalProducts || 1);

      // Get trend distribution
      const trendCounts = { increasing: 0, decreasing: 0, stable: 0 };
      reportData.products.forEach(p => {
        const trend = p.forecast.trend || 'stable';
        trendCounts[trend]++;
      });

      reportData.summary = {
        totalProducts,
        totalPredictedDemand: Math.round(totalPredictedDemand),
        avgConfidenceScore: Math.round(avgConfidence * 100) / 100,
        alertsCount: reportData.alerts.length,
        criticalAlerts: reportData.alerts.filter(a => a.urgency === 'critical').length,
        highAlerts: reportData.alerts.filter(a => a.urgency === 'high').length,
        trendDistribution: trendCounts
      };
    }

    // Generate overall recommendations
    if (includeRecommendations) {
      reportData.overallRecommendations = generateOverallRecommendations(reportData);
    }

    res.json(reportData);
  } catch (error) {
    console.error('Report generation error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get dashboard summary stats
router.get('/dashboard', async (req, res) => {
  try {
    const [
      productStats,
      salesStats,
      forecastStats,
      alertStats
    ] = await Promise.all([
      // Product statistics
      Product.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            totalStock: { $sum: '$currentStock' },
            lowStock: {
              $sum: {
                $cond: [
                  { $lte: ['$currentStock', '$reorderThreshold'] },
                  1,
                  0
                ]
              }
            },
            outOfStock: {
              $sum: {
                $cond: [{ $lte: ['$currentStock', 0] }, 1, 0]
              }
            }
          }
        }
      ]),
      
      // Sales statistics (last 30 days)
      Sale.aggregate([
        {
          $match: {
            date: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
          }
        },
        {
          $group: {
            _id: null,
            totalSales: { $sum: 1 },
            totalRevenue: { $sum: '$totalAmount' },
            totalUnits: { $sum: '$quantity' }
          }
        }
      ]),
      
      // Forecast statistics
      Forecast.aggregate([
        { $match: { status: 'completed' } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            avgConfidence: { $avg: '$summary.confidenceScore' }
          }
        }
      ]),
      
      // Alert statistics
      Forecast.aggregate([
        {
          $match: {
            status: 'completed',
            'reorderRecommendation.shouldReorder': true
          }
        },
        {
          $group: {
            _id: '$reorderRecommendation.urgency',
            count: { $sum: 1 }
          }
        }
      ])
    ]);

    const alertsByUrgency = {};
    alertStats.forEach(a => {
      alertsByUrgency[a._id] = a.count;
    });

    res.json({
      products: productStats[0] || { total: 0, totalStock: 0, lowStock: 0, outOfStock: 0 },
      sales: salesStats[0] || { totalSales: 0, totalRevenue: 0, totalUnits: 0 },
      forecasts: forecastStats[0] || { total: 0, avgConfidence: 0 },
      alerts: {
        total: Object.values(alertsByUrgency).reduce((a, b) => a + b, 0),
        critical: alertsByUrgency.critical || 0,
        high: alertsByUrgency.high || 0,
        medium: alertsByUrgency.medium || 0,
        low: alertsByUrgency.low || 0
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Helper function to generate recommendations
function generateOverallRecommendations(reportData) {
  const recommendations = [];

  // Check for critical alerts
  const criticalAlerts = reportData.alerts.filter(a => a.urgency === 'critical');
  if (criticalAlerts.length > 0) {
    recommendations.push({
      priority: 'critical',
      title: 'Immediate Action Required',
      description: `${criticalAlerts.length} product(s) require immediate reorder to prevent stockouts.`,
      products: criticalAlerts.map(a => a.productName)
    });
  }

  // Check for trend patterns
  if (reportData.summary) {
    const { trendDistribution } = reportData.summary;
    
    if (trendDistribution.increasing > trendDistribution.decreasing) {
      recommendations.push({
        priority: 'high',
        title: 'Growing Demand Detected',
        description: 'Multiple products show increasing demand trends. Consider adjusting reorder quantities upward.',
        products: reportData.products
          .filter(p => p.forecast.trend === 'increasing')
          .map(p => p.productName)
      });
    }

    if (trendDistribution.decreasing > reportData.products.length * 0.3) {
      recommendations.push({
        priority: 'medium',
        title: 'Declining Demand Alert',
        description: 'Significant portion of products show declining demand. Review inventory levels to avoid overstocking.',
        products: reportData.products
          .filter(p => p.forecast.trend === 'decreasing')
          .map(p => p.productName)
      });
    }
  }

  // Low confidence warnings
  const lowConfidenceProducts = reportData.products.filter(
    p => (p.forecast.confidenceScore || 0) < 0.5
  );
  if (lowConfidenceProducts.length > 0) {
    recommendations.push({
      priority: 'low',
      title: 'Forecast Accuracy Warning',
      description: `${lowConfidenceProducts.length} product(s) have low confidence forecasts. Consider gathering more historical data.`,
      products: lowConfidenceProducts.map(p => p.productName)
    });
  }

  return recommendations;
}

module.exports = router;
