import { Router, Request, Response } from 'express';
import { Contribution, Investment, ContributionLimit } from '../database/models';
import logger from '../logger';
import { requireAuth } from '../middleware/auth';
import { toCents } from '../utils/money';

const router = Router();
router.use(requireAuth);

function validateInvestmentAmounts(
  investedAmount: unknown,
  currentValue: unknown
): string | null {
  const investedCents = toCents(investedAmount);
  const currentCents = toCents(currentValue);
  if (investedCents === null || investedCents < 0) {
    return 'Total invested amount must be a non-negative number';
  }
  if (currentCents === null || currentCents < 0) {
    return 'Current value must be a non-negative number';
  }
  return null;
}

// ============ INVESTMENT ACCOUNT ENDPOINTS ============

// Get all investments for a user
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    logger.debug('Fetching investments', { userId });
    const userInvestments = await Investment.find({ userId });
    logger.info('Investments fetched', { userId, count: userInvestments.length });
    res.status(200).json(userInvestments);
  } catch (error) {
    logger.error('Failed to fetch investments', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to fetch investments' });
  }
});

// Get overall investment summary
// NOTE: must be registered before '/:userId/:id' so 'summary' is not matched as an investment id
router.get('/summary', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;

    const [summaryResult, byAccountTypeResult] = await Promise.all([
      Investment.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            totalInvestedCents: {
              $sum: { $ifNull: ['$investedAmountCents', { $round: [{ $multiply: ['$investedAmount', 100] }, 0] }] }
            },
            totalValueCents: {
              $sum: { $ifNull: ['$currentValueCents', { $round: [{ $multiply: ['$currentValue', 100] }, 0] }] }
            },
            count: { $sum: 1 }
          }
        }
      ]),
      Investment.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: '$accountType',
            investedCents: {
              $sum: { $ifNull: ['$investedAmountCents', { $round: [{ $multiply: ['$investedAmount', 100] }, 0] }] }
            },
            valueCents: {
              $sum: { $ifNull: ['$currentValueCents', { $round: [{ $multiply: ['$currentValue', 100] }, 0] }] }
            }
          }
        }
      ])
    ]);

    const totalInvested = (summaryResult[0]?.totalInvestedCents ?? 0) / 100;
    const totalValue = (summaryResult[0]?.totalValueCents ?? 0) / 100;
    const count = summaryResult[0]?.count ?? 0;
    const growth = totalValue - totalInvested;
    const growthPercentage = totalInvested > 0 ? (growth / totalInvested) * 100 : 0;

    const byAccountType: { [key: string]: { invested: number; value: number } } = {};
    byAccountTypeResult.forEach((item: { _id: string; investedCents: number; valueCents: number }) => {
      byAccountType[item._id] = { invested: item.investedCents / 100, value: item.valueCents / 100 };
    });

    logger.debug('Investment summary retrieved', { userId, totalInvested, totalValue, count });
    res.status(200).json({
      totalInvested,
      totalValue,
      count,
      growth,
      growthPercentage,
      byAccountType
    });
  } catch (error) {
    logger.error('Failed to get investment summary', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to get investment summary' });
  }
});

router.get('/contributions', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const yearParam = req.query.year;
    let year: number | undefined;
    if (yearParam !== undefined) {
      if (typeof yearParam !== 'string' || !/^\d{4}$/.test(yearParam)) {
        res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Year must be a valid calendar year' });
        return;
      }
      year = Number(yearParam);
      if (year < 1900 || year > 2200) {
        res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Year must be between 1900 and 2200' });
        return;
      }
    }

    const contributions = await Contribution.find({ userId, ...(year === undefined ? {} : { year }) })
      .sort({ date: -1, createdAt: -1 });
    res.status(200).json(contributions);
  } catch (error) {
    logger.error('Failed to fetch contributions', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to fetch contributions' });
  }
});

