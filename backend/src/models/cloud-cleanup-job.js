const mongoose = require('mongoose');

const cloudCleanupJobSchema = new mongoose.Schema({
  publicId: { type: String, required: true, trim: true, maxlength: 512 },
  attempts: { type: Number, required: true, min: 0, default: 0 },
  nextAttemptAt: { type: Date, required: true, default: Date.now },
}, {
  timestamps: true,
});

cloudCleanupJobSchema.index({ nextAttemptAt: 1, createdAt: 1 });

module.exports = mongoose.models.CloudCleanupJob ||
  mongoose.model('CloudCleanupJob', cloudCleanupJobSchema);
