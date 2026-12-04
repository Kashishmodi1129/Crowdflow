import React, { useMemo, useState } from 'react';
import { useSimulation } from '../state/SimulationContext';
import type { VenueTemplateName } from '../types/api';
import { EmptyState, LoadingState } from '../components/common/EmptyState';
import { Panel } from '../components/common/Panel';
import { StatusBadge } from '../components/common/StatusBadge';
import { VenueFloorPlanSvg } from '../components/venue/VenueFloorPlanSvg';
import { ZoneDetailDrawer } from '../components/venue/ZoneDetailDrawer';

export const VenuesPage: React.FC = () => {
  const {
    venues,
    venuesLoading,
    selectedVenueType,
    venueDetail,
    venueDetailLoading,
    selectVenue,
    activeSnapshot,
    configureSimulationFromZone,
    launchZoneTargetedSimulation,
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
    if (matchingLiveSnapshot) return matchingLiveSnapshot.zones;
    return venueDetail?.zones ?? [];
  }, [matchingLiveSnapshot, venueDetail]);

  const displayPathways = useMemo(() => {
    if (matchingLiveSnapshot) return matchingLiveSnapshot.pathways;
    return venueDetail?.pathways ?? [];
  }, [matchingLiveSnapshot, venueDetail]);

  const zoneNameLookup = useMemo(() => {
    const m = new Map<number, string>();
    for (const z of displayZones) m.set(z.id, z.name);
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Panel
        title="Venue Templates"
        subtitle={venueDetail?.summary.description ?? 'Select one of six validated venue layouts'}
        actions={
          matchingLiveSnapshot ? (
            <StatusBadge label={`LIVE: ${matchingLiveSnapshot.simulation_id}`} tone="green" />
          ) : undefined
        }
      >
        {venuesLoading && venues.length === 0 ? (
          <LoadingState message="Loading venue templates…" />
        ) : venues.length === 0 ? (
          <EmptyState
            title="No venue templates loaded"
            description="Start the FastAPI backend on port 8010 to load venue templates."
          />
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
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
                  <span className="mono" style={{ fontSize: 11, opacity: 0.8 }}>
                    ({v.zone_count}z)
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Panel>

      <div className="grid-explorer">
        <Panel
          title="Venue Layout"
          subtitle={
            venueDetail
              ? `${venueDetail.summary.name} · ${displayZones.length} zones · ${displayPathways.length} pathways`
              : 'Loading floor plan…'
          }
        >
          {venueDetailLoading && displayZones.length === 0 ? (
            <LoadingState message="Loading venue topology…" />
          ) : displayZones.length === 0 ? (
            <EmptyState
              title="Layout unavailable"
              description="Venue topology could not be loaded."
            />
          ) : (
            <VenueFloorPlanSvg
              zones={displayZones}
              pathways={displayPathways}
              selectedZoneId={selectedZoneId}
              selectedPathwayKey={selectedPathway?.key ?? null}
              onSelectZone={(id) => {
                setSelectedZoneId(id);
                setSelectedPathway(null);
              }}
              onSelectPathway={(corridor) => {
                setSelectedPathway(corridor);
                setSelectedZoneId(null);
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
            setSelectedZoneId(id);
            setSelectedPathway(null);
          }}
          onConfigureZone={configureSimulationFromZone}
          onLaunchTargetZone={(vt, zid, pop, arr) => void launchZoneTargetedSimulation(vt, zid, pop, arr)}
          onBlockPathway={configureBlockedPathway}
          onToggleLivePathwayBlock={
            matchingLiveSnapshot
              ? (fromId, toId, blocked) => {
                  void blockPathway({ from_zone: fromId, to_zone: toId, blocked });
                }
              : undefined
          }
        />
      </div>
    </div>
  );
};
