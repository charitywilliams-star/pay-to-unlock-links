import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from './server.js';

describe('Gate API baseline', () => {
  it('reports health and marks missing external configuration', async () => {
    const response = await request(app).get('/api/v1/health').expect(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.configuration.supabase).toBe(Boolean(
      process.env.SUPABASE_URL &&
      (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY),
    ));
    expect(response.body.gatePaymentsContract).toBeNull();
    expect(response.body.configuration.mode).toBe('polygon-amoy');
  });

  it('requires authentication for creator-owned links', async () => {
    const response = await request(app).get('/api/v1/links').expect(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
    expect(response.body.error.requestId).toBeTruthy();
  });

  it('keeps GatePayments transactions disabled when no deployment address is configured', async () => {
    if (process.env.GATEPAYMENTS_CONTRACT_ADDRESS || process.env.LOCAL_GATEPAYMENTS_CONTRACT_ADDRESS) return;
    const response = await request(app).get('/api/v1/chain/readiness').expect(200);
    expect(response.body.paymentReady).toBe(false);
    expect(response.body.blockers).toContain(`A valid ${response.body.mode === 'local' ? 'local GatePayments' : 'GatePayments'} contract address is not configured.`);
  });
});