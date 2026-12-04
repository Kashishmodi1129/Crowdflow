import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ApiClientError, CrowdflowApiClient, apiClient as defaultClient } from '../services/apiClient';
import type {
  ActivityLogEntry,
  AppRoute,
  BlockPathwayPayload,
  ConfigureIntelligencePayload,
  CreateSimulationPayload,
  EvacuationReport,
  HealthResponse,
  RecordedRunResult,
  ScenarioName,
  SimulationResults,
  SimulationSessionSummary,
  SimulationStateSnapshot,
  TriggerEmergencyPayload,
  VenueDetailResponse,
  VenueSummary,
  VenueTemplateName,
  VisualizationMode,
} from '../types/api';

export interface SimulationContextValue {
  route: AppRoute;
  setRoute: (route: AppRoute) => void;

  backendOnline: boolean;
  health: HealthResponse | null;
  connectionError: string | null;
  actionError: string | null;
  clearActionError: () => void;

  venues: VenueSummary[];
  venuesLoading: boolean;
  selectedVenueType: VenueTemplateName;
  venueDetail: VenueDetailResponse | null;
  venueDetailLoading: boolean;
  selectVenue: (venueType: VenueTemplateName) => Promise<void>;
  refreshBackendState: () => Promise<void>;

  configDraft: CreateSimulationPayload;
  setConfigDraft: React.Dispatch<React.SetStateAction<CreateSimulationPayload>>;
  configureSimulationFromZone: (venueType: VenueTemplateName, zoneId: number) => void;
  configureBlockedPathway: (venueType: VenueTemplateName, fromId: number, toId: number) => void;

  visualizationMode: VisualizationMode;
  setVisualizationMode: (mode: VisualizationMode) => void;

  activeSession: SimulationSessionSummary | null;
  activeSnapshot: SimulationStateSnapshot | null;
  activeResults: SimulationResults | null;
  simulationBusy: boolean;
  autoStepping: boolean;
  setAutoStepping: (running: boolean) => void;
  setPlaybackSpeed: (speed: number) => void;

  createAndSelectSimulation: (payload: CreateSimulationPayload) => Promise<boolean>;
  launchZoneTargetedSimulation: (
    venueType: VenueTemplateName,
    zoneId: number,
    population: number,
    arrivalRate: number,
  ) => Promise<boolean>;
  startActiveSimulation: () => Promise<void>;
  pauseActiveSimulation: () => Promise<void>;
  resumeActiveSimulation: () => Promise<void>;
  stepActiveSimulation: (ticks: number) => Promise<void>;
  resetActiveSimulation: () => Promise<void>;
  refreshActiveState: () => Promise<void>;
  fetchActiveResults: () => Promise<void>;
  deleteActiveSimulation: () => Promise<void>;

  evacuationReport: EvacuationReport | null;
  blockPathway: (payload: BlockPathwayPayload) => Promise<void>;
  recalculateRouting: (reason?: string) => Promise<void>;
  applyQueueRecommendation: (recommendationId: string) => Promise<void>;
  triggerEmergency: (payload: TriggerEmergencyPayload) => Promise<void>;
  beginEvacuation: () => Promise<void>;
  pauseEmergency: () => Promise<void>;
  resumeEmergency: () => Promise<void>;
  resetEmergency: () => Promise<void>;
  fetchEvacuationReport: () => Promise<void>;
  configureThresholds: (payload: ConfigureIntelligencePayload) => Promise<void>;

  activityLog: ActivityLogEntry[];
  recordedRuns: RecordedRunResult[];
}

const DEFAULT_CONFIG: CreateSimulationPayload = {
  venue_template: 'COLLEGE_FEST',
  scenario: 'NORMAL_CROWD',
  total_population: 140,
  arrival_rate: 25,
  service_rate: 0,
  duration_seconds: 300,
  tick_interval_seconds: 1,
  random_seed: 42,
  selected_zone_id: null,
  blocked_pathway_from: null,
  blocked_pathway_to: null,
  surge_multiplier: 2.5,
  surge_start_time: 20,
  surge_end_time: 80,
  simulation_speed: 1,
};

const SimulationContext = createContext<SimulationContextValue | null>(null);

