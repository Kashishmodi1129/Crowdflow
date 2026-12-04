import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  createRenderer,
  type CameraCommand,
  type ISimulationRenderer,
  type RenderOptions,
  type RenderPerformanceStats,
} from '../../renderers';
import type {
  SimulationStateSnapshot,
  VenueDetailResponse,
  VisualizationMode,
} from '../../types/api';

const MODE_OPTIONS: Array<{
  mode: VisualizationMode;
  label: string;
}> = [
  { mode: 'THREE_D', label: '3D Low-Poly' },
  { mode: 'STICKMAN_2D', label: 'Stickman 2D' },
  { mode: 'PARTICLE_2D', label: 'Particle 2D' },
];

export const CrowdViewport: React.FC<{
  mode: VisualizationMode;
  topology: VenueDetailResponse | null;
  snapshot: SimulationStateSnapshot | null;
  onChangeMode: (mode: VisualizationMode) => void;
  onSelectZone?: (zoneId: number) => void;
}> = ({ mode, topology, snapshot, onChangeMode, onSelectZone }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<ISimulationRenderer | null>(null);
  const onSelectZoneRef = useRef(onSelectZone);
  onSelectZoneRef.current = onSelectZone;

  const [perfStats, setPerfStats] = useState<RenderPerformanceStats | null>(null);
  const [options, setOptions] = useState<Omit<RenderOptions, 'onSelectZone' | 'onPerformanceUpdate'>>({
    showLabels: true,
    showPathways: true,
    showAgentIds: false,
    showHeatmap: false,
  });

  // Mount/switch renderer without resetting underlying simulation state.
  useEffect(() => {
    const container = hostRef.current;
    if (!container || !topology) return;

    const renderer = createRenderer(mode);
    renderer.init(container, topology);
    renderer.setOptions?.({
      ...options,
      onSelectZone: (zoneId) => onSelectZoneRef.current?.(zoneId),
      onPerformanceUpdate: setPerfStats,
    });
    if (snapshot) {
      renderer.render(snapshot);
    }
    rendererRef.current = renderer;

    return () => {
      renderer.dispose();
      if (rendererRef.current === renderer) {
        rendererRef.current = null;
      }
    };
    // Intentionally exclude snapshot & options to prevent renderer teardown per tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, topology?.summary.id]);

  // Forward authoritative simulation snapshots to active renderer.
  useEffect(() => {
    if (rendererRef.current && snapshot) {
      rendererRef.current.render(snapshot);
    }
  }, [snapshot]);

  // Forward overlay toggles cleanly without recreating renderer.
  useEffect(() => {
    rendererRef.current?.setOptions?.({
      ...options,
      onSelectZone: (zoneId) => onSelectZoneRef.current?.(zoneId),
      onPerformanceUpdate: setPerfStats,
    });
  }, [options]);

  const sendCamera = (cmd: CameraCommand) => {
    rendererRef.current?.applyCameraCommand?.(cmd);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="viewport-toolbar">
        <div className="segmented" role="group" aria-label="Visualization mode">
          {MODE_OPTIONS.map((opt) => (
            <button
              key={opt.mode}
              type="button"
              className={`segmented-btn ${mode === opt.mode ? 'active' : ''}`}
              onClick={() => onChangeMode(opt.mode)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="viewport-group">
          <button
            type="button"
            className={`btn btn-sm ${options.showLabels ? 'btn-active' : ''}`}
            onClick={() => setOptions((prev) => ({ ...prev, showLabels: !prev.showLabels }))}
          >
            Labels
          </button>
          <button
            type="button"
            className={`btn btn-sm ${options.showPathways ? 'btn-active' : ''}`}
            onClick={() => setOptions((prev) => ({ ...prev, showPathways: !prev.showPathways }))}
          >
            Pathways
          </button>
          <button
            type="button"
            className={`btn btn-sm ${options.showHeatmap ? 'btn-active' : ''}`}
            onClick={() => setOptions((prev) => ({ ...prev, showHeatmap: !prev.showHeatmap }))}
          >
            Heatmap
          </button>
          {mode !== 'THREE_D' ? (
            <button
              type="button"
              className={`btn btn-sm ${options.showAgentIds ? 'btn-active' : ''}`}
              onClick={() => setOptions((prev) => ({ ...prev, showAgentIds: !prev.showAgentIds }))}
            >
              IDs
            </button>
          ) : null}

          <button type="button" className="btn btn-sm" onClick={() => sendCamera('zoom-in')} title="Zoom in">
            <ZoomIn size={13} />
          </button>
          <button type="button" className="btn btn-sm" onClick={() => sendCamera('zoom-out')} title="Zoom out">
            <ZoomOut size={13} />
          </button>
          <button type="button" className="btn btn-sm" onClick={() => sendCamera('fit')}>
            <Maximize2 size={12} />
            Fit
          </button>
          <button type="button" className="btn btn-sm" onClick={() => sendCamera('reset')}>
            <RotateCcw size={12} />
            Reset View
          </button>
        </div>
      </div>

      <div ref={hostRef} className="crowd-viewport-host" data-testid="crowd-viewport-host" />

      <div className="viewport-legend">
        <div className="legend-items">
          <span><span className="legend-dot" style={{ backgroundColor: '#7da0c4' }} />Moving</span>
          <span><span className="legend-dot" style={{ backgroundColor: '#6ea3b5' }} />Arriving</span>
          <span><span className="legend-dot" style={{ backgroundColor: '#c79a3b' }} />Queued</span>
          <span><span className="legend-dot" style={{ backgroundColor: '#d0773b' }} />Waiting</span>
          <span><span className="legend-dot" style={{ backgroundColor: '#4ea86d' }} />Servicing</span>
          <span><span className="legend-dot" style={{ backgroundColor: '#cf524e' }} />Evacuating</span>
        </div>

        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {perfStats
            ? `${perfStats.fps.toFixed(0)} FPS · p50 ${perfStats.frameP50Ms}ms · p95 ${perfStats.frameP95Ms}ms · ${perfStats.qualityTier}${perfStats.jsHeapMb !== null ? ` · ${perfStats.jsHeapMb} MB` : ''}`
            : mode === 'THREE_D'
              ? 'Drag to orbit · Right-drag to pan · Scroll to zoom · Click zone to target'
              : 'Drag to pan · Scroll to zoom · Click zone to target'}
        </span>
      </div>
    </div>
  );
};
