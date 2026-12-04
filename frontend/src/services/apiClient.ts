import { API_BASE_URL } from '../config/env';
import type {
  BlockPathwayPayload,
  ConfigureIntelligencePayload,
  CreateSimulationPayload,
  DeleteSimulationResponse,
  EvacuationReport,
  HealthResponse,
  IntelligenceSnapshot,
  SimulationResults,
  SimulationSessionSummary,
  SimulationStateSnapshot,
  TriggerEmergencyPayload,
  VenueDetailResponse,
  VenueListResponse,
  VenueTemplateName,
} from '../types/api';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly isNetworkError: boolean;
  readonly details?: unknown;

  constructor(
    message: string,
    options: { status: number; code: string; isNetworkError?: boolean; details?: unknown },
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = options.status;
    this.code = options.code;
    this.isNetworkError = options.isNetworkError ?? false;
    this.details = options.details;
  }
}

function parseErrorPayload(status: number, body: unknown): { code: string; message: string; details?: unknown } {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    if (record.error && typeof record.error === 'object') {
      const errObj = record.error as Record<string, unknown>;
      return {
        code: typeof errObj.code === 'string' ? errObj.code : `HTTP_${status}`,
        message: typeof errObj.message === 'string' ? errObj.message : `Request failed (${status})`,
        details: errObj.details,
      };
    }
    if (Array.isArray(record.detail)) {
      const messages = record.detail
        .map((item) => {
          if (item && typeof item === 'object') {
            const d = item as Record<string, unknown>;
            const loc = Array.isArray(d.loc) ? d.loc.join('.') : '';
            const msg = typeof d.msg === 'string' ? d.msg : 'Validation error';
            return loc ? `${loc}: ${msg}` : msg;
          }
          return String(item);
        })
        .join('; ');
      return {
        code: 'VALIDATION_ERROR',
        message: messages || `Validation failed (${status})`,
        details: record.detail,
      };
    }
    if (typeof record.detail === 'string') {
      return { code: `HTTP_${status}`, message: record.detail };
    }
  }
  return { code: `HTTP_${status}`, message: `Request failed with status ${status}` };
}

export class CrowdflowApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
          ...init?.headers,
        },
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? `Backend unreachable at ${this.baseUrl} (${err.message})`
          : `Backend unreachable at ${this.baseUrl}`;
      throw new ApiClientError(message, {
        status: 0,
        code: 'BACKEND_OFFLINE',
        isNetworkError: true,
      });
    }

    let parsedBody: unknown = null;
    const text = await response.text();
    if (text) {
      try {
        parsedBody = JSON.parse(text);
      } catch {
        parsedBody = text;
      }
    }

    if (!response.ok) {
      const parsed = parseErrorPayload(response.status, parsedBody);
      throw new ApiClientError(parsed.message, {
        status: response.status,
        code: parsed.code,
        details: parsed.details,
      });
    }

    return parsedBody as T;
  }

  getHealth(): Promise<HealthResponse> {
    return this.request<HealthResponse>('/health');
  }

  listVenues(): Promise<VenueListResponse> {
    return this.request<VenueListResponse>('/api/v1/venues');
  }

  getVenue(venueType: VenueTemplateName): Promise<VenueDetailResponse> {
    return this.request<VenueDetailResponse>(`/api/v1/venues/${encodeURIComponent(venueType)}`);
  }

  createSimulation(payload: CreateSimulationPayload): Promise<SimulationSessionSummary> {
    return this.request<SimulationSessionSummary>('/api/v1/simulations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getSimulation(simulationId: string): Promise<SimulationSessionSummary> {
    return this.request<SimulationSessionSummary>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}`,
    );
  }

  startSimulation(simulationId: string): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/start`,
      { method: 'POST' },
    );
  }

  pauseSimulation(simulationId: string): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/pause`,
      { method: 'POST' },
    );
  }

  resumeSimulation(simulationId: string): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/resume`,
      { method: 'POST' },
    );
  }

  stepSimulation(simulationId: string, ticks: number): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/step`,
      {
        method: 'POST',
        body: JSON.stringify({ ticks }),
      },
    );
  }

  resetSimulation(simulationId: string): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/reset`,
      { method: 'POST' },
    );
  }

  getSimulationState(simulationId: string): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/state`,
    );
  }

  getSimulationResults(simulationId: string): Promise<SimulationResults> {
    return this.request<SimulationResults>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/results`,
    );
  }

  deleteSimulation(simulationId: string): Promise<DeleteSimulationResponse> {
    return this.request<DeleteSimulationResponse>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}`,
      { method: 'DELETE' },
    );
  }

  getIntelligence(simulationId: string): Promise<IntelligenceSnapshot> {
    return this.request<IntelligenceSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/intelligence`,
    );
  }

  blockPathway(
    simulationId: string,
    payload: BlockPathwayPayload,
  ): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/pathways/block`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  }

  recalculateRouting(
    simulationId: string,
    reason = 'MANUAL_RECALCULATE',
  ): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/routing/recalculate`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    );
  }

  applyQueueRecommendation(
    simulationId: string,
    recommendationId: string,
  ): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/queues/recommendations/apply`,
      {
        method: 'POST',
        body: JSON.stringify({ recommendation_id: recommendationId }),
      },
    );
  }

  triggerEmergency(
    simulationId: string,
    payload: TriggerEmergencyPayload,
  ): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/emergency/trigger`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  }

  beginEvacuation(simulationId: string): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/emergency/begin`,
      { method: 'POST' },
    );
  }

  pauseEmergency(simulationId: string): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/emergency/pause`,
      { method: 'POST' },
    );
  }

  resumeEmergency(simulationId: string): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/emergency/resume`,
      { method: 'POST' },
    );
  }

  resetEmergency(simulationId: string): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/emergency/reset`,
      { method: 'POST' },
    );
  }

  getEvacuationReport(simulationId: string): Promise<EvacuationReport> {
    return this.request<EvacuationReport>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/emergency/report`,
    );
  }

  configureThresholds(
    simulationId: string,
    payload: ConfigureIntelligencePayload,
  ): Promise<SimulationStateSnapshot> {
    return this.request<SimulationStateSnapshot>(
      `/api/v1/simulations/${encodeURIComponent(simulationId)}/intelligence/thresholds`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  }
}

export const apiClient = new CrowdflowApiClient();
