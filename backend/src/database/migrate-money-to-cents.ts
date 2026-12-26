import 'dotenv/config';
import mongoose from 'mongoose';
import { Collection } from 'mongodb';
import { toCents } from '../utils/money';

type Document = Record<string, any> & { _id: string };
type PlannedUpdate = { collection: string; id: string; set: Record<string, unknown> };

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/personal_finance_360';
const applyChanges = process.argv.includes('--apply');

function addCents(
  source: Record<string, any>,
  dollarField: string,
  centsField: string,
  set: Record<string, unknown>,
  label: string
): void {
  if (source[centsField] !== undefined) {
    if (!Number.isSafeInteger(source[centsField]) || source[centsField] < 0) {
      throw new Error(`${label}.${centsField} is not a non-negative integer`);
    }
    return;
  }
  if (typeof source[dollarField] !== 'number') return;
  const cents = toCents(source[dollarField]);
  if (cents === null || cents < 0) {
    throw new Error(`${label}.${dollarField} cannot be represented as integer cents`);
  }
  set[centsField] = cents;
}

async function collectUpdates(): Promise<PlannedUpdate[]> {
  const db = mongoose.connection.db;
  if (!db) throw new Error('Database connection is not available');
  const updates: PlannedUpdate[] = [];

  const flatFields: Record<string, Array<[string, string]>> = {
    expenses: [['amount', 'amountCents']],
    investments: [
      ['investedAmount', 'investedAmountCents'],
      ['currentValue', 'currentValueCents']
    ],
    contributionlimits: [['limit', 'limitCents']]
  };

  for (const [collectionName, fields] of Object.entries(flatFields)) {
    const collection = db.collection<Document>(collectionName);
    for await (const document of collection.find({})) {
      const set: Record<string, unknown> = {};
      for (const [dollarField, centsField] of fields) {
        addCents(document, dollarField, centsField, set, `${collectionName}/${String(document._id)}`);
      }
      if (Object.keys(set).length) updates.push({ collection: collectionName, id: String(document._id), set });
    }
  }

  const plans = db.collection<Document>('financialplans');
  for await (const plan of plans.find({})) {
    const set: Record<string, unknown> = {};
    addCents(plan, 'biweeklyIncomeAfterTax', 'biweeklyIncomeAfterTaxCents', set, `financialplans/${String(plan._id)}`);

    const nestedFields: Record<string, Array<[string, string]>> = {
      salaryBreakdown: [['amount', 'amountCents']],
      monthlyInvestments: [['monthlyAmount', 'monthlyAmountCents']],
      etfAllocation: [
        ['monthlyAmount', 'monthlyAmountCents'],
        ['biweeklyAmount', 'biweeklyAmountCents']
      ],
      monthlyExpenses: [['monthlyAmount', 'monthlyAmountCents']]
    };
    for (const [arrayField, fields] of Object.entries(nestedFields)) {
      const items = plan[arrayField];
      if (!Array.isArray(items)) continue;
      const migratedItems = items.map((item, index) => {
        const migrated = { ...item };
        for (const [dollarField, centsField] of fields) {
          addCents(
            item,
            dollarField,
            centsField,
            migrated,
            `financialplans/${String(plan._id)}.${arrayField}[${index}]`
          );
        }
        return migrated;
      });
      if (migratedItems.some((item, index) => fields.some(([, centsField]) =>
        item[centsField] !== items[index][centsField]
      ))) {
        set[arrayField] = migratedItems;
      }
    }
    if (Object.keys(set).length) updates.push({ collection: 'financialplans', id: String(plan._id), set });
  }

  return updates;
}

async function migrate(): Promise<void> {
  if (applyChanges && !process.env.MONGODB_URI) {
    throw new Error('Set MONGODB_URI explicitly before applying the cents migration');
  }

  await mongoose.connect(MONGODB_URI);
  const updates = await collectUpdates();
  const counts = updates.reduce<Record<string, number>>((result, update) => {
    result[update.collection] = (result[update.collection] ?? 0) + 1;
    return result;
  }, {});

  console.log(applyChanges ? 'Cents migration apply mode' : 'Cents migration dry run (no data will be changed)');
  console.log(`Documents requiring updates: ${updates.length}`);
  for (const [collection, count] of Object.entries(counts)) {
    console.log(`  ${collection}: ${count}`);
  }
  console.log('Dollar-denominated legacy fields will be retained for rollback.');

  if (applyChanges) {
    const db = mongoose.connection.db!;
    for (const update of updates) {
      const collection: Collection<Document> = db.collection(update.collection);
      await collection.updateOne(
        { _id: update.id },
        { $set: update.set }
      );
    }
    console.log(`Applied ${updates.length} document updates.`);
  } else {
    console.log('Re-run with --apply and an explicit MONGODB_URI to write the conversion.');
  }
}

migrate()
  .catch(error => {
    console.error('Money migration failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