router.post('/contributions', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { accountType, amount, date, description } = req.body;
    const amountCents = toCents(amount);
    if (!['RRSP', 'TFSA', 'FHSA'].includes(accountType)) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Account type must be RRSP, TFSA, or FHSA' });
      return;
    }
    if (amountCents === null || amountCents <= 0) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Amount must be positive with at most two decimal places' });
      return;
    }
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Date must use YYYY-MM-DD format' });
      return;
    }
    const contributionDate = new Date(`${date}T00:00:00.000Z`);
    if (Number.isNaN(contributionDate.getTime()) || contributionDate.toISOString().slice(0, 10) !== date) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Date is invalid' });
      return;
    }
    if (description !== undefined && (typeof description !== 'string' || description.trim().length > 120)) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Description must be 120 characters or fewer' });
      return;
    }

    const contribution = await Contribution.create({
      userId,
      accountType,
      year: contributionDate.getUTCFullYear(),
      amountCents,
      date: contributionDate,
      ...(description?.trim() ? { description: description.trim() } : {})
    });
    res.status(201).json(contribution);
  } catch (error) {
    logger.error('Failed to create contribution', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to create contribution' });
  }
});

// Get investment by id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { id } = req.params;
    logger.debug('Fetching investment by id', { userId, investmentId: id });
    const investment = await Investment.findOne({ _id: id, userId });

    if (!investment) {
      logger.warn('Investment not found', { userId, investmentId: id });
      res.status(404).json({ error: 'Investment not found' });
      return;
    }

    logger.debug('Investment retrieved', { userId, investmentId: id });
    res.status(200).json(investment);
  } catch (error) {
    logger.error('Failed to fetch investment', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to fetch investment' });
  }
});

// Create a new investment
router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { accountName, accountType, investedAmount, currentValue } = req.body;
    logger.debug('Creating investment', { userId, accountType, accountName });

    // Validation
    if (!accountName || !accountType || investedAmount === undefined || currentValue === undefined) {
      logger.warn('Create investment failed: missing fields', { userId });
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }

    const investedAmountCents = toCents(investedAmount);
    const currentValueCents = toCents(currentValue);
    const amountError = validateInvestmentAmounts(investedAmount, currentValue);
    if (amountError) {
      res.status(400).json({ error: amountError });
      return;
    }
    if (investedAmountCents === null || currentValueCents === null) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Amounts must have at most two decimal places' });
      return;
    }

    // Validate account type
    if (!['RRSP', 'TFSA', 'FHSA', 'Savings'].includes(accountType)) {
      res.status(400).json({ error: 'Invalid account type. Must be one of: RRSP, TFSA, FHSA, Savings' });
      return;
    }

    // Validate account name is not empty
    if (typeof accountName !== 'string' || accountName.trim().length === 0) {
      res.status(400).json({ error: 'Account name cannot be empty' });
      return;
    }

    const newInvestment = new Investment({
      userId,
      accountName: accountName.trim(),
      accountType,
      investedAmountCents,
      currentValueCents
    });
    await newInvestment.save();

    logger.info('Investment created', { userId, investmentId: newInvestment._id, accountType });
    res.status(201).json(newInvestment);
  } catch (error) {
    logger.error('Failed to create investment', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to create investment' });
  }
});

// Update an investment
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { id } = req.params;
    const { accountName, accountType, investedAmount, currentValue } = req.body;
    logger.debug('Updating investment', { userId, investmentId: id });

    // Validation
    const VALID_ACCOUNT_TYPES = ['RRSP', 'TFSA', 'FHSA'];
    if (!accountName || !accountType || investedAmount === undefined || currentValue === undefined) {
      logger.warn('Update investment failed: missing fields', { userId, investmentId: id });
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }
    if (!VALID_ACCOUNT_TYPES.includes(accountType)) {
      res.status(400).json({ error: `Invalid accountType. Must be one of: ${VALID_ACCOUNT_TYPES.join(', ')}` });
      return;
    }
    if (typeof accountName !== 'string' || accountName.trim() === '') {
      res.status(400).json({ error: 'Account name must be a non-empty string' });
      return;
    }

    const amountError = validateInvestmentAmounts(investedAmount, currentValue);
    if (amountError) {
      res.status(400).json({ error: amountError });
      return;
    }
    const investedAmountCents = toCents(investedAmount);
    const currentValueCents = toCents(currentValue);
    if (investedAmountCents === null || currentValueCents === null) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Amounts must have at most two decimal places' });
      return;
    }

    const updatedInvestment = await Investment.findOneAndUpdate(
      { _id: id, userId },
      {
        accountName: accountName.trim(),
        accountType,
        investedAmountCents,
        currentValueCents
      },
      { new: true }
    );

    if (!updatedInvestment) {
      res.status(404).json({ error: 'Investment not found' });
      return;
    }

    logger.info('Investment updated', { userId, investmentId: id });
    res.status(200).json(updatedInvestment);
  } catch (error) {
    logger.error('Failed to update investment', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to update investment' });
  }
});

