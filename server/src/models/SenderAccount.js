const { Schema, model } = require('mongoose');

const senderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    gmailAddress: { type: String, required: true, lowercase: true },
    encryptedRefreshToken: { type: String, required: true },
    dailyLimit: { type: Number, default: () => Number(process.env.DEFAULT_DAILY_LIMIT || 400) },
    isActive: { type: Boolean, default: true },
    lastUsedAt: { type: Date, default: null },
    lastError: { type: String, default: '' },
  },
  { timestamps: true }
);

senderSchema.index({ userId: 1, gmailAddress: 1 }, { unique: true });

module.exports = model('SenderAccount', senderSchema);
