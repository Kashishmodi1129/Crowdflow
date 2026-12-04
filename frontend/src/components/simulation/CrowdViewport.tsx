import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Crosshair,
  Eye,
  Flame,
  Hash,
  Maximize2,
  RotateCcw,
  Route,
  Sparkles,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  createRenderer,
  type CameraCommand,
  type ISimulationRenderer,
  type RenderOptions,
} from '../../renderers';
import type {
  SimulationStateSnapshot,
  VenueDetailResponse,
  VisualizationMode,
} from '../../types/api';

const MODE_OPTIONS: Array<{
  mode: VisualizationMode;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}> = [
  { mode: 'STICKMAN_2D', label: 'Stickman 2D', icon: User },
  { mode: 'PARTICLE_2D', label: 'Particle 2D', icon: Sparkles },
  { mode: 'THREE_D', label: '3D Low-Poly', icon: Box },
];

export const CrowdViewport: React.FC<{
  mode: VisualizationMode;
  topology: VenueDetailResponse | null;
  snapshot: SimulationStateSnapshot | null;
  onChangeMode: (mode: VisualizationMode) => void;
}> = ({ mode, topology, snapshot, onChangeMode }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<ISimulationRenderer | null>(null);

  const [options, setOptions] = useState<RenderOptions>({
    showLabels: true,
    showPathways: true,
    showAgentIds: false,
    showHeatmap: true,
  });

  // Mount/switch renderer cleanly when mode or topology changes, without mutating simulation state.
  useEffect(() => {
    const container = hostRef.current;
    if (!container || !topology) return;

    const renderer = createRenderer(mode);
    renderer.init(container, topology);
    renderer.setOptions?.(options);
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
    // Intentionally omit snapshot & options so mode switches / snapshot ticks do not recreate renderer unnecessarily.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, topology?.summary.id]);

  // Forward authoritative snapshots to active renderer.
  useEffect(() => {
    if (rendererRef.current && snapshot) {
      rendererRef.current.render(snapshot);
    }
  }, [snapshot]);

  // Forward overlay option changes without recreating renderer.
  useEffect(() => {
    rendererRef.current?.setOptions?.(options);
  }, [options]);

  const sendCamera = (cmd: CameraCommand) => {
    rendererRef.current?.applyCameraCommand?.(cmd);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="viewport-toolbar">
        <div className="viewport-group" role="group" aria-label="Visualization mode">
          {MODE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = mode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                aria-pressed={active}
                onClick={() => onChangeMode(opt.mode)}
              >
                <Icon size={13} />
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="viewport-group" role="group" aria-label="Camera controls">
          <button
            type="button"
            className="btn btn-sm"
            title="Zoom in"
            aria-label="Zoom in"
            onClick={() => sendCamera('zoom-in')}
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            title="Zoom out"
            aria-label="Zoom out"
            onClick={() => sendCamera('zoom-out')}
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            title="Fit venue to viewport"
            onClick={() => sendCamera('fit')}
          >
            <Maximize2 size={13} />
            Fit
          </button>
          <button
            type="button"
            className="btn btn-sm"
            title="Reset camera view"
            onClick={() => sendCamera('reset')}
          >
            <RotateCcw size={13} />
            Reset View
          </button>
        </div>

        <div className="viewport-group" role="group" aria-label="Overlay visibility">
          <button
            type="button"
            className={`btn btn-sm ${options.showLabels ? 'btn-primary' : ''}`}
            aria-pressed={options.showLabels}
            onClick={() => setOptions((o) => ({ ...o, showLabels: !o.showLabels }))}
          >
            <Eye size={13} />
            Labels
          </button>
          <button
            type="button"
            className={`btn btn-sm ${options.showPathways ? 'btn-primary' : ''}`}
            aria-pressed={options.showPathways}
            onClick={() => setOptions((o) => ({ ...o, showPathways: !o.showPathways }))}
          >
            <Route size={13} />
            Pathways
          </button>
          <button
            type="button"
            className={`btn btn-sm ${options.showHeatmap ? 'btn-primary' : ''}`}
            aria-pressed={Boolean(options.showHeatmap)}
            onClick={() => setOptions((o) => ({ ...o, showHeatmap: !o.showHeatmap }))}
          >
            <Flame size={13} />
            Heatmap
          </button>
          {mode !== 'THREE_D' ? (
            <button
              type="button"
              className={`btn btn-sm ${options.showAgentIds ? 'btn-primary' : ''}`}
              aria-pressed={options.showAgentIds}
              onClick={() => setOptions((o) => ({ ...o, showAgentIds: !o.showAgentIds }))}
            >
              <Hash size={13} />
              Agent IDs
            </button>
          ) : (
            <span className="badge badge-neutral" title="Drag to orbit, right-drag to pan, scroll to zoom">
              <Crosshair size={11} />
              Orbit / Pan / Zoom
            </span>
          )}
        </div>
      </div>

      <div ref={hostRef} className="crowd-viewport-host" data-renderer-mode={mode} />

      <div className="viewport-legend">
        <span>
          <i className="legend-dot" style={{ backgroundColor: '#58a6ff' }} /> Moving / Exiting
        </span>
        <span>
          <i className="legend-dot" style={{ backgroundColor: '#39c5cf' }} /> Arriving
        </span>
        <span>
          <i className="legend-dot" style={{ backgroundColor: '#e3b341' }} /> Queued
        </span>
        <span>
          <i className="legend-dot" style={{ backgroundColor: '#f0883e' }} /> Waiting
        </span>
        <span>
          <i className="legend-dot" style={{ backgroundColor: '#56d364' }} /> Servicing
        </span>
        <span>
          <i className="legend-dot" style={{ backgroundColor: '#ff7b72' }} /> Evacuating
        </span>
        {options.showHeatmap ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}>
            <span>· Heatmap:</span>
            <span><i className="legend-dot" style={{ backgroundColor: '#2ea043' }} /> Normal</span>
            <span><i className="legend-dot" style={{ backgroundColor: '#e3b341' }} /> Elevated</span>
            <span><i className="legend-dot" style={{ backgroundColor: '#f0883e' }} /> High</span>
            <span><i className="legend-dot" style={{ backgroundColor: '#f85149' }} /> Critical</span>
          </span>
        ) : null}
        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>
          {mode === 'THREE_D'
            ? 'Drag to orbit · Right-drag to pan · Scroll to zoom'
            : 'Drag to pan · Scroll to zoom'}
        </span>
      </div>
    </div>
  );
};
