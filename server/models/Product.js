const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  productId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  name: {
    type: String,
    required: true
  },
  category: {
    type: String,
    required: true,
    index: true
  },
  description: {
    type: String,
    default: ''
  },
  unitPrice: {
    type: Number,
    required: true,
    min: 0
  },
  currentStock: {
    type: Number,
    default: 0,
    min: 0
  },
  reorderThreshold: {
    type: Number,
    default: 100,
    min: 0
  },
  safetyStock: {
    type: Number,
    default: 50,
    min: 0
  },
  leadTimeDays: {
    type: Number,
    default: 7,
    min: 1
  },
  supplier: {
    name: String,
    contactEmail: String,
    contactPhone: String
  },
  regions: [{
    type: String
  }],
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Virtual for stock status
productSchema.virtual('stockStatus').get(function() {
  if (this.currentStock <= 0) return 'out_of_stock';
  if (this.currentStock <= this.safetyStock) return 'critical';
  if (this.currentStock <= this.reorderThreshold) return 'low';
  return 'adequate';
});

// Ensure virtuals are included in JSON
productSchema.set('toJSON', { virtuals: true });
productSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Product', productSchema);
