import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { USER_ROLES, USER_STATUSES } from '../config/plans.js';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Full name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters.'],
      maxlength: [80, 'Name cannot exceed 80 characters.'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address.'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required.'],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Role must be super_admin, company_admin, or employee.',
      },
      default: 'employee',
    },
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      default: null,
    },
    jobTitle: {
      type: String,
      trim: true,
      maxlength: [60, 'Job title cannot exceed 60 characters.'],
      default: 'Team Member',
    },
    status: {
      type: String,
      enum: {
        values: USER_STATUSES,
        message: 'User status must be active, invited, or disabled.',
      },
      default: 'active',
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Enforce strict multi-tenant boundary invariant at schema validation time
userSchema.pre('validate', function enforceTenantInvariant(next) {
  if (this.role === 'super_admin') {
    this.tenantId = null;
  } else if (!this.tenantId) {
    this.invalidate('tenantId', 'Company users must belong to a valid tenant.');
  }
  next();
});

userSchema.methods.comparePassword = async function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

userSchema.statics.hashPassword = async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, 12);
};

// Compound indexes for tenant-isolated queries
userSchema.index({ tenantId: 1, role: 1, status: 1 });
userSchema.index({ tenantId: 1, createdAt: -1 });

export const User = mongoose.model('User', userSchema);
