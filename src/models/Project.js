import mongoose from 'mongoose';
import { PROJECT_PRIORITIES, PROJECT_STATUSES } from '../config/plans.js';

const projectSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: [true, 'Tenant ID is required for project isolation.'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Project title is required.'],
      trim: true,
      minlength: [2, 'Project title must be at least 2 characters.'],
      maxlength: [100, 'Project title cannot exceed 100 characters.'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [600, 'Description cannot exceed 600 characters.'],
      default: '',
    },
    status: {
      type: String,
      enum: {
        values: PROJECT_STATUSES,
        message: 'Status must be planning, in_progress, review, or completed.',
      },
      default: 'planning',
    },
    priority: {
      type: String,
      enum: {
        values: PROJECT_PRIORITIES,
        message: 'Priority must be low, medium, high, or critical.',
      },
      default: 'medium',
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Project owner is required.'],
    },
    dueDate: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

projectSchema.index({ tenantId: 1, status: 1, priority: 1 });
projectSchema.index({ tenantId: 1, createdAt: -1 });

export const Project = mongoose.model('Project', projectSchema);
