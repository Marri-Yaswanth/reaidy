const mongoose = require('mongoose');

const forecastItemSchema = new mongoose.Schema({
  date: {
    type: Date,
    required: true
  },
  predictedDemand: {
    type: Number,
    required: true
  },
  confidenceLow: {
    type: Number,
    required: true
  },
  confidenceHigh: {
    type: Number,
    required: true
  },
  projectedStock: {
    type: Number
  }
}, { _id: false });

const forecastSchema = new mongoose.Schema({
  productId: {
    type: String,
    required: true,
    index: true
  },
  productName: {
    type: String,
    required: true
  },
  region: {
    type: String,
    default: 'All',
    index: true
  },
  forecastPeriod: {
    start: {
      type: Date,
      required: true
    },
    end: {
      type: Date,
      required: true
    }
  },
  historicalPeriod: {
    start: {
      type: Date,
      required: true
    },
    end: {
      type: Date,
      required: true
    }
  },
  predictions: [forecastItemSchema],
  summary: {
    totalPredictedDemand: Number,
    avgDailyDemand: Number,
    peakDemandDate: Date,
    peakDemandValue: Number,
    trendDirection: {
      type: String,
      enum: ['increasing', 'decreasing', 'stable']
    },
    seasonalityDetected: Boolean,
    confidenceScore: Number
  },
  reorderRecommendation: {
    shouldReorder: {
      type: Boolean,
      default: false
    },
    reorderDate: Date,
    recommendedQuantity: Number,
    urgency: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low'],
      default: 'low'
    },
    daysUntilStockout: Number,
    message: String
  },
  aiAnalysis: {
    provider: {
      type: String,
      enum: ['openai', 'anthropic']
    },
    model: String,
    insights: String,
    factors: [String],
    recommendations: [String]
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed'],
    default: 'pending'
  },
  errorMessage: String
}, {
  timestamps: true
});

// Compound index for efficient queries
forecastSchema.index({ productId: 1, region: 1, createdAt: -1 });

// Method to check if forecast needs reorder alert
forecastSchema.methods.checkReorderAlert = function(currentStock, reorderThreshold, safetyStock) {
  if (!this.predictions || this.predictions.length === 0) return;

  let projectedStock = currentStock;
  let stockoutDate = null;
  let reorderDate = null;

  for (const prediction of this.predictions) {
    projectedStock -= prediction.predictedDemand;
    prediction.projectedStock = Math.max(0, projectedStock);

    if (projectedStock <= 0 && !stockoutDate) {
      stockoutDate = prediction.date;
    }
    if (projectedStock <= reorderThreshold && !reorderDate) {
      reorderDate = prediction.date;
    }
  }

  const daysUntilStockout = stockoutDate 
    ? Math.ceil((new Date(stockoutDate) - new Date()) / (1000 * 60 * 60 * 24))
    : null;

  const shouldReorder = projectedStock <= reorderThreshold || currentStock <= reorderThreshold;
  
  let urgency = 'low';
  if (daysUntilStockout !== null) {
    if (daysUntilStockout <= 7) urgency = 'critical';
    else if (daysUntilStockout <= 14) urgency = 'high';
    else if (daysUntilStockout <= 30) urgency = 'medium';
  } else if (currentStock <= safetyStock) {
    urgency = 'high';
  }

  const totalPredictedDemand = this.summary?.totalPredictedDemand || 0;
  const recommendedQuantity = Math.max(
    totalPredictedDemand - currentStock + safetyStock,
    reorderThreshold * 2
  );

  this.reorderRecommendation = {
    shouldReorder,
    reorderDate: reorderDate || new Date(),
    recommendedQuantity: Math.ceil(recommendedQuantity),
    urgency,
    daysUntilStockout,
    message: this.generateReorderMessage(shouldReorder, urgency, daysUntilStockout, recommendedQuantity)
  };
};

forecastSchema.methods.generateReorderMessage = function(shouldReorder, urgency, daysUntilStockout, recommendedQuantity) {
  if (!shouldReorder) {
    return 'Stock levels are adequate. No immediate reorder required.';
  }

  const urgencyMessages = {
    critical: `⚠️ CRITICAL: Stock will run out in ${daysUntilStockout || 'a few'} days! Immediate reorder of ${Math.ceil(recommendedQuantity)} units required.`,
    high: `🔴 HIGH PRIORITY: Stock levels are low. Reorder ${Math.ceil(recommendedQuantity)} units soon.`,
    medium: `🟡 MEDIUM: Consider reordering ${Math.ceil(recommendedQuantity)} units within the next 2 weeks.`,
    low: `🟢 LOW: Stock is manageable but reorder of ${Math.ceil(recommendedQuantity)} units recommended for safety.`
  };

  return urgencyMessages[urgency] || urgencyMessages.low;
};

module.exports = mongoose.model('Forecast', forecastSchema);
