const mongoose = require('mongoose');

const saleSchema = new mongoose.Schema({
  productId: {
    type: String,
    required: true,
    index: true
  },
  productName: {
    type: String,
    required: true
  },
  quantity: {
    type: Number,
    required: true,
    min: 1
  },
  unitPrice: {
    type: Number,
    required: true,
    min: 0
  },
  totalAmount: {
    type: Number,
    required: true
  },
  date: {
    type: Date,
    required: true,
    index: true
  },
  region: {
    type: String,
    required: true,
    index: true
  },
  category: {
    type: String,
    required: true,
    index: true
  },
  channel: {
    type: String,
    enum: ['online', 'retail', 'wholesale', 'distributor'],
    default: 'retail'
  },
  customerId: {
    type: String,
    default: null
  }
}, {
  timestamps: true
});

// Compound index for common queries
saleSchema.index({ productId: 1, date: 1 });
saleSchema.index({ region: 1, date: 1 });
saleSchema.index({ category: 1, date: 1 });

// Pre-save hook to calculate total amount
saleSchema.pre('save', function(next) {
  this.totalAmount = this.quantity * this.unitPrice;
  next();
});

// Static method to get sales summary
saleSchema.statics.getSalesSummary = async function(filters = {}) {
  const matchStage = {};
  
  if (filters.startDate) {
    matchStage.date = { $gte: new Date(filters.startDate) };
  }
  if (filters.endDate) {
    matchStage.date = { ...matchStage.date, $lte: new Date(filters.endDate) };
  }
  if (filters.productId) {
    matchStage.productId = filters.productId;
  }
  if (filters.region) {
    matchStage.region = filters.region;
  }
  if (filters.category) {
    matchStage.category = filters.category;
  }

  const summary = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: {
          productId: '$productId',
          productName: '$productName',
          region: '$region'
        },
        totalQuantity: { $sum: '$quantity' },
        totalRevenue: { $sum: '$totalAmount' },
        avgQuantity: { $avg: '$quantity' },
        salesCount: { $sum: 1 },
        minDate: { $min: '$date' },
        maxDate: { $max: '$date' }
      }
    },
    {
      $project: {
        _id: 0,
        productId: '$_id.productId',
        productName: '$_id.productName',
        region: '$_id.region',
        totalQuantity: 1,
        totalRevenue: { $round: ['$totalRevenue', 2] },
        avgQuantity: { $round: ['$avgQuantity', 2] },
        salesCount: 1,
        dateRange: {
          start: '$minDate',
          end: '$maxDate'
        }
      }
    },
    { $sort: { totalRevenue: -1 } }
  ]);

  return summary;
};

// Static method to get time series data
saleSchema.statics.getTimeSeries = async function(productId, granularity = 'daily') {
  const groupBy = {
    daily: {
      year: { $year: '$date' },
      month: { $month: '$date' },
      day: { $dayOfMonth: '$date' }
    },
    weekly: {
      year: { $year: '$date' },
      week: { $week: '$date' }
    },
    monthly: {
      year: { $year: '$date' },
      month: { $month: '$date' }
    }
  };

  const matchStage = productId ? { productId } : {};

  const timeSeries = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: groupBy[granularity] || groupBy.daily,
        totalQuantity: { $sum: '$quantity' },
        totalRevenue: { $sum: '$totalAmount' },
        salesCount: { $sum: 1 }
      }
    },
    { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1, '_id.week': 1 } }
  ]);

  return timeSeries;
};

module.exports = mongoose.model('Sale', saleSchema);
