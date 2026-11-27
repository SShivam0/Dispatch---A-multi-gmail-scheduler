const { Schema, model } = require('mongoose');

const logSchema = new Schema(
  {
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    to: { type: String, required: true },
    name: { type: String, default: '' },
    status: {
      type: String,
      enum: ['scheduled', 'retrying', 'sent', 'failed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    senderAccountId: { type: Schema.Types.ObjectId, ref: 'SenderAccount', default: null },
    senderEmail: { type: String, default: '' },
    attempts: { type: Number, default: 0 },
    error: { type: String, default: '' },
    messageId: { type: String, default: '' },
    sentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = model('EmailLog', logSchema);
