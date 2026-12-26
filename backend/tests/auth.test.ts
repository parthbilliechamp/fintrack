import mongoose from 'mongoose';
import session from 'express-session';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { Contribution, ContributionLimit, Expense, FinancialPlan, Investment, User } from '../src/database/models';

const SESSION_SECRET = 'test-session-secret-with-at-least-32-characters';
const app = createApp({
  sessionStore: new session.MemoryStore(),
  sessionSecret: SESSION_SECRET,
  corsOrigins: ['http://localhost:4200'],
  cookieSecure: false,
  cookieSameSite: 'lax'
});

let mongoServer: MongoMemoryServer;

async function csrfToken(agent: request.SuperAgentTest): Promise<string> {
  const response = await agent.get('/api/auth/csrf').expect(200);
  return response.body.token as string;
}

describe('authentication routes', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Expense.deleteMany({}),
      Investment.deleteMany({}),
      Contribution.deleteMany({}),
      ContributionLimit.deleteMany({}),
      FinancialPlan.deleteMany({})
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('creates an authenticated session without returning credentials', async () => {
    const agent = request.agent(app);
    const token = await csrfToken(agent);
    const response = await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', token)
      .send({ name: 'Test User', email: 'TEST@example.com', password: 'a-secure-test-password' })
      .expect(201);

    expect(response.body).toMatchObject({ name: 'Test User', email: 'test@example.com' });
    expect(response.body.password).toBeUndefined();
    expect(response.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect((await agent.get('/api/auth/session').expect(200)).body.id).toBe(response.body.id);
  });

  it('requires a CSRF token for state-changing requests', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test User', email: 'test@example.com', password: 'a-secure-test-password' })
      .expect(403);
    expect(await User.countDocuments()).toBe(0);
  });

  it('rejects invalid credentials and reports duplicate registration safely', async () => {
    const agent = request.agent(app);
    const initialToken = await csrfToken(agent);
    await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', initialToken)
      .send({ name: 'Test User', email: 'test@example.com', password: 'a-secure-test-password' })
      .expect(201);

    const secondAgent = request.agent(app);
    const secondToken = await csrfToken(secondAgent);
    await secondAgent
      .post('/api/auth/register')
      .set('X-CSRF-Token', secondToken)
      .send({ name: 'Other User', email: 'TEST@example.com', password: 'another-secure-password' })
      .expect(409);

    const loginToken = await csrfToken(secondAgent);
    await secondAgent
      .post('/api/auth/login')
      .set('X-CSRF-Token', loginToken)
      .send({ email: 'test@example.com', password: 'incorrect-password' })
      .expect(401);
  });

  it('invalidates the session at logout and does not expose user enumeration', async () => {
    const agent = request.agent(app);
    const registerToken = await csrfToken(agent);
    await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', registerToken)
      .send({ name: 'Test User', email: 'test@example.com', password: 'a-secure-test-password' })
      .expect(201);

    const logoutToken = await csrfToken(agent);
    await agent.post('/api/auth/logout').set('X-CSRF-Token', logoutToken).send({}).expect(204);
    await agent.get('/api/auth/session').expect(401);
    await agent.get('/api/auth/users').expect(404);
  });

  it('protects financial APIs and keeps each user’s data and planner separate', async () => {
    await request(app).get('/api/expenses').expect(401);
    await request(app).get('/api/investments').expect(401);
    await request(app).get('/api/financial-plan').expect(401);

    const first = request.agent(app);
    let firstToken = await csrfToken(first);
    await first
      .post('/api/auth/register')
      .set('X-CSRF-Token', firstToken)
      .send({ name: 'First User', email: 'first@example.com', password: 'a-secure-test-password' })
      .expect(201);
    firstToken = await csrfToken(first);

    const createdExpense = await first
      .post('/api/expenses')
      .set('X-CSRF-Token', firstToken)
      .send({ category: 'Dine', details: 'Coffee', date: '2026-12-25', amount: 4.5 })
      .expect(201);
    const createdInvestment = await first
      .post('/api/investments')
      .set('X-CSRF-Token', firstToken)
      .send({
        accountName: 'Test TFSA',
        accountType: 'TFSA',
        investedAmount: 100,
        currentValue: 110
      })
      .expect(201);
    await first.get('/api/financial-plan').expect(200);
    const planResponse = await first
      .post('/api/financial-plan/salaryBreakdown')
      .set('X-CSRF-Token', firstToken)
      .send({ label: 'Pay', amount: 100 })
      .expect(201);
    const rowId = planResponse.body.salaryBreakdown[0].id as string;
    expect(planResponse.body.salaryBreakdown[0].amount).toBe(100);
    const savedPlan = await FinancialPlan.findOne({ userId: (await first.get('/api/auth/session')).body.id });
    expect(savedPlan?.salaryBreakdown[0].get('amountCents')).toBe(10000);

    const second = request.agent(app);
    let secondToken = await csrfToken(second);
    await second
      .post('/api/auth/register')
      .set('X-CSRF-Token', secondToken)
      .send({ name: 'Second User', email: 'second@example.com', password: 'another-secure-password' })
      .expect(201);
    secondToken = await csrfToken(second);

    expect((await second.get('/api/expenses').expect(200)).body).toEqual([]);
    expect((await second.get('/api/investments').expect(200)).body).toEqual([]);
    const secondPlan = await second.get('/api/financial-plan').expect(200);
    expect(secondPlan.body.salaryBreakdown).toEqual([]);
    await second.get(`/api/expenses/${createdExpense.body.id}`).expect(404);
    await second.get(`/api/investments/${createdInvestment.body.id}`).expect(404);
    await second
      .put(`/api/financial-plan/salaryBreakdown/${rowId}`)
      .set('X-CSRF-Token', secondToken)
      .send({ label: 'Stolen', amount: 999 })
      .expect(404);
  });

  it('stores monetary values as cents and derives annual usage only from dated contributions', async () => {
    const agent = request.agent(app);
    const token = await csrfToken(agent);
    await agent
      .post('/api/auth/register')
      .set('X-CSRF-Token', token)
      .send({ name: 'Ledger User', email: 'ledger@example.com', password: 'a-secure-test-password' })
      .expect(201);
    const authenticatedToken = await csrfToken(agent);

    const expense = await agent
      .post('/api/expenses')
      .set('X-CSRF-Token', authenticatedToken)
      .send({ category: 'Grocery', details: 'Groceries', date: '2026-06-01', amount: 12.34 })
      .expect(201);
    expect(expense.body.amount).toBe(12.34);
    expect((await Expense.findById(expense.body.id))?.get('amountCents')).toBe(1234);

    await agent
      .post('/api/expenses')
      .set('X-CSRF-Token', authenticatedToken)
      .send({ category: 'Dine', details: 'Year boundary', date: '2025-12-31', amount: 1.25 })
      .expect(201);
    const priorYearSummary = await agent.get('/api/expenses/summary?year=2025').expect(200);
    expect(priorYearSummary.body.total).toBe(1.25);
    await agent.get('/api/expenses/summary?month=0').expect(400);

    const investment = await agent
      .post('/api/investments')
      .set('X-CSRF-Token', authenticatedToken)
      .send({
        accountName: 'TFSA',
        accountType: 'TFSA',
        investedAmount: 500,
        currentValue: 525,
        yearInvestedAmount: 500
      })
      .expect(201);
    expect(investment.body.yearInvestedAmount).toBeUndefined();
    expect((await Investment.findById(investment.body.id))?.get('investedAmountCents')).toBe(50000);
    expect((await agent.get('/api/investments/limits/status?year=2026').expect(200)).body
      .find((row: { accountType: string }) => row.accountType === 'TFSA').used).toBe(0);

    const limit = await agent
      .post('/api/investments/limits')
      .set('X-CSRF-Token', authenticatedToken)
      .send({ year: 2026, accountType: 'TFSA', limit: 100 })
      .expect(201);
    expect(limit.body.limit).toBe(100);
    expect((await ContributionLimit.findById(limit.body.id))?.limitCents).toBe(10000);

    const contribution = await agent
      .post('/api/investments/contributions')
      .set('X-CSRF-Token', authenticatedToken)
      .send({ accountType: 'TFSA', amount: 125.67, date: '2026-06-02', description: 'Monthly deposit' })
      .expect(201);
    expect(contribution.body).toMatchObject({ amount: 125.67, year: 2026, accountType: 'TFSA' });
    expect((await Contribution.findById(contribution.body.id))?.amountCents).toBe(12567);
    const status = await agent.get('/api/investments/limits/status?year=2026').expect(200);
    expect(status.body.find((row: { accountType: string }) => row.accountType === 'TFSA')).toMatchObject({
      limit: 100,
      used: 125.67,
      remaining: 0,
      overLimit: true
    });

    await agent
      .post('/api/investments/contributions')
      .set('X-CSRF-Token', authenticatedToken)
      .send({ accountType: 'TFSA', amount: 10.001, date: '2026-06-02' })
      .expect(400);
    expect(await Contribution.countDocuments()).toBe(1);
  });
});
