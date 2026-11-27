const { Schema, model } = require('mongoose');

const userSchema = new Schema(
  {
    name: { type: String, trim: true },
    // What the user typed (lower case), shown in the app
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Gmail ignores dots and +tags; this is the canonical form that must be unique
    emailNormalized: { type: String, unique: true, sparse: true },
    passwordHash: { type: String, required: true },

    // Email verification. Accounts created before this feature default to verified.
    isVerified: { type: Boolean, default: true },
    verifyCodeHash: { type: String, default: '' },
    verifyExpiresAt: { type: Date, default: null },
    verifyAttempts: { type: Number, default: 0 },
    verifyLastSentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Unverified sign-ups (fake or mistyped addresses) delete themselves after 24 hours
userSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 24 * 60 * 60, partialFilterExpression: { isVerified: false } }
);

module.exports = model('User', userSchema);
