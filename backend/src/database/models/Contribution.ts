import mongoose, { Schema } from 'mongoose';

export interface IContribution {
  _id: string;
  userId: string;
  accountType: 'RRSP' | 'TFSA' | 'FHSA';
  year: number;
  amountCents: number;
  date: Date;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const contributionSchema = new Schema<IContribution>(
  {
    _id: {
      type: String,
      default: () => `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
    },
    userId: { type: String, required: true, ref: 'User' },
    accountType: { type: String, required: true, enum: ['RRSP', 'TFSA', 'FHSA'] },
    year: { type: Number, required: true, min: 1900, max: 2200 },
    amountCents: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    date: { type: Date, required: true },
    description: { type: String, trim: true, maxlength: 120 }
  },
  { timestamps: true, _id: false }
);

contributionSchema.index({ userId: 1, year: 1, accountType: 1, date: 1 });
contributionSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret: Record<string, any>) => {
    ret.id = ret._id;
    ret.amount = ret.amountCents / 100;
    delete ret.amountCents;
    delete ret.__v;
    return ret;
  }
});

export const Contribution = mongoose.model<IContribution>('Contribution', contributionSchema);
