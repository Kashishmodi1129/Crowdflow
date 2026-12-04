import React, { useMemo, useState } from 'react';
import { useSimulation } from '../state/SimulationContext';
import type { VenueTemplateName } from '../types/api';
import { EmptyState, LoadingState } from '../components/common/EmptyState';
import { Panel } from '../components/common/Panel';
import { StatusBadge } from '../components/common/StatusBadge';
import { VenueFloorPlanSvg } from '../components/venue/VenueFloorPlanSvg';
import { ZoneDetailDrawer } from '../components/venue/ZoneDetailDrawer';

export const VenueExplorerPage: React.FC = () => {
  const {
    venues,
    venuesLoading,
    selectedVenueType,
    venueDetail,
    venueDetailLoading,
    selectVenue,
    activeSnapshot,
    configureSimulationFromZone,
    configureBlockedPathway,
    blockPathway,
  } = useSimulation();

  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [selectedPathway, setSelectedPathway] = useState<{
    from: number;
    to: number;
    key: string;
  } | null>(null);

  const matchingLiveSnapshot =
    activeSnapshot && activeSnapshot.venue_template === selectedVenueType ? activeSnapshot : null;

  const displayZones = useMemo(() => {
    if (matchingLiveSnapshot) {
      return matchingLiveSnapshot.zones;
    }
    return venueDetail?.zones ?? [];
  }, [matchingLiveSnapshot, venueDetail]);

  const displayPathways = useMemo(() => {
    if (matchingLiveSnapshot) {
      return matchingLiveSnapshot.pathways;
    }
    return venueDetail?.pathways ?? [];
  }, [matchingLiveSnapshot, venueDetail]);

  const zoneNameLookup = useMemo(() => {
    const m = new Map<number, string>();
    for (const z of displayZones) {
      m.set(z.id, z.name);
    }
    return m;
  }, [displayZones]);

  const selectedZone = useMemo(
    () => displayZones.find((z) => z.id === selectedZoneId) ?? null,
    [displayZones, selectedZoneId],
  );

  const liveZone = useMemo(
    () => matchingLiveSnapshot?.zones.find((z) => z.id === selectedZoneId) ?? null,
    [matchingLiveSnapshot, selectedZoneId],
  );

  const connectedPathways = useMemo(() => {
    if (selectedZoneId === null) return [];
    return displayPathways.filter((p) => p.from === selectedZoneId);
  }, [displayPathways, selectedZoneId]);

  const selectedPathwayInfo = useMemo(() => {
    if (!selectedPathway) return undefined;
    return displayPathways.find(
      (p) => p.from === selectedPathway.from && p.to === selectedPathway.to,
    );
  }, [displayPathways, selectedPathway]);

  const handleVenueSwitch = (nextType: VenueTemplateName) => {
    setSelectedZoneId(null);
    setSelectedPathway(null);
    void selectVenue(nextType);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Panel
        title="Venue Template Selector"
        subtitle="Select one of six backend-validated spatial topologies"
        actions={
          matchingLiveSnapshot ? (
            <StatusBadge
              label={`LIVE OVERLAY: ${matchingLiveSnapshot.simulation_id}`}
              tone="green"
            />
          ) : (
            <StatusBadge label="TOPOLOGY PREVIEW" tone="neutral" />
          )
        }
      >
        {venuesLoading && venues.length === 0 ? (
          <LoadingState message="Fetching venue templates from backend..." />
        ) : venues.length === 0 ? (
          <EmptyState
            title="No venue templates loaded"
            description="Ensure the FastAPI backend is running on port 8010 to load venue templates."
          />
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {venues.map((v) => {
              const active = v.id === selectedVenueType;
              return (
                <button
                  key={v.id}
                  type="button"
                  className={`btn ${active ? 'btn-primary' : ''}`}
                  onClick={() => handleVenueSwitch(v.id)}
                >
                  <span>{v.name}</span>
                  <span className="mono" style={{ fontSize: 11, opacity: 0.85 }}>
                    ({v.zone_count}z)
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {venueDetail ? (
          <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--text-secondary)' }}>
            {venueDetail.summary.description}
          </div>
        ) : null}
      </Panel>

      <div className="grid-explorer">
        <Panel
          title="Interactive Floor Plan"
          subtitle={
            venueDetail
              ? `${venueDetail.summary.name} · ${displayZones.length} zones · ${displayPathways.length} directed pathways`
              : 'Loading floor plan...'
          }
        >
          {venueDetailLoading && displayZones.length === 0 ? (
            <LoadingState message="Loading venue topology..." />
          ) : displayZones.length === 0 ? (
            <EmptyState
              title="Floor plan unavailable"
              description="Venue topology could not be loaded from the backend."
            />
          ) : (
            <VenueFloorPlanSvg
              zones={displayZones}
              pathways={displayPathways}
              selectedZoneId={selectedZoneId}
              selectedPathwayKey={selectedPathway?.key ?? null}
              onSelectZone={(id) => {
                setSelectedPathway(null);
                setSelectedZoneId(id);
              }}
              onSelectPathway={(corridor) => {
                setSelectedZoneId(null);
                setSelectedPathway(corridor);
              }}
            />
          )}
        </Panel>

        <ZoneDetailDrawer
          venueType={selectedVenueType}
          selectedZone={selectedZone}
          liveZone={liveZone}
          connectedPathways={connectedPathways}
          selectedPathway={
            selectedPathway ? { ...selectedPathway, info: selectedPathwayInfo } : null
          }
          zoneNameLookup={zoneNameLookup}
          hasLiveSession={Boolean(matchingLiveSnapshot)}
          onSelectZone={(id) => {
            setSelectedPathway(null);
            setSelectedZoneId(id);
          }}
          onConfigureZone={configureSimulationFromZone}
          onBlockPathway={configureBlockedPathway}
          onToggleLivePathwayBlock={(fromId, toId, blocked) =>
            void blockPathway({
              from_zone: fromId,
              to_zone: toId,
              blocked,
              bidirectional: true,
              source: 'VENUE_EXPLORER',
            })
          }
        />
      </div>
    </div>
  );
};
