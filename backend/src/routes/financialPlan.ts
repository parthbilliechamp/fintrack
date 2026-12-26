import { Router, Request, Response } from 'express';
import { FinancialPlan } from '../database/models';
import logger from '../logger';
import { requireAuth } from '../middleware/auth';
import { toCents } from '../utils/money';

const router = Router();
router.use(requireAuth);

type PlanSection = 'salaryBreakdown' | 'monthlyInvestments' | 'etfAllocation' | 'monthlyExpenses';

const VALID_SECTIONS: PlanSection[] = [
  'salaryBreakdown',
  'monthlyInvestments',
  'etfAllocation',
  'monthlyExpenses'
];

interface ValidationResult {
  valid: boolean;
  error?: string;
  data?: Record<string, unknown>;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

const SECTION_VALIDATORS: Record<PlanSection, (body: any) => ValidationResult> = {
  salaryBreakdown: (body) => {
    const { label, amount } = body;
    if (!isNonEmptyString(label)) return { valid: false, error: 'Label is required' };
    const amountCents = toCents(amount);
    if (amountCents === null || amountCents < 0) return { valid: false, error: 'Amount must be non-negative with at most two decimal places' };
    return { valid: true, data: { label: label.trim(), amountCents } };
  },
  monthlyInvestments: (body) => {
    const { label, monthlyAmount, rowType, category, subCategory, subSubCategory, contributionSource, sortOrder } = body;
    if (!isNonEmptyString(label)) return { valid: false, error: 'Label is required' };
    const monthlyAmountCents = toCents(monthlyAmount);
    if (monthlyAmountCents === null || monthlyAmountCents < 0) return { valid: false, error: 'Monthly amount must be non-negative with at most two decimal places' };
    const data: Record<string, unknown> = { label: label.trim(), monthlyAmountCents };
    if (rowType) data.rowType = rowType;
    if (category) data.category = category.trim();
    if (subCategory) data.subCategory = subCategory.trim();
    if (subSubCategory) data.subSubCategory = subSubCategory.trim();
    if (contributionSource) data.contributionSource = contributionSource;
    if (typeof sortOrder === 'number') data.sortOrder = sortOrder;
    return { valid: true, data };
  },
  etfAllocation: (body) => {
    const { ticker, targetPercent, monthlyAmount, biweeklyAmount, rowType, accountCategory, accountSubCategory, sortOrder } = body;
    if (!isNonEmptyString(ticker)) return { valid: false, error: 'Ticker is required' };
    if (typeof targetPercent !== 'number' || isNaN(targetPercent) || targetPercent < 0 || targetPercent > 100) {
      return { valid: false, error: 'Target percent must be between 0 and 100' };
    }
    const resolvedBiweeklyCents = biweeklyAmount === undefined ? undefined : toCents(biweeklyAmount);
    const resolvedMonthlyCents = monthlyAmount === undefined
      ? resolvedBiweeklyCents === undefined || resolvedBiweeklyCents === null
        ? null
        : resolvedBiweeklyCents * 2
      : toCents(monthlyAmount);
    if (resolvedMonthlyCents === null || resolvedMonthlyCents < 0 ||
        (biweeklyAmount !== undefined && (resolvedBiweeklyCents == null || resolvedBiweeklyCents < 0))) {
      return { valid: false, error: 'ETF amounts must be non-negative with at most two decimal places' };
    }
    const data: Record<string, unknown> = {
      ticker: ticker.trim(),
      targetPercent,
      monthlyAmountCents: resolvedMonthlyCents,
      biweeklyAmountCents: resolvedBiweeklyCents ?? Math.round(resolvedMonthlyCents / 2)
    };
    if (rowType) data.rowType = rowType;
    if (accountCategory) data.accountCategory = accountCategory.trim();
    if (accountSubCategory) data.accountSubCategory = accountSubCategory.trim();
    if (typeof sortOrder === 'number') data.sortOrder = sortOrder;
    return { valid: true, data };
  },
  monthlyExpenses: (body) => {
    const { label, monthlyAmount } = body;
    if (!isNonEmptyString(label)) return { valid: false, error: 'Label is required' };
    const monthlyAmountCents = toCents(monthlyAmount);
    if (monthlyAmountCents === null || monthlyAmountCents < 0) return { valid: false, error: 'Monthly amount must be non-negative with at most two decimal places' };
    return { valid: true, data: { label: label.trim(), monthlyAmountCents } };
  }
};

function isValidSection(section: string): section is PlanSection {
  return (VALID_SECTIONS as string[]).includes(section);
}

async function getOrCreatePlan(userId: string) {
  try {
    return await FinancialPlan.findOneAndUpdate(
      { userId },
      {
        $setOnInsert: {
          userId,
          biweeklyIncomeAfterTaxCents: 0,
          payPeriodsPerYear: 26,
          salaryBreakdown: [],
          monthlyInvestments: [],
          etfAllocation: [],
          monthlyExpenses: []
        }
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    return FinancialPlan.findOne({ userId });
  }
}

router.get('/', async (req: Request, res: Response) => {
  try {
    const plan = await getOrCreatePlan(req.session.userId!);
    if (!plan) throw new Error('Unable to create financial plan');
    res.status(200).json(plan);
  } catch (error) {
    logger.error('Failed to fetch financial plan', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to fetch financial plan' });
  }
});

// Update top-level settings (currently biweekly income after tax)
router.put('/settings', async (req: Request, res: Response) => {
  try {
    const { biweeklyIncomeAfterTax } = req.body;

    const biweeklyIncomeAfterTaxCents = toCents(biweeklyIncomeAfterTax);
    if (biweeklyIncomeAfterTaxCents === null || biweeklyIncomeAfterTaxCents < 0) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Biweekly income must be non-negative with at most two decimal places' });
      return;
    }

    const userId = req.session.userId!;
    await getOrCreatePlan(userId);
    const plan = await FinancialPlan.findOneAndUpdate(
      { userId },
      { biweeklyIncomeAfterTaxCents },
      { new: true, runValidators: true }
    );

    if (!plan) {
      res.status(404).json({ error: 'Financial plan not found' });
      return;
    }

    logger.info('Financial plan settings updated', { biweeklyIncomeAfterTaxCents });
    res.status(200).json(plan);
  } catch (error) {
    logger.error('Failed to update financial plan settings', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to update financial plan settings' });
  }
});

// Add a new row to a section
router.post('/:section', async (req: Request, res: Response) => {
  try {
    const { section } = req.params;

    if (!isValidSection(section)) {
      res.status(400).json({ error: `Invalid section. Must be one of: ${VALID_SECTIONS.join(', ')}` });
      return;
    }

    const result = SECTION_VALIDATORS[section](req.body);
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }

    const userId = req.session.userId!;
    await getOrCreatePlan(userId);
    const plan = await FinancialPlan.findOneAndUpdate(
      { userId },
      { $push: { [section]: result.data } },
      { new: true, runValidators: true }
    );

    if (!plan) {
      res.status(404).json({ error: 'Financial plan not found' });
      return;
    }

    logger.info('Financial plan row added', { section });
    res.status(201).json(plan);
  } catch (error) {
    logger.error('Failed to add financial plan row', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to add row' });
  }
});

// Update an existing row within a section
router.put('/:section/:itemId', async (req: Request, res: Response) => {
  try {
    const { section, itemId } = req.params;

    if (!isValidSection(section)) {
      res.status(400).json({ error: `Invalid section. Must be one of: ${VALID_SECTIONS.join(', ')}` });
      return;
    }

    const result = SECTION_VALIDATORS[section](req.body);
    if (!result.valid) {
      res.status(400).json({ error: result.error });
      return;
    }

    const setFields = Object.entries(result.data!).reduce((acc: Record<string, unknown>, [key, value]) => {
      acc[`${section}.$.${key}`] = value;
      return acc;
    }, {});

    const userId = req.session.userId!;
    const plan = await FinancialPlan.findOneAndUpdate(
      { userId, [`${section}._id`]: itemId },
      { $set: setFields },
      { new: true, runValidators: true }
    );

    if (!plan) {
      res.status(404).json({ error: 'Row not found' });
      return;
    }

    logger.info('Financial plan row updated', { section, itemId });
    res.status(200).json(plan);
  } catch (error) {
    logger.error('Failed to update financial plan row', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to update row' });
  }
});

// Delete a row within a section
router.delete('/:section/:itemId', async (req: Request, res: Response) => {
  try {
    const { section, itemId } = req.params;

    if (!isValidSection(section)) {
      res.status(400).json({ error: `Invalid section. Must be one of: ${VALID_SECTIONS.join(', ')}` });
      return;
    }

    const userId = req.session.userId!;
    const plan = await FinancialPlan.findOneAndUpdate(
      { userId },
      { $pull: { [section]: { _id: itemId } } },
      { new: true }
    );

    if (!plan) {
      res.status(404).json({ error: 'Financial plan not found' });
      return;
    }

    logger.info('Financial plan row deleted', { section, itemId });
    res.status(200).json(plan);
  } catch (error) {
    logger.error('Failed to delete financial plan row', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to delete row' });
  }
});

export default router;
