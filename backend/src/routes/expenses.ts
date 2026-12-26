import { Router, Request, Response } from 'express';
import { Expense } from '../database/models';
import logger from '../logger';
import { requireAuth } from '../middleware/auth';
import { toCents } from '../utils/money';

const router = Router();
router.use(requireAuth);

function parseQueryInteger(value: unknown): number | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function dateFilterFor(req: Request): Record<string, Date> | undefined | null {
  const year = parseQueryInteger(req.query.year);
  const month = parseQueryInteger(req.query.month);
  if (year === null || month === null) return null;
  if (year !== undefined && (year < 1900 || year > 2200)) return null;
  if (month !== undefined && (month < 1 || month > 12)) return null;
  if (year === undefined && month === undefined) return undefined;

  const resolvedYear = year ?? new Date().getFullYear();
  const startMonth = month === undefined ? 0 : month - 1;
  return {
    $gte: new Date(Date.UTC(resolvedYear, startMonth, 1)),
    $lt: month === undefined
      ? new Date(Date.UTC(resolvedYear + 1, 0, 1))
      : new Date(Date.UTC(resolvedYear, startMonth + 1, 1))
  };
}

function parseExpenseDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Keep fixed paths before /:id so they are not interpreted as expense IDs.
router.get('/aggregates/monthly', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const dateFilter = dateFilterFor(req);
    if (dateFilter === null) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Year or month is invalid' });
      return;
    }

    const matchStage = { userId, ...(dateFilter ? { date: dateFilter } : {}) };

    const result = await Expense.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' }
          },
          totalCents: {
            $sum: {
              $ifNull: ['$amountCents', { $round: [{ $multiply: ['$amount', 100] }, 0] }]
            }
          },
          count: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: 0,
          month: {
            $concat: [
              { $toString: '$_id.year' },
              '-',
              { $cond: [{ $lt: ['$_id.month', 10] }, { $concat: ['0', { $toString: '$_id.month' }] }, { $toString: '$_id.month' }] }
            ]
          },
          total: { $divide: ['$totalCents', 100] },
          count: 1
        }
      },
      { $sort: { month: 1 } }
    ]);

    logger.debug('Monthly aggregates retrieved', { userId, count: result.length });
    res.status(200).json(result);
  } catch (error) {
    logger.error('Error getting monthly aggregates', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to get monthly aggregates' });
  }
});

// Get category aggregates for a user (MUST be before /:userId/:id route)
router.get('/aggregates/category', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const dateFilter = dateFilterFor(req);
    if (dateFilter === null) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Year or month is invalid' });
      return;
    }

    const matchStage = { userId, ...(dateFilter ? { date: dateFilter } : {}) };

    const result = await Expense.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$category',
          totalCents: {
            $sum: {
              $ifNull: ['$amountCents', { $round: [{ $multiply: ['$amount', 100] }, 0] }]
            }
          },
          count: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: 0,
          category: '$_id',
          total: { $divide: ['$totalCents', 100] },
          count: 1
        }
      }
    ]);

    logger.debug('Category aggregates retrieved', { userId, count: result.length });
    res.status(200).json(result);
  } catch (error) {
    logger.error('Error getting category aggregates', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to get category aggregates' });
  }
});

// Get expense summary (totals, averages, etc.) (MUST be before /:userId/:id route)
router.get('/summary', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const dateFilter = dateFilterFor(req);
    if (dateFilter === null) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Year or month is invalid' });
      return;
    }

    const matchStage = { userId, ...(dateFilter ? { date: dateFilter } : {}) };

    // Get summary with category breakdown
    const [summaryResult, categoryResult] = await Promise.all([
      Expense.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: null,
            totalCents: {
              $sum: {
                $ifNull: ['$amountCents', { $round: [{ $multiply: ['$amount', 100] }, 0] }]
              }
            },
            count: { $sum: 1 },
            averageCents: {
              $avg: {
                $ifNull: ['$amountCents', { $round: [{ $multiply: ['$amount', 100] }, 0] }]
              }
            }
          }
        }
      ]),
      Expense.aggregate([
        { $match: matchStage },
        {
          $group: {
            _id: '$category',
            totalCents: {
              $sum: {
                $ifNull: ['$amountCents', { $round: [{ $multiply: ['$amount', 100] }, 0] }]
              }
            },
            count: { $sum: 1 }
          }
        }
      ])
    ]);

    const summary = summaryResult[0]
      ? {
          total: summaryResult[0].totalCents / 100,
          count: summaryResult[0].count,
          average: summaryResult[0].averageCents / 100
        }
      : { total: 0, count: 0, average: 0 };
    const byCategory = categoryResult.map((cat: { _id: string; totalCents: number; count: number }) => ({
      category: cat._id,
      total: cat.totalCents / 100,
      count: cat.count,
      percentage: summary.total > 0
        ? (cat.totalCents / 100 / summary.total) * 100
        : 0
    }));

    logger.debug('Expense summary retrieved', { userId, total: summary.total, count: summary.count });
    res.status(200).json({
      total: summary.total,
      count: summary.count,
      average: summary.average || 0,
      byCategory
    });
  } catch (error) {
    logger.error('Error getting expense summary', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to get expense summary' });
  }
});

