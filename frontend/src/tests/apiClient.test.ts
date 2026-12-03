import { describe, expect, it, vi } from 'vitest';
import { resolveApiBaseUrl } from '../config/env';
import { ApiClientError, CrowdflowApiClient } from '../services/apiClient';

describe('API configuration and CrowdflowApiClient', () => {
  it('defaults to port 8010 and strictly rejects port 8000', () => {
    expect(resolveApiBaseUrl('http://127.0.0.1:8010/')).toBe('http://127.0.0.1:8010');
    expect(() => resolveApiBaseUrl('http://127.0.0.1:8000')).toThrow(/8000/);
  });

  it('surfaces BACKEND_OFFLINE on network failure', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    const client = new CrowdflowApiClient('http://127.0.0.1:8010');

    await expect(client.getHealth()).rejects.toMatchObject({
      name: 'ApiClientError',
      code: 'BACKEND_OFFLINE',
      isNetworkError: true,
    });
    vi.unstubAllGlobals();
  });

  it('parses structured backend error payloads', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 'INVALID_STATE', message: 'Simulation is paused' },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new CrowdflowApiClient('http://127.0.0.1:8010');

    try {
      await client.stepSimulation('sim-1', 5);
      expect.unreachable('Expected ApiClientError');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      const apiErr = err as ApiClientError;
      expect(apiErr.status).toBe(409);
      expect(apiErr.code).toBe('INVALID_STATE');
      expect(apiErr.message).toContain('Simulation is paused');
    }
    vi.unstubAllGlobals();
  });
});
