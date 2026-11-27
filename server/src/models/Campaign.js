const { Schema, model } = require('mongoose');

const campaignSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    sendAt: { type: Date, required: true },
    status: { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
    total: { type: Number, default: 0 },
    batchId: { type: String, default: '', index: true }, // groups Email A, B, C created together
  },
  { timestamps: true }
);

module.exports = model('Campaign', campaignSchema);