// Delete an investment
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { id } = req.params;
    logger.debug('Deleting investment', { userId, investmentId: id });

    const deletedInvestment = await Investment.findOneAndDelete({ _id: id, userId });

    if (!deletedInvestment) {
      logger.warn('Delete investment failed: not found', { userId, investmentId: id });
      res.status(404).json({ error: 'Investment not found' });
      return;
    }

    logger.info('Investment deleted', { userId, investmentId: id });
    res.status(200).json({ message: 'Investment deleted successfully' });
  } catch (error) {
    logger.error('Failed to delete investment', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to delete investment' });
  }
});

// ============ CONTRIBUTION LIMITS ENDPOINTS ============

// Get contribution limits for a user
router.get('/limits/all', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    logger.debug('Fetching contribution limits', { userId });
    const userLimits = await ContributionLimit.find({ userId });
    logger.info('Contribution limits fetched', { userId, count: userLimits.length });
    res.status(200).json(userLimits);
  } catch (error) {
    logger.error('Failed to fetch contribution limits', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to fetch contribution limits' });
  }
});

// Create contribution limit
router.post('/limits', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { year, accountType, limit } = req.body;

    // Validation
    const VALID_ACCOUNT_TYPES = ['RRSP', 'TFSA', 'FHSA'];
    if (!year || !accountType || limit === undefined) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }
    if (!VALID_ACCOUNT_TYPES.includes(accountType)) {
      res.status(400).json({ error: `Invalid accountType. Must be one of: ${VALID_ACCOUNT_TYPES.join(', ')}` });
      return;
    }
    if (typeof year !== 'number' || year < 2000 || year > 2100) {
      res.status(400).json({ error: 'Year must be a valid number between 2000 and 2100' });
      return;
    }
    const limitCents = toCents(limit);
    if (limitCents === null || limitCents < 0) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Limit must be non-negative with at most two decimal places' });
      return;
    }

    const newLimit = new ContributionLimit({
      userId,
      year,
      accountType,
      limitCents
    });
    await newLimit.save();

    logger.info('Contribution limit created', { userId, limitId: newLimit._id, year, accountType });
    res.status(201).json(newLimit);
  } catch (error: any) {
    // Handle duplicate key error
    if (error.code === 11000) {
      res.status(409).json({ error: 'Contribution limit for this year and account type already exists' });
      return;
    }
    logger.error('Failed to create contribution limit', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to create contribution limit' });
  }
});

// Update contribution limit
router.put('/limits/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { id } = req.params;
    const { year, accountType, limit } = req.body;

    // Validation
    const VALID_ACCOUNT_TYPES = ['RRSP', 'TFSA', 'FHSA', 'Savings'];
    if (!year || !accountType || limit === undefined) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }
    if (!VALID_ACCOUNT_TYPES.includes(accountType)) {
      res.status(400).json({ error: `Invalid accountType. Must be one of: ${VALID_ACCOUNT_TYPES.join(', ')}` });
      return;
    }
    if (typeof year !== 'number' || year < 2000 || year > 2100) {
      res.status(400).json({ error: 'Year must be a valid number between 2000 and 2100' });
      return;
    }
    const limitCents = toCents(limit);
    if (limitCents === null || limitCents < 0) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Limit must be non-negative with at most two decimal places' });
      return;
    }

    const updatedLimit = await ContributionLimit.findOneAndUpdate(
      { _id: id, userId },
      { year, accountType, limitCents },
      { new: true }
    );

    if (!updatedLimit) {
      res.status(404).json({ error: 'Contribution limit not found' });
      return;
    }

    logger.info('Contribution limit updated', { userId, limitId: id });
    res.status(200).json(updatedLimit);
  } catch (error) {
    logger.error('Failed to update contribution limit', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to update contribution limit' });
  }
});

