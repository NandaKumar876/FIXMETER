import { z } from 'zod';

export class AppError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export function configuration() {
  if (/^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY || '')) {
    throw new AppError('FixMeter supports Stripe test-mode keys only.', 503);
  }
  const provider = z.enum(['demo', 'stripe']).parse(process.env.BILLING_PROVIDER || 'demo');
  const currency = z.string().regex(/^[a-z]{3}$/).parse(process.env.BILLING_CURRENCY || 'inr');
  const unitPrice = z.coerce.number().int().positive().max(100000000).parse(process.env.BILLING_UNIT_PRICE_MINOR || '200');
  const openai = Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL);
  return { provider, currency, unitPrice, openai, demo: process.env.DEMO_MODE !== 'false' };
}

export const now = () => new Date().toISOString();
