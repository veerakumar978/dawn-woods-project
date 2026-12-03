const mongoose = require('mongoose');

const woodMaterialSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
  multiplier: { type: Number, required: true, min: 0.1, max: 20, default: 1.0 },
  durability: { type: String, trim: true, maxlength: 80, default: '25+ Years' },
  termiteResistant: { type: Boolean, default: true },
  stockStatus: { type: String, trim: true, maxlength: 80, default: 'In Stock' },
  isActive: { type: Boolean, default: true },
}, {
  timestamps: true,
  collection: 'marketplace_wood_materials',
  toJSON: {
    transform(_doc, ret) {
      delete ret.__v;
      return ret;
    },
  },
});

module.exports = mongoose.models.WoodMaterial || mongoose.model('WoodMaterial', woodMaterialSchema);
