const Forecast = require('../models/Forecast');
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const aiService = require('./aiService');

class ForecastService {
  async generateForecast(productId, region = 'All', options = {}) {
    const { forecastDays = 30, useAI = true } = options;

    // Get product info
    const product = await Product.findOne({ productId });
    if (!product) {
      throw new Error(`Product not found: ${productId}`);
    }

    // Get historical sales data
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 180); // 6 months of history

    const salesQuery = {
      productId,
      date: { $gte: startDate, $lte: endDate }
    };

    if (region !== 'All') {
      salesQuery.region = region;
    }

    const salesData = await Sale.find(salesQuery)
      .sort({ date: 1 })
      .lean();

    // Aggregate daily sales
    const dailySales = this.aggregateDailySales(salesData);

    // Generate forecast using AI or statistical methods
    let forecastResult;
    
    if (useAI && (process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY)) {
      try {
        forecastResult = await aiService.analyzeSalesTrends(dailySales, product, { forecastDays });
      } catch (error) {
        console.warn('AI forecast failed, falling back to statistical:', error.message);
        forecastResult = aiService.generateStatisticalForecast(dailySales, forecastDays);
      }
    } else {
      forecastResult = aiService.generateStatisticalForecast(dailySales, forecastDays);
    }

    // Calculate summary statistics
    const summary = this.calculateSummary(forecastResult.predictions, forecastResult.analysis);

    // Create forecast record
    const forecast = new Forecast({
      productId: product.productId,
      productName: product.name,
      region,
      forecastPeriod: {
        start: new Date(),
        end: new Date(Date.now() + forecastDays * 24 * 60 * 60 * 1000)
      },
      historicalPeriod: {
        start: startDate,
        end: endDate
      },
      predictions: forecastResult.predictions,
      summary,
      aiAnalysis: {
        provider: process.env.AI_PROVIDER || 'statistical',
        model: process.env.AI_PROVIDER === 'openai' ? 'gpt-4-turbo-preview' : 
               process.env.AI_PROVIDER === 'anthropic' ? 'claude-3-5-sonnet' : 'statistical',
        insights: forecastResult.insights,
        factors: forecastResult.factors || [],
        recommendations: forecastResult.recommendations || []
      },
      status: 'completed'
    });

    // Calculate reorder recommendation
    forecast.checkReorderAlert(
      product.currentStock,
      product.reorderThreshold,
      product.safetyStock
    );

    await forecast.save();
    return forecast;
  }

  aggregateDailySales(salesData) {
    const dailyMap = new Map();

    salesData.forEach(sale => {
      const dateKey = new Date(sale.date).toISOString().split('T')[0];
      
      if (!dailyMap.has(dateKey)) {
        dailyMap.set(dateKey, {
          date: dateKey,
          quantity: 0,
          revenue: 0,
          region: sale.region
        });
      }

      const day = dailyMap.get(dateKey);
      day.quantity += sale.quantity;
      day.revenue += sale.totalAmount;
    });

    return Array.from(dailyMap.values()).sort((a, b) => 
      new Date(a.date) - new Date(b.date)
    );
  }

  calculateSummary(predictions, analysis) {
    if (!predictions || predictions.length === 0) {
      return {
        totalPredictedDemand: 0,
        avgDailyDemand: 0,
        peakDemandDate: new Date(),
        peakDemandValue: 0,
        trendDirection: 'stable',
        seasonalityDetected: false,
        confidenceScore: 0
      };
    }

    const totalPredictedDemand = predictions.reduce((sum, p) => sum + p.predictedDemand, 0);
    const avgDailyDemand = totalPredictedDemand / predictions.length;
    
    const peak = predictions.reduce((max, p) => 
      p.predictedDemand > max.predictedDemand ? p : max
    , predictions[0]);

    return {
      totalPredictedDemand: Math.round(totalPredictedDemand),
      avgDailyDemand: Math.round(avgDailyDemand * 10) / 10,
      peakDemandDate: peak.date,
      peakDemandValue: peak.predictedDemand,
      trendDirection: analysis?.trendDirection || 'stable',
      seasonalityDetected: analysis?.seasonalityDetected || false,
      confidenceScore: analysis?.confidenceScore || 0.5
    };
  }

  async getReorderAlerts(options = {}) {
    const { urgency, limit = 50 } = options;

    const query = {
      'reorderRecommendation.shouldReorder': true,
      status: 'completed'
    };

    if (urgency) {
      query['reorderRecommendation.urgency'] = urgency;
    }

    const alerts = await Forecast.find(query)
      .sort({ 
        'reorderRecommendation.urgency': 1,
        'reorderRecommendation.daysUntilStockout': 1,
        createdAt: -1 
      })
      .limit(limit)
      .lean();

    // Enrich with current product info
    const enrichedAlerts = await Promise.all(
      alerts.map(async (alert) => {
        const product = await Product.findOne({ productId: alert.productId }).lean();
        return {
          ...alert,
          currentStock: product?.currentStock || 0,
          stockStatus: product?.stockStatus || 'unknown'
        };
      })
    );

    // Sort by urgency priority
    const urgencyOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    return enrichedAlerts.sort((a, b) => 
      urgencyOrder[a.reorderRecommendation?.urgency] - urgencyOrder[b.reorderRecommendation?.urgency]
    );
  }

  async getLatestForecast(productId, region = 'All') {
    return Forecast.findOne({ 
      productId, 
      region,
      status: 'completed' 
    })
    .sort({ createdAt: -1 })
    .lean();
  }

  async getAllLatestForecasts(options = {}) {
    const { region, category, limit = 100 } = options;

    // Get all products first
    const productQuery = { isActive: true };
    if (category) productQuery.category = category;

    const products = await Product.find(productQuery).lean();

    // Get latest forecast for each product
    const forecasts = await Promise.all(
      products.map(async (product) => {
        const forecast = await this.getLatestForecast(product.productId, region || 'All');
        if (forecast) {
          return {
            ...forecast,
            product: {
              name: product.name,
              category: product.category,
              currentStock: product.currentStock,
              reorderThreshold: product.reorderThreshold,
              stockStatus: product.stockStatus
            }
          };
        }
        return null;
      })
    );

    return forecasts.filter(f => f !== null).slice(0, limit);
  }
}

module.exports = new ForecastService();
