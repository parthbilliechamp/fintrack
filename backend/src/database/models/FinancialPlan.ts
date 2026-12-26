import mongoose, { Schema } from 'mongoose';

/**
 * Financial plans are private per-user documents. The legacy global document is
 * intentionally left untouched until its owner is explicitly identified.
 */

export interface ISalaryItem {
  _id: mongoose.Types.ObjectId;
  label: string;
  amount?: number;
  amountCents: number;
}

export interface IInvestmentItem {
  _id: mongoose.Types.ObjectId;
  label: string;
  monthlyAmount?: number;
  monthlyAmountCents: number;
  rowType?: 'category' | 'subcategory' | 'account';
  category?: string;
  subCategory?: string;
  subSubCategory?: string;
  contributionSource?: 'personal' | 'employer' | 'dpsp' | 'member';
  sortOrder?: number;
}

export interface IEtfItem {
  _id: mongoose.Types.ObjectId;
  ticker: string;
  targetPercent: number;
  monthlyAmount?: number;
  monthlyAmountCents: number;
  biweeklyAmount?: number;
  biweeklyAmountCents?: number;
  rowType?: 'group' | 'etf';
  accountCategory?: string;
  accountSubCategory?: string;
  sortOrder?: number;
}

export interface IExpenseItem {
  _id: mongoose.Types.ObjectId;
  label: string;
  monthlyAmount?: number;
  monthlyAmountCents: number;
}

export interface IFinancialPlan {
  _id: string;
  userId: string;
  biweeklyIncomeAfterTax?: number;
  biweeklyIncomeAfterTaxCents: number;
  payPeriodsPerYear: number;
  salaryBreakdown: ISalaryItem[];
  monthlyInvestments: IInvestmentItem[];
  etfAllocation: IEtfItem[];
  monthlyExpenses: IExpenseItem[];
  createdAt: Date;
  updatedAt: Date;
}

const salaryItemSchema = new Schema<ISalaryItem>({
  label: { type: String, required: true, trim: true },
  amount: { type: Number, min: 0 },
  amountCents: { type: Number, min: 0, validate: Number.isSafeInteger }
});

const investmentItemSchema = new Schema<IInvestmentItem>({
  label: { type: String, required: true, trim: true },
  monthlyAmount: { type: Number, min: 0 },
  monthlyAmountCents: { type: Number, min: 0, validate: Number.isSafeInteger },
  rowType: { type: String, enum: ['category', 'subcategory', 'account'], default: 'category' },
  category: { type: String, trim: true },
  subCategory: { type: String, trim: true },
  subSubCategory: { type: String, trim: true },
  contributionSource: { type: String, enum: ['personal', 'employer', 'dpsp', 'member'] },
  sortOrder: { type: Number, default: 0 }
});

const etfItemSchema = new Schema<IEtfItem>({
  ticker: { type: String, required: true, trim: true },
  targetPercent: { type: Number, required: true, min: 0, max: 100 },
  monthlyAmount: { type: Number, min: 0 },
  monthlyAmountCents: { type: Number, min: 0, validate: Number.isSafeInteger },
  biweeklyAmount: { type: Number, min: 0 },
  biweeklyAmountCents: { type: Number, min: 0, validate: Number.isSafeInteger },
  rowType: { type: String, enum: ['group', 'etf'], default: 'etf' },
  accountCategory: { type: String, trim: true },
  accountSubCategory: { type: String, trim: true },
  sortOrder: { type: Number, default: 0 }
});

const expenseItemSchema = new Schema<IExpenseItem>({
  label: { type: String, required: true, trim: true },
  monthlyAmount: { type: Number, min: 0 },
  monthlyAmountCents: { type: Number, min: 0, validate: Number.isSafeInteger }
});

const financialPlanSchema = new Schema<IFinancialPlan>(
  {
    _id: { type: String, default: () => `${Date.now()}-${Math.random().toString(36).slice(2, 11)}` },
    userId: { type: String, required: true, unique: true, ref: 'User' },
    biweeklyIncomeAfterTax: { type: Number, min: 0 },
    biweeklyIncomeAfterTaxCents: { type: Number, min: 0, validate: Number.isSafeInteger },
    payPeriodsPerYear: { type: Number, required: true, min: 1, default: 26 },
    salaryBreakdown: { type: [salaryItemSchema], default: [] },
    monthlyInvestments: { type: [investmentItemSchema], default: [] },
    etfAllocation: { type: [etfItemSchema], default: [] },
    monthlyExpenses: { type: [expenseItemSchema], default: [] }
  },
  {
    timestamps: true,
    _id: false
  }
);

function mapItemIds<T extends { _id?: unknown }>(
  items: T[] | undefined,
  moneyFields: Array<[string, string]> = []
): any[] {
  return (items || []).map(item => {
    const { _id, ...rest } = item as any;
    const mapped = { id: _id?.toString?.() ?? _id, ...rest };
    for (const [amountField, centsField] of moneyFields) {
      if (typeof mapped[centsField] === 'number') {
        mapped[amountField] = mapped[centsField] / 100;
      } else if (typeof mapped[amountField] === 'number') {
        mapped[amountField] = Math.round(mapped[amountField] * 100) / 100;
      } else {
        delete mapped[amountField];
      }
      delete mapped[centsField];
    }
    return mapped;
  });
}

financialPlanSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret: Record<string, any>) => {
    ret.id = ret._id;
    ret.biweeklyIncomeAfterTax =
      (ret.biweeklyIncomeAfterTaxCents ?? Math.round((ret.biweeklyIncomeAfterTax ?? 0) * 100)) / 100;
    delete ret.biweeklyIncomeAfterTaxCents;
    delete ret.__v;
    ret.salaryBreakdown = mapItemIds(ret.salaryBreakdown, [['amount', 'amountCents']]);
    ret.monthlyInvestments = mapItemIds(ret.monthlyInvestments, [['monthlyAmount', 'monthlyAmountCents']]);
    ret.etfAllocation = mapItemIds(ret.etfAllocation, [
      ['monthlyAmount', 'monthlyAmountCents'],
      ['biweeklyAmount', 'biweeklyAmountCents']
    ]);
    ret.monthlyExpenses = mapItemIds(ret.monthlyExpenses, [['monthlyAmount', 'monthlyAmountCents']]);
    return ret;
  }
});

export const FinancialPlan = mongoose.model<IFinancialPlan>('FinancialPlan', financialPlanSchema);