export const SimulationProvider: React.FC<{
  children: React.ReactNode;
  client?: CrowdflowApiClient;
  initialRoute?: AppRoute;
}> = ({ children, client = defaultClient, initialRoute = 'simulation' }) => {
  const [route, setRoute] = useState<AppRoute>(initialRoute);
  const [backendOnline, setBackendOnline] = useState<boolean>(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [venues, setVenues] = useState<VenueSummary[]>([]);
  const [venuesLoading, setVenuesLoading] = useState<boolean>(true);
  const [selectedVenueType, setSelectedVenueType] = useState<VenueTemplateName>('COLLEGE_FEST');
  const [venueDetail, setVenueDetail] = useState<VenueDetailResponse | null>(null);
  const [venueDetailLoading, setVenueDetailLoading] = useState<boolean>(false);

  const [configDraft, setConfigDraft] = useState<CreateSimulationPayload>(DEFAULT_CONFIG);
  const [visualizationMode, setVisualizationMode] = useState<VisualizationMode>('THREE_D');

  const [activeSession, setActiveSession] = useState<SimulationSessionSummary | null>(null);
  const [activeSnapshot, setActiveSnapshot] = useState<SimulationStateSnapshot | null>(null);
  const [activeResults, setActiveResults] = useState<SimulationResults | null>(null);
  const [evacuationReport, setEvacuationReport] = useState<EvacuationReport | null>(null);
  const [simulationBusy, setSimulationBusy] = useState<boolean>(false);
  const [autoStepping, setAutoStepping] = useState<boolean>(false);

  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [recordedRuns, setRecordedRuns] = useState<RecordedRunResult[]>([]);

  const stepInFlightRef = useRef<boolean>(false);
  const venueCacheRef = useRef<Partial<Record<VenueTemplateName, VenueDetailResponse>>>({});
  const durationRef = useRef<number>(DEFAULT_CONFIG.duration_seconds);
  durationRef.current = configDraft.duration_seconds;

  const clearActionError = useCallback(() => setActionError(null), []);

  const appendLog = useCallback(
    (action: string, detail: string, level: ActivityLogEntry['level'] = 'info') => {
      const entry: ActivityLogEntry = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        timestamp: new Date().toLocaleTimeString([], { hour12: false }),
        action,
        detail,
        level,
      };
      setActivityLog((prev) => [entry, ...prev].slice(0, 20));
    },
    [],
  );

  const handleError = useCallback(
    (err: unknown, contextLabel: string) => {
      if (err instanceof ApiClientError) {
        if (err.isNetworkError) {
          setBackendOnline(false);
          setConnectionError(err.message);
          setAutoStepping(false);
        } else {
          setActionError(`${contextLabel}: ${err.message}`);
        }
        appendLog(contextLabel, err.message, 'error');
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      setActionError(`${contextLabel}: ${message}`);
      appendLog(contextLabel, message, 'error');
    },
    [appendLog],
  );

  const loadVenueDetail = useCallback(
    async (venueType: VenueTemplateName, forceRefresh = false) => {
      if (!forceRefresh && venueCacheRef.current[venueType]) {
        setVenueDetail(venueCacheRef.current[venueType] ?? null);
        return;
      }
      setVenueDetailLoading(true);
      try {
        const detail = await client.getVenue(venueType);
        venueCacheRef.current[venueType] = detail;
        setVenueDetail(detail);
      } catch (err) {
        handleError(err, `Load venue ${venueType}`);
      } finally {
        setVenueDetailLoading(false);
      }
    },
    [client, handleError],
  );

  const refreshBackendState = useCallback(async () => {
    setVenuesLoading(true);
    try {
      const [h, v] = await Promise.all([client.getHealth(), client.listVenues()]);
      setHealth(h);
      setBackendOnline(true);
      setConnectionError(null);
      setVenues(v.venues);
      await loadVenueDetail(selectedVenueType, true);
    } catch (err) {
      if (err instanceof ApiClientError && err.isNetworkError) {
        setBackendOnline(false);
        setConnectionError(err.message);
      } else {
        handleError(err, 'Refresh backend');
      }
    } finally {
      setVenuesLoading(false);
    }
  }, [client, handleError, loadVenueDetail, selectedVenueType]);

  useEffect(() => {
    void refreshBackendState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectVenue = useCallback(
    async (venueType: VenueTemplateName) => {
      setSelectedVenueType(venueType);
      setConfigDraft((prev) => ({
        ...prev,
        venue_template: venueType,
        selected_zone_id: null,
        blocked_pathway_from: null,
        blocked_pathway_to: null,
      }));
      await loadVenueDetail(venueType);
    },
    [loadVenueDetail],
  );

  const configureSimulationFromZone = useCallback(
    (venueType: VenueTemplateName, zoneId: number) => {
      const matchedSummary = venues.find((v) => v.id === venueType);
      setSelectedVenueType(venueType);
      setConfigDraft((prev) => ({
        ...prev,
        venue_template: venueType,
        selected_zone_id: zoneId,
        total_population: matchedSummary?.default_population ?? prev.total_population,
        arrival_rate: matchedSummary?.default_arrival_rate ?? prev.arrival_rate,
        duration_seconds: matchedSummary?.default_duration_seconds ?? prev.duration_seconds,
      }));
      setRoute('simulation');
    },
    [venues],
  );

  const configureBlockedPathway = useCallback(
    (venueType: VenueTemplateName, fromId: number, toId: number) => {
      setSelectedVenueType(venueType);
      setConfigDraft((prev) => ({
        ...prev,
        venue_template: venueType,
        scenario: 'BLOCKED_PATHWAY' as ScenarioName,
        blocked_pathway_from: fromId,
        blocked_pathway_to: toId,
      }));
      setRoute('simulation');
    },
    [],
  );

  const recordSnapshotResults = useCallback(
    (results: SimulationResults, durationSeconds: number) => {
      setActiveResults(results);
      setRecordedRuns((prev) => {
        const nextEntry: RecordedRunResult = {
          simulation_id: results.simulation_id,
          recorded_at: new Date().toLocaleTimeString([], { hour12: false }),
          duration_seconds: durationSeconds,
          results,
        };
        const existingIndex = prev.findIndex((r) => r.simulation_id === results.simulation_id);
        if (existingIndex >= 0) {
          const copy = [...prev];
          copy[existingIndex] = nextEntry;
          return copy;
        }
        return [nextEntry, ...prev].slice(0, 8);
      });
    },
    [],
  );

  const syncFromSnapshot = useCallback(
    (snap: SimulationStateSnapshot, durationSeconds?: number) => {
      setActiveSnapshot(snap);
      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              simulation_status: snap.simulation_status,
              simulation_time: snap.simulation_time,
              elapsed_ticks: snap.elapsed_ticks,
              snapshot: snap,
            }
          : null,
      );
      if (snap.simulation_status === 'COMPLETED') {
        setAutoStepping(false);
      }
      if (snap.elapsed_ticks > 0) {
        const synthesized: SimulationResults = {
          schema_version: snap.schema_version,
          simulation_id: snap.simulation_id,
          simulation_status: snap.simulation_status,
          venue_template: snap.venue_template,
          scenario: snap.scenario,
          random_seed: snap.random_seed,
          simulation_time: snap.simulation_time,
          elapsed_ticks: snap.elapsed_ticks,
          completed: snap.simulation_status === 'COMPLETED',
          metrics: snap.metrics,
          zones: snap.zones,
        };
        setActiveResults(synthesized);
        // Only rewrite run-history array on lifecycle milestones or every 10 ticks to eliminate per-step React array churn.
        if (
          snap.simulation_status === 'COMPLETED' ||
          snap.simulation_status === 'PAUSED' ||
          snap.elapsed_ticks % 10 === 0
        ) {
          recordSnapshotResults(synthesized, durationSeconds ?? durationRef.current);
        }
      }
    },
    [recordSnapshotResults],
  );

  const createAndSelectSimulation = useCallback(
    async (payload: CreateSimulationPayload, autoStart = false): Promise<boolean> => {
      setSimulationBusy(true);
      setActionError(null);
      setAutoStepping(false);
      try {
        const summary = await client.createSimulation(payload);
        setBackendOnline(true);
        setConnectionError(null);
        setActiveSession(summary);
        setActiveSnapshot(summary.snapshot);
        setActiveResults(null);
        setEvacuationReport(null);
        setSelectedVenueType(summary.venue_template);
        setConfigDraft(payload);
        await loadVenueDetail(summary.venue_template);
        appendLog(
          'Create Simulation',
          `Created ${summary.simulation_id} (${summary.venue_template} · ${summary.scenario})`,
          'success',
        );
        if (autoStart) {
          const startedSnap = await client.startSimulation(summary.simulation_id);
          syncFromSnapshot(startedSnap, payload.duration_seconds);
          setAutoStepping(true);
          appendLog('Start', `Started ${startedSnap.simulation_id}`, 'info');
        }
        return true;
      } catch (err) {
        handleError(err, 'Create Simulation');
        return false;
      } finally {
        setSimulationBusy(false);
      }
    },
    [appendLog, client, handleError, loadVenueDetail, syncFromSnapshot],
  );

  const launchZoneTargetedSimulation = useCallback(
    async (
      venueType: VenueTemplateName,
      zoneId: number,
      population: number,
      arrivalRate: number,
    ): Promise<boolean> => {
      const payload: CreateSimulationPayload = {
        ...configDraft,
        venue_template: venueType,
        scenario: 'QUEUE_OVERLOAD',
        selected_zone_id: zoneId,
        total_population: population,
        arrival_rate: arrivalRate,
      };
      const ok = await createAndSelectSimulation(payload, true);
      if (ok) {
        setRoute('simulation');
      }
      return ok;
    },
    [configDraft, createAndSelectSimulation],
  );

  const startActiveSimulation = useCallback(async () => {
    if (!activeSession) return;
    setSimulationBusy(true);
    setActionError(null);
    try {
      const snap = await client.startSimulation(activeSession.simulation_id);
      syncFromSnapshot(snap);
      setAutoStepping(true);
      appendLog('Start', `Started ${snap.simulation_id}`, 'info');
    } catch (err) {
      handleError(err, 'Start Simulation');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, appendLog, client, handleError, syncFromSnapshot]);

  const pauseActiveSimulation = useCallback(async () => {
    if (!activeSession) return;
    setAutoStepping(false);
    setSimulationBusy(true);
    setActionError(null);
    try {
      const snap = await client.pauseSimulation(activeSession.simulation_id);
      syncFromSnapshot(snap);
      appendLog('Pause', `Paused ${snap.simulation_id} at t=${snap.simulation_time}s`, 'warning');
    } catch (err) {
      handleError(err, 'Pause Simulation');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, appendLog, client, handleError, syncFromSnapshot]);

  const resumeActiveSimulation = useCallback(async () => {
    if (!activeSession) return;
    setSimulationBusy(true);
    setActionError(null);
    try {
      const snap = await client.resumeSimulation(activeSession.simulation_id);
      syncFromSnapshot(snap);
      setAutoStepping(true);
      appendLog('Resume', `Resumed ${snap.simulation_id}`, 'info');
    } catch (err) {
      handleError(err, 'Resume Simulation');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, appendLog, client, handleError, syncFromSnapshot]);

  const stepActiveSimulation = useCallback(
    async (ticks: number) => {
      if (!activeSession || stepInFlightRef.current) return;
      stepInFlightRef.current = true;
      setActionError(null);
      try {
        const snap = await client.stepSimulation(activeSession.simulation_id, ticks);
        syncFromSnapshot(snap);
      } catch (err) {
        setAutoStepping(false);
        handleError(err, `Step (${ticks})`);
      } finally {
        stepInFlightRef.current = false;
      }
    },
    [activeSession, client, handleError, syncFromSnapshot],
  );

  const resetActiveSimulation = useCallback(async () => {
    if (!activeSession) return;
    setAutoStepping(false);
    setSimulationBusy(true);
    setActionError(null);
    try {
      const snap = await client.resetSimulation(activeSession.simulation_id);
      setActiveResults(null);
      setEvacuationReport(null);
      syncFromSnapshot(snap);
      appendLog('Reset', `Reset ${snap.simulation_id} to seed ${snap.random_seed}`, 'info');
    } catch (err) {
      handleError(err, 'Reset Simulation');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, appendLog, client, handleError, syncFromSnapshot]);

  const refreshActiveState = useCallback(async () => {
    if (!activeSession) return;
    setSimulationBusy(true);
    setActionError(null);
    try {
      const snap = await client.getSimulationState(activeSession.simulation_id);
      syncFromSnapshot(snap);
    } catch (err) {
      handleError(err, 'Refresh State');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, client, handleError, syncFromSnapshot]);

  const fetchActiveResults = useCallback(async () => {
    if (!activeSession) return;
    setSimulationBusy(true);
    setActionError(null);
    try {
      const results = await client.getSimulationResults(activeSession.simulation_id);
      recordSnapshotResults(results, durationRef.current);
      appendLog('Results', `Loaded results for ${results.simulation_id}`, 'success');
    } catch (err) {
      handleError(err, 'Fetch Results');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, appendLog, client, handleError, recordSnapshotResults]);

  const deleteActiveSimulation = useCallback(async () => {
    if (!activeSession) return;
    setAutoStepping(false);
    setSimulationBusy(true);
    setActionError(null);
    const id = activeSession.simulation_id;
    try {
      await client.deleteSimulation(id);
      setActiveSession(null);
      setActiveSnapshot(null);
      setActiveResults(null);
      setEvacuationReport(null);
      appendLog('Delete', `Deleted session ${id}`, 'warning');
    } catch (err) {
      handleError(err, 'Delete Simulation');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, appendLog, client, handleError]);

  const blockPathway = useCallback(
    async (payload: BlockPathwayPayload) => {
      if (!activeSession) return;
      setSimulationBusy(true);
      setActionError(null);
      try {
        const snap = await client.blockPathway(activeSession.simulation_id, payload);
        syncFromSnapshot(snap);
        appendLog(
          payload.blocked ? 'Block Pathway' : 'Unblock Pathway',
          `Pathway #${payload.from_zone} ↔ #${payload.to_zone} ${payload.blocked ? 'blocked' : 'reopened'}`,
          payload.blocked ? 'warning' : 'success',
        );
      } catch (err) {
        handleError(err, 'Pathway Operation');
      } finally {
        setSimulationBusy(false);
      }
    },
    [activeSession, appendLog, client, handleError, syncFromSnapshot],
  );

  const recalculateRouting = useCallback(
    async (reason = 'MANUAL_RECALCULATE') => {
      if (!activeSession) return;
      setSimulationBusy(true);
      setActionError(null);
      try {
        const snap = await client.recalculateRouting(activeSession.simulation_id, reason);
        syncFromSnapshot(snap);
        appendLog('Adaptive Routing', 'Recalculated congestion-aware routes', 'info');
      } catch (err) {
        handleError(err, 'Recalculate Routing');
      } finally {
        setSimulationBusy(false);
      }
    },
    [activeSession, appendLog, client, handleError, syncFromSnapshot],
  );

  const applyQueueRecommendation = useCallback(
    async (recommendationId: string) => {
      if (!activeSession) return;
      setSimulationBusy(true);
      setActionError(null);
      try {
        const snap = await client.applyQueueRecommendation(
          activeSession.simulation_id,
          recommendationId,
        );
        syncFromSnapshot(snap);
        appendLog('Queue Optimization', `Applied confirmed action ${recommendationId}`, 'success');
      } catch (err) {
        handleError(err, 'Apply Queue Action');
      } finally {
        setSimulationBusy(false);
      }
    },
    [activeSession, appendLog, client, handleError, syncFromSnapshot],
  );

  const fetchEvacuationReport = useCallback(async () => {
    if (!activeSession) return;
    try {
      const report = await client.getEvacuationReport(activeSession.simulation_id);
      setEvacuationReport(report);
    } catch (err) {
      handleError(err, 'Evacuation Report');
    }
  }, [activeSession, client, handleError]);

  const triggerEmergency = useCallback(
    async (payload: TriggerEmergencyPayload) => {
      if (!activeSession) return;
      setSimulationBusy(true);
      setActionError(null);
      try {
        const snap = await client.triggerEmergency(activeSession.simulation_id, payload);
        syncFromSnapshot(snap);
        if (payload.begin_immediately) {
          setAutoStepping(true);
        }
        const rep = await client.getEvacuationReport(activeSession.simulation_id);
        setEvacuationReport(rep);
        appendLog(
          'Emergency Triggered',
          `${payload.emergency_type}${payload.affected_zone_id !== null && payload.affected_zone_id !== undefined ? ` on Zone #${payload.affected_zone_id}` : ''}`,
          'error',
        );
      } catch (err) {
        handleError(err, 'Trigger Emergency');
      } finally {
        setSimulationBusy(false);
      }
    },
    [activeSession, appendLog, client, handleError, syncFromSnapshot],
  );

  const beginEvacuation = useCallback(async () => {
    if (!activeSession) return;
    setSimulationBusy(true);
    setActionError(null);
    try {
      const snap = await client.beginEvacuation(activeSession.simulation_id);
      syncFromSnapshot(snap);
      setAutoStepping(true);
      const rep = await client.getEvacuationReport(activeSession.simulation_id);
      setEvacuationReport(rep);
      appendLog('Begin Evacuation', 'Multi-exit evacuation active', 'warning');
    } catch (err) {
      handleError(err, 'Begin Evacuation');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, appendLog, client, handleError, syncFromSnapshot]);

  const pauseEmergency = useCallback(async () => {
    if (!activeSession) return;
    setAutoStepping(false);
    setSimulationBusy(true);
    setActionError(null);
    try {
      const snap = await client.pauseEmergency(activeSession.simulation_id);
      syncFromSnapshot(snap);
      appendLog('Pause Evacuation', 'Paused emergency simulation', 'warning');
    } catch (err) {
      handleError(err, 'Pause Evacuation');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, appendLog, client, handleError, syncFromSnapshot]);

  const resumeEmergency = useCallback(async () => {
    if (!activeSession) return;
    setSimulationBusy(true);
    setActionError(null);
    try {
      const snap = await client.resumeEmergency(activeSession.simulation_id);
      syncFromSnapshot(snap);
      setAutoStepping(true);
      appendLog('Resume Evacuation', 'Resumed emergency simulation', 'info');
    } catch (err) {
      handleError(err, 'Resume Evacuation');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, appendLog, client, handleError, syncFromSnapshot]);

  const resetEmergency = useCallback(async () => {
    if (!activeSession) return;
    setAutoStepping(false);
    setSimulationBusy(true);
    setActionError(null);
    try {
      const snap = await client.resetEmergency(activeSession.simulation_id);
      setEvacuationReport(null);
      syncFromSnapshot(snap);
      appendLog('Reset Emergency', 'Restored pre-emergency simulation state', 'info');
    } catch (err) {
      handleError(err, 'Reset Emergency');
    } finally {
      setSimulationBusy(false);
    }
  }, [activeSession, appendLog, client, handleError, syncFromSnapshot]);

  const configureThresholds = useCallback(
    async (payload: ConfigureIntelligencePayload) => {
      if (!activeSession) return;
      setSimulationBusy(true);
      setActionError(null);
      try {
        const snap = await client.configureThresholds(activeSession.simulation_id, payload);
        syncFromSnapshot(snap);
        appendLog('Density Thresholds', 'Updated central density alert thresholds', 'info');
      } catch (err) {
        handleError(err, 'Configure Thresholds');
      } finally {
        setSimulationBusy(false);
      }
    },
    [activeSession, appendLog, client, handleError, syncFromSnapshot],
  );

  const setPlaybackSpeed = useCallback((speed: number) => {
    const safeSpeed = Math.max(0.5, Math.min(20, speed));
    setConfigDraft((prev) => ({ ...prev, simulation_speed: safeSpeed }));
    setActiveSession((prev) => (prev ? { ...prev, simulation_speed: safeSpeed } : null));
  }, []);

  // Sequential fixed-timestep simulation loop calibrated to avoid stop-and-go lurching.
  useEffect(() => {
    if (!autoStepping || !activeSession || activeSnapshot?.simulation_status !== 'RUNNING') {
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    const speed = Math.max(0.5, activeSession.simulation_speed);

    const scheduleNext = () => {
      if (cancelled) return;
      const targetIntervalMs =
        speed <= 0.5 ? 420 : speed <= 1 ? 230 : speed <= 2 ? 150 : 140;
      const ticksPerStep = speed > 2 ? Math.min(20, Math.round(speed / 2)) : 1;

      timerId = window.setTimeout(async () => {
        if (cancelled) return;
        const started = performance.now();
        await stepActiveSimulation(ticksPerStep);
        if (cancelled) return;
        const elapsed = performance.now() - started;
        const waitMore = Math.max(16, targetIntervalMs - elapsed);
        if (!cancelled) {
          timerId = window.setTimeout(scheduleNext, waitMore);
        }
      }, 0);
    };

    const initialDelay = speed <= 0.5 ? 420 : speed <= 1 ? 230 : 150;
    timerId = window.setTimeout(() => {
      if (!cancelled) {
        void (async () => {
          const started = performance.now();
          const ticksPerStep = speed > 2 ? Math.min(20, Math.round(speed / 2)) : 1;
          await stepActiveSimulation(ticksPerStep);
          if (cancelled) return;
          const waitMore = Math.max(16, initialDelay - (performance.now() - started));
          if (!cancelled) {
            timerId = window.setTimeout(scheduleNext, waitMore);
          }
        })();
      }
    }, initialDelay);

    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
    // Depend only on session id, running status, and speed—NOT on every tick snapshot!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    autoStepping,
    activeSession?.simulation_id,
    activeSession?.simulation_speed,
    activeSnapshot?.simulation_status,
    stepActiveSimulation,
  ]);

  const value = useMemo<SimulationContextValue>(
    () => ({
      route,
      setRoute,
      backendOnline,
      health,
      connectionError,
      actionError,
      clearActionError,
      venues,
      venuesLoading,
      selectedVenueType,
      venueDetail,
      venueDetailLoading,
      selectVenue,
      refreshBackendState,
      configDraft,
      setConfigDraft,
      configureSimulationFromZone,
      configureBlockedPathway,
      visualizationMode,
      setVisualizationMode,
      activeSession,
      activeSnapshot,
      activeResults,
      simulationBusy,
      autoStepping,
      setAutoStepping,
      setPlaybackSpeed,
      createAndSelectSimulation: (p) => createAndSelectSimulation(p, false),
      launchZoneTargetedSimulation,
      startActiveSimulation,
      pauseActiveSimulation,
      resumeActiveSimulation,
      stepActiveSimulation,
      resetActiveSimulation,
      refreshActiveState,
      fetchActiveResults,
      deleteActiveSimulation,
      evacuationReport,
      blockPathway,
      recalculateRouting,
      applyQueueRecommendation,
      triggerEmergency,
      beginEvacuation,
      pauseEmergency,
      resumeEmergency,
      resetEmergency,
      fetchEvacuationReport,
      configureThresholds,
      activityLog,
      recordedRuns,
    }),
    [
      route,
      backendOnline,
      health,
      connectionError,
      actionError,
      clearActionError,
      venues,
      venuesLoading,
      selectedVenueType,
      venueDetail,
      venueDetailLoading,
      selectVenue,
      refreshBackendState,
      configDraft,
      configureSimulationFromZone,
      configureBlockedPathway,
      visualizationMode,
      activeSession,
      activeSnapshot,
      activeResults,
      simulationBusy,
      autoStepping,
      setPlaybackSpeed,
      createAndSelectSimulation,
      launchZoneTargetedSimulation,
      startActiveSimulation,
      pauseActiveSimulation,
      resumeActiveSimulation,
      stepActiveSimulation,
      resetActiveSimulation,
      refreshActiveState,
      fetchActiveResults,
      deleteActiveSimulation,
      evacuationReport,
      blockPathway,
      recalculateRouting,
      applyQueueRecommendation,
      triggerEmergency,
      beginEvacuation,
      pauseEmergency,
      resumeEmergency,
      resetEmergency,
      fetchEvacuationReport,
      configureThresholds,
      activityLog,
      recordedRuns,
    ],
  );

  return <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>;
};

export function useSimulation(): SimulationContextValue {
  const ctx = useContext(SimulationContext);
  if (!ctx) {
    throw new Error('useSimulation must be used inside SimulationProvider');
  }
  return ctx;
}
