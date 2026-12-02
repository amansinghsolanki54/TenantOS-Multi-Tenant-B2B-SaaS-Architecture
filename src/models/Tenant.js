import mongoose from 'mongoose';
import { PLAN_CATALOG, PLAN_IDS, TENANT_STATUSES } from '../config/plans.js';

const tenantSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Company name is required.'],
      trim: true,
      minlength: [2, 'Company name must be at least 2 characters.'],
      maxlength: [80, 'Company name cannot exceed 80 characters.'],
    },
    slug: {
      type: String,
      required: [true, 'Company slug is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens.'],
      minlength: [2, 'Slug must be at least 2 characters.'],
      maxlength: [50, 'Slug cannot exceed 50 characters.'],
    },
    industry: {
      type: String,
      trim: true,
      maxlength: [60, 'Industry cannot exceed 60 characters.'],
      default: 'Technology',
    },
    plan: {
      type: String,
      enum: {
        values: PLAN_IDS,
        message: 'Plan must be starter, growth, or enterprise.',
      },
      default: 'starter',
    },
    status: {
      type: String,
      enum: {
        values: TENANT_STATUSES,
        message: 'Status must be active, trial, or suspended.',
      },
      default: 'active',
    },
    maxUsers: {
      type: Number,
      min: [1, 'maxUsers must be at least 1.'],
      max: [10000, 'maxUsers cannot exceed 10000.'],
      default() {
        return PLAN_CATALOG[this.plan]?.maxUsers ?? 10;
      },
    },
    settings: {
      timezone: {
        type: String,
        trim: true,
        maxlength: [60, 'Timezone cannot exceed 60 characters.'],
        default: 'UTC',
      },
      supportEmail: {
        type: String,
        trim: true,
        lowercase: true,
        match: [/^\S+@\S+\.\S+$/, 'Please enter a valid support email address.'],
        default: 'support@tenantos.local',
      },
      brandColor: {
        type: String,
        trim: true,
        match: [/^#[0-9a-fA-F]{6}$/, 'Brand color must be a valid hex code (e.g. #4f46e5).'],
        default: '#4f46e5',
      },
      allowEmployeeProjectCreate: {
        type: Boolean,
        default: true,
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

tenantSchema.index({ status: 1, plan: 1 });
tenantSchema.index({ name: 'text', slug: 'text', industry: 'text' });

export const Tenant = mongoose.model('Tenant', tenantSchema);