// Delete contribution limit
router.delete('/limits/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { id } = req.params;
    logger.debug('Deleting contribution limit', { userId, limitId: id });

    const deletedLimit = await ContributionLimit.findOneAndDelete({ _id: id, userId });

    if (!deletedLimit) {
      logger.warn('Delete contribution limit failed: not found', { userId, limitId: id });
      res.status(404).json({ error: 'Contribution limit not found' });
      return;
    }

    logger.info('Contribution limit deleted', { userId, limitId: id });
    res.status(200).json({ message: 'Contribution limit deleted successfully' });
  } catch (error) {
    logger.error('Failed to delete contribution limit', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to delete contribution limit' });
  }
});

// ============ CONTRIBUTION STATUS ENDPOINTS ============

// Get contribution status from dated contribution records only.
router.get('/limits/status', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const yearParam = req.query.year;
    const year = yearParam === undefined
      ? new Date().getFullYear()
      : typeof yearParam === 'string' && /^\d{4}$/.test(yearParam) ? Number(yearParam) : NaN;

    // Validate year
    if (isNaN(year) || year < 2000 || year > 2100) {
      res.status(400).json({ error: 'Invalid year parameter' });
      return;
    }

    // Define all account types that have contribution limits
    const accountTypesWithLimits = ['RRSP', 'TFSA', 'FHSA'];

    const [yearLimits, contributionsByType] = await Promise.all([
      ContributionLimit.find({ userId, year }).lean(),
      Contribution.aggregate([
        { $match: { userId, year } },
        { $group: { _id: '$accountType', usedCents: { $sum: '$amountCents' } } }
      ])
    ]);

    const result = accountTypesWithLimits.map(accountType => {
      const existingLimit = yearLimits.find(l => l.accountType === accountType);
      const limitCents = existingLimit
        ? existingLimit.limitCents ?? toCents(existingLimit.limit ?? 0) ?? 0
        : 0;
      const usedCents = contributionsByType.find(item => item._id === accountType)?.usedCents ?? 0;
      const limit = limitCents / 100;
      const used = usedCents / 100;

      return {
        accountType,
        limit,
        used,
        remaining: Math.max(0, limit - used),
        overLimit: limit > 0 && used > limit
      };
    });

    logger.debug('Contribution status retrieved', { userId, year, accountTypes: result.length });
    res.status(200).json(result);
  } catch (error) {
    logger.error('Failed to fetch contribution status', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to fetch contribution status' });
  }
});

// Get investment summary by account type
router.get('/aggregates/by-account-type', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;

    const result = await Investment.aggregate([
      { $match: { userId } },
      {
        $group: {
          _id: '$accountType',
          totalInvestedCents: {
            $sum: { $ifNull: ['$investedAmountCents', { $round: [{ $multiply: ['$investedAmount', 100] }, 0] }] }
          },
          totalValueCents: {
            $sum: { $ifNull: ['$currentValueCents', { $round: [{ $multiply: ['$currentValue', 100] }, 0] }] }
          },
          count: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: 0,
          accountType: '$_id',
          totalInvested: { $divide: ['$totalInvestedCents', 100] },
          totalValue: { $divide: ['$totalValueCents', 100] },
          count: 1,
          growth: { $divide: [{ $subtract: ['$totalValueCents', '$totalInvestedCents'] }, 100] },
          growthPercentage: {
            $cond: [
              { $eq: ['$totalInvestedCents', 0] },
              0,
              { $multiply: [{ $divide: [{ $subtract: ['$totalValueCents', '$totalInvestedCents'] }, '$totalInvestedCents'] }, 100] }
            ]
          }
        }
      }
    ]);

    logger.debug('Investment aggregates by account type retrieved', { userId, count: result.length });
    res.status(200).json(result);
  } catch (error) {
    logger.error('Failed to get investment aggregates by account type', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to get investment aggregates' });
  }
});


export default router;