// Get all expenses for the authenticated user
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    logger.debug('Fetching expenses', { userId });
    const userExpenses = await Expense.find({ userId }).sort({ date: -1 });
    logger.info('Expenses fetched', { userId, count: userExpenses.length });
    res.status(200).json(userExpenses);
  } catch (error) {
    logger.error('Failed to fetch expenses', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

// Get expense by id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { id } = req.params;
    logger.debug('Fetching expense by id', { userId, expenseId: id });
    const expense = await Expense.findOne({ _id: id, userId });

    if (!expense) {
      logger.warn('Expense not found', { userId, expenseId: id });
      res.status(404).json({ error: 'Expense not found' });
      return;
    }

    logger.debug('Expense retrieved', { userId, expenseId: id });
    res.status(200).json(expense);
  } catch (error) {
    logger.error('Failed to fetch expense', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to fetch expense' });
  }
});

// Create a new expense
router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { category, details, date, amount } = req.body;
    logger.debug('Creating expense', { userId, category, amount });

    // Validation
    if (!category || !details || !date || amount === undefined) {
      logger.warn('Create expense failed: missing fields', { userId });
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }

    // Validate category
    if (!['Dine', 'Grocery', 'Personal'].includes(category)) {
      res.status(400).json({ error: 'Invalid category. Must be one of: Dine, Grocery, Personal' });
      return;
    }

    // Validate amount
    const amountCents = toCents(amount);
    if (amountCents === null || amountCents <= 0) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Amount must be a positive value with at most two decimal places' });
      return;
    }

    // Validate date format (ISO string)
    const dateObj = parseExpenseDate(date);
    if (!dateObj) {
      res.status(400).json({ error: 'Invalid date format. Use ISO 8601 format (YYYY-MM-DD)' });
      return;
    }

    // Validate details is not empty
    if (typeof details !== 'string' || details.trim().length === 0 || details.trim().length > 200) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Details must be between 1 and 200 characters' });
      return;
    }

    const newExpense = new Expense({
      userId,
      category,
      details,
      date: dateObj,
      amountCents
    });
    await newExpense.save();

    logger.info('Expense created', { userId, expenseId: newExpense._id, category, amount });
    res.status(201).json(newExpense);
  } catch (error) {
    logger.error('Failed to create expense', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to create expense' });
  }
});

// Update an expense
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { id } = req.params;
    const { category, details, date, amount } = req.body;
    logger.debug('Updating expense', { userId, expenseId: id });

    // Validation
    if (!category || !details || !date || amount === undefined) {
      logger.warn('Update expense failed: missing fields', { userId, expenseId: id });
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }

    // Validate category
    if (!['Dine', 'Grocery', 'Personal'].includes(category)) {
      res.status(400).json({ error: 'Invalid category. Must be one of: Dine, Grocery, Personal' });
      return;
    }

    // Validate amount
    const amountCents = toCents(amount);
    if (amountCents === null || amountCents <= 0) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Amount must be a positive value with at most two decimal places' });
      return;
    }

    // Validate date format
    const dateObj = parseExpenseDate(date);
    if (!dateObj) {
      res.status(400).json({ error: 'Invalid date format. Use ISO 8601 format (YYYY-MM-DD)' });
      return;
    }

    // Validate details is not empty
    if (typeof details !== 'string' || details.trim().length === 0 || details.trim().length > 200) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Details must be between 1 and 200 characters' });
      return;
    }

    const updatedExpense = await Expense.findOneAndUpdate(
      { _id: id, userId },
      { category, details, date: dateObj, amountCents },
      { new: true }
    );

    if (!updatedExpense) {
      logger.warn('Update expense failed: not found', { userId, expenseId: id });
      res.status(404).json({ error: 'Expense not found' });
      return;
    }

    logger.info('Expense updated', { userId, expenseId: id });
    res.status(200).json(updatedExpense);
  } catch (error) {
    logger.error('Failed to update expense', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to update expense' });
  }
});

// Delete an expense
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId!;
    const { id } = req.params;
    logger.debug('Deleting expense', { userId, expenseId: id });

    const deletedExpense = await Expense.findOneAndDelete({ _id: id, userId });

    if (!deletedExpense) {
      logger.warn('Delete expense failed: not found', { userId, expenseId: id });
      res.status(404).json({ error: 'Expense not found' });
      return;
    }

    logger.info('Expense deleted', { userId, expenseId: id });
    res.status(200).json({ message: 'Expense deleted successfully' });
  } catch (error) {
    logger.error('Failed to delete expense', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

export default router;
