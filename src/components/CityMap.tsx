import React from 'react';
import type { RoadEdge, ScenarioConfig, TickSnapshot } from '../sim/types';

interface CityMapProps {
  scenario: ScenarioConfig;
  snapshot: TickSnapshot | null;
  selectedRoadId: string | null;
  onSelectRoad: (edgeId: string) => void;
  viewMode: 'student' | 'baseline';
  isPredictionPhase: boolean;
  isPlaying?: boolean;
}

function getEdgeStatus(edge: RoadEdge, isClosed: boolean) {
  if (isClosed || edge.capacityPerTick <= 0) {
    return {
      stroke: '#94A3B8',
      fill: '#F1F5F9',
      badgeText: 'CLOSED',
      textColor: '#475569',
      ratio: 0,
    };
  }
  const ratio = edge.maxQueue > 0 ? Math.min(1, edge.currentQueue / edge.maxQueue) : 0;
  if (edge.isBlocked || ratio >= 1) {
    return {
      stroke: '#DC2626',
      fill: '#FEE2E2',
      badgeText: 'BLOCKED',
      textColor: '#B91C1C',
      ratio,
    };
  }
  if (ratio >= 0.6) {
    return {
      stroke: '#D97706',
      fill: '#FEF3C7',
      badgeText: 'HIGH',
      textColor: '#B45309',
      ratio,
    };
  }
  return {
    stroke: '#0284C7',
    fill: '#E0F2FE',
    badgeText: 'NOMINAL',
    textColor: '#0369A1',
    ratio,
  };
}

// Cars are a picture of each road's queue, not individually simulated
// vehicles: a road fills with cars in proportion to its queue limit.
const CAR_LENGTH = 15;
const CAR_WIDTH = 8.5;
const CAR_PITCH = 19;
const STOP_GAP = 12;

const CAR_SHADES: Record<'nominal' | 'high' | 'blocked', string[]> = {
  nominal: ['#0284C7', '#0369A1', '#38BDF8'],
  high: ['#D97706', '#B45309', '#F59E0B'],
  blocked: ['#DC2626', '#B91C1C', '#EF4444'],
};

// Stable per-road number so each car keeps the same shade on every render.
function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

interface CarRowProps {
  idPrefix: string;
  // Where the lead car stops and the direction of travel.
  stopX: number;
  stopY: number;
  ux: number;
  uy: number;
  roadLength: number;
  count: number;
  tone: 'nominal' | 'high' | 'blocked';
}

const CarRow: React.FC<CarRowProps> = ({
  idPrefix,
  stopX,
  stopY,
  ux,
  uy,
  roadLength,
  count,
  tone,
}) => {
  const angle = (Math.atan2(uy, ux) * 180) / Math.PI;
  const seed = hashId(idPrefix);
  const shades = CAR_SHADES[tone];
  const cars: React.ReactNode[] = [];
  for (let i = 0; i < count; i += 1) {
    const d = STOP_GAP + CAR_LENGTH / 2 + i * CAR_PITCH;
    if (d + CAR_LENGTH / 2 > roadLength) break;
    const cx = stopX - ux * d;
    const cy = stopY - uy * d;
    cars.push(
      <g
        key={`${idPrefix}-car-${i}`}
        className="car-enter"
        transform={`translate(${cx}, ${cy}) rotate(${angle})`}
      >
        <rect
          x={-CAR_LENGTH / 2}
          y={-CAR_WIDTH / 2}
          width={CAR_LENGTH}
          height={CAR_WIDTH}
          rx="3"
          fill={shades[(seed + i) % shades.length]}
          stroke="#FFFFFF"
          strokeWidth="1"
        />
        <rect
          x="1.4"
          y={-CAR_WIDTH / 2 + 1.6}
          width="3.6"
          height={CAR_WIDTH - 3.2}
          rx="1.2"
          fill="#FFFFFF"
          fillOpacity="0.6"
        />
      </g>,
    );
  }
  return <g aria-hidden="true">{cars}</g>;
};

function maxCarSlots(roadLength: number): number {
  return Math.max(
    0,
    Math.floor((roadLength - STOP_GAP - 4) / CAR_PITCH),
  );
}

export const CityMap: React.FC<CityMapProps> = ({
  scenario,
  snapshot,
  selectedRoadId,
  onSelectRoad,
  viewMode,
  isPredictionPhase,
  isPlaying = false,
}) => {
  const coordMap = new Map<string, { x: number; y: number; label: string }>();
  for (const j of scenario.junctions) {
    coordMap.set(j.id, { x: j.x, y: j.y, label: j.label });
  }
  for (const ext of scenario.externalNodes ?? []) {
    coordMap.set(ext.id, { x: ext.x, y: ext.y, label: ext.label });
  }

  const closedSet = new Set(scenario.closedEdgeIds ?? []);
  const liveEdges = snapshot ? snapshot.edges : scenario.edges;
  const entryQueues = snapshot?.entryQueues ?? {};

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="font-semibold text-slate-900">
            {viewMode === 'baseline'
              ? 'Viewing: AI Teaching Baseline'
              : 'Viewing: Your Signal Plan'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            Tick {snapshot ? snapshot.tick : 0} / {scenario.totalTicks}
          </span>
          {isPredictionPhase && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-sky-700">
                Click any road to flag predicted bottleneck
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 rounded-[3px] bg-sky-600 inline-block" />
            <span>Flowing</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 rounded-[3px] bg-amber-600 inline-block" />
            <span>Queue at 60% or more</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2 rounded-[3px] bg-red-600 inline-block" />
            <span>Blocked (spillback)</span>
          </span>
          <span className="text-slate-500">
            A road full of cars is at its queue limit.
          </span>
        </div>
      </div>

      <div className="p-2 bg-slate-50/40">
        <svg
          viewBox="0 0 820 430"
          className="w-full h-auto select-none"
          role="img"
          aria-label={`${scenario.name} traffic network diagram`}
        >
          <defs>
            <pattern
              id="gridlock-grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="0.7"
              />
            </pattern>
            <marker
              id="arrow-nominal"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="9"
              markerHeight="9"
              markerUnits="userSpaceOnUse"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#0284C7" />
            </marker>
            <marker
              id="arrow-high"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="9"
              markerHeight="9"
              markerUnits="userSpaceOnUse"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#D97706" />
            </marker>
            <marker
              id="arrow-blocked"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="9"
              markerHeight="9"
              markerUnits="userSpaceOnUse"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#DC2626" />
            </marker>
            <marker
              id="arrow-closed"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="9"
              markerHeight="9"
              markerUnits="userSpaceOnUse"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#94A3B8" />
            </marker>
          </defs>

          <rect x="0" y="0" width="820" height="430" fill="url(#gridlock-grid)" />

          {/* External Source Feeder Arrows */}
          {(scenario.sources ?? []).map((src) => {
            const fromC = coordMap.get(src.id);
            const toC = coordMap.get(src.targetJunctionId);
            if (!fromC || !toC) return null;

            const dx = toC.x - fromC.x;
            const dy = toC.y - fromC.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const x1 = fromC.x + ux * 20;
            const y1 = fromC.y + uy * 20;
            const x2 = toC.x - ux * 26;
            const y2 = toC.y - uy * 26;
            const q = entryQueues[src.id] ?? 0;
            const feederLength = Math.hypot(x2 - x1, y2 - y1);
            const feederCars = Math.min(
              maxCarSlots(feederLength),
              Math.ceil(q / 2),
            );

            return (
              <g key={src.id}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#E2E8F0"
                  strokeWidth="20"
                  strokeLinecap="round"
                />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={q > 12 ? '#D97706' : '#94A3B8'}
                  strokeWidth="1.4"
                  strokeDasharray="5 7"
                  strokeLinecap="round"
                  markerEnd={q > 12 ? 'url(#arrow-high)' : 'url(#arrow-closed)'}
                  className={isPlaying ? 'lane-flow' : undefined}
                />
                <CarRow
                  idPrefix={`feeder-${src.id}`}
                  stopX={x2}
                  stopY={y2}
                  ux={ux}
                  uy={uy}
                  roadLength={feederLength}
                  count={feederCars}
                  tone={q > 12 ? 'high' : 'nominal'}
                />
                {q > 0 && (
                  <g transform={`translate(${(x1 + x2) / 2}, ${(y1 + y2) / 2 - 26})`}>
                    <rect
                      x="-26"
                      y="-9"
                      width="52"
                      height="18"
                      rx="9"
                      fill={q > 12 ? '#FEF3C7' : '#F1F5F9'}
                      stroke={q > 12 ? '#D97706' : '#CBD5E1'}
                      strokeWidth="1"
                    />
                    <text
                      textAnchor="middle"
                      dy="3.5"
                      className="font-mono text-[10px] font-semibold"
                      fill={q > 12 ? '#92400E' : '#334155'}
                    >
                      Wait: {q}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Road Edges */}
          {liveEdges.map((edge) => {
            const fromC = coordMap.get(edge.from);
            const toC = coordMap.get(edge.to);
            if (!fromC || !toC) return null;

            const isClosed = closedSet.has(edge.id) || edge.capacityPerTick <= 0;
            const status = getEdgeStatus(edge, isClosed);
            const isSelected = selectedRoadId === edge.id;
            const isBlockedRoad = status.badgeText === 'BLOCKED';

            const dx = toC.x - fromC.x;
            const dy = toC.y - fromC.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;

            const padStart = 26;
            const padEnd = edge.to.startsWith('OUT_') ? 22 : 28;
            const x1 = fromC.x + ux * padStart;
            const y1 = fromC.y + uy * padStart;
            const x2 = toC.x - ux * padEnd;
            const y2 = toC.y - uy * padEnd;
            const roadLength = Math.hypot(x2 - x1, y2 - y1);

            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;

            // Offset label perpendicular to road so horizontal/vertical/diagonal edges stay crisp
            const nx = -uy;
            const ny = ux;
            const labelDistance = isSelected ? 40 : 30;
            const labelOffset = edge.id === 'R4' ? -labelDistance + 2 : labelDistance;
            const boxX = midX + nx * labelOffset;
            const boxY = midY + ny * labelOffset;

            const markerId = isClosed
              ? 'url(#arrow-closed)'
              : isBlockedRoad
                ? 'url(#arrow-blocked)'
                : status.badgeText === 'HIGH'
                  ? 'url(#arrow-high)'
                  : 'url(#arrow-nominal)';

            const tone: 'nominal' | 'high' | 'blocked' = isBlockedRoad
              ? 'blocked'
              : status.badgeText === 'HIGH'
                ? 'high'
                : 'nominal';

            const slots = maxCarSlots(roadLength);
            const carCount = isClosed || edge.currentQueue <= 0
              ? 0
              : status.ratio >= 1
                ? slots
                : Math.min(slots, Math.max(1, Math.round(status.ratio * slots)));

            const barWidth = 54;
            const fillWidth = Math.round(barWidth * status.ratio);

            return (
              <g
                key={edge.id}
                onClick={() => !isClosed && onSelectRoad(edge.id)}
                onKeyDown={(e) => {
                  if (!isClosed && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectRoad(edge.id);
                  }
                }}
                tabIndex={isClosed ? -1 : 0}
                role="button"
                aria-label={`Road ${edge.id} from ${edge.from} to ${edge.to}, capacity ${edge.capacityPerTick} per tick, queue ${edge.currentQueue} of ${edge.maxQueue}, status ${status.badgeText}`}
                className={isClosed ? 'cursor-not-allowed' : 'cursor-pointer focus:outline-none'}
              >
                {/* Wide invisible hit target for easy clicking */}
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="transparent"
                  strokeWidth="32"
                />

                {/* Selection halo */}
                {isSelected && (
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#0F172A"
                    strokeWidth="30"
                    strokeLinecap="round"
                    strokeOpacity="0.16"
                  />
                )}

                {/* Status tint under the road surface */}
                {!isClosed && (
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={status.stroke}
                    strokeWidth="25"
                    strokeLinecap="round"
                    strokeOpacity="0.22"
                  />
                )}

                {/* Road surface */}
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isClosed ? '#CBD5E1' : '#E2E8F0'}
                  strokeWidth="20"
                  strokeLinecap="round"
                />

                {/* Lane line: drifts along the road while playing, still when jammed */}
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isClosed ? '#94A3B8' : '#FFFFFF'}
                  strokeWidth="1.4"
                  strokeDasharray={isClosed ? '6 6' : '5 7'}
                  strokeLinecap="round"
                  markerEnd={markerId}
                  className={isPlaying && !isClosed && !isBlockedRoad ? 'lane-flow' : undefined}
                />

                {/* Cars fill the road back from the stop line in proportion to its queue limit */}
                {carCount > 0 && (
                  <CarRow
                    idPrefix={edge.id}
                    stopX={x2}
                    stopY={y2}
                    ux={ux}
                    uy={uy}
                    roadLength={roadLength}
                    count={carCount}
                    tone={tone}
                  />
                )}

                {/* Spillback physical block bar near upstream entrance */}
                {isBlockedRoad && (
                  <g transform={`translate(${x1 + ux * 5}, ${y1 + uy * 5})`}>
                    <line
                      x1={-nx * 14}
                      y1={-ny * 14}
                      x2={nx * 14}
                      y2={ny * 14}
                      stroke="#DC2626"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {/* Road label: compact pill, full card only for the selected road */}
                <g transform={`translate(${boxX}, ${boxY})`}>
                  {isSelected ? (
                    <>
                      <rect
                        x="-40"
                        y="-22"
                        width="80"
                        height="44"
                        rx="6"
                        fill="#FFFFFF"
                        stroke="#0F172A"
                        strokeWidth="2"
                      />
                      <text
                        x="-33"
                        y="-7"
                        className="font-mono text-[11px] font-semibold"
                        fill="#0F172A"
                      >
                        {edge.id}
                      </text>
                      <text
                        x="33"
                        y="-7"
                        textAnchor="end"
                        className="font-mono text-[10px] font-semibold"
                        fill={status.textColor}
                      >
                        {isClosed ? 'CLOSED' : `${edge.capacityPerTick}/t`}
                      </text>

                      {!isClosed ? (
                        <>
                          <rect x="-33" y="0" width={barWidth} height="6" rx="3" fill="#E2E8F0" />
                          <rect
                            x="-33"
                            y="0"
                            width={fillWidth}
                            height="6"
                            rx="3"
                            fill={status.stroke}
                          />
                          <text
                            x="-33"
                            y="16"
                            className="font-mono text-[9.5px]"
                            fill="#475569"
                          >
                            Q {edge.currentQueue}/{edge.maxQueue}
                          </text>
                          <text
                            x="33"
                            y="16"
                            textAnchor="end"
                            className="font-mono text-[9px] font-semibold"
                            fill={status.textColor}
                          >
                            {isBlockedRoad ? 'BLK' : status.badgeText === 'HIGH' ? 'HIGH' : 'OK'}
                          </text>
                        </>
                      ) : (
                        <text
                          x="0"
                          y="12"
                          textAnchor="middle"
                          className="font-mono text-[9.5px] font-medium"
                          fill="#64748B"
                        >
                          0/tick · Detour
                        </text>
                      )}
                    </>
                  ) : (
                    <>
                      <rect
                        x="-31"
                        y="-10"
                        width="62"
                        height="20"
                        rx="10"
                        fill="#FFFFFF"
                        stroke={status.stroke}
                        strokeWidth="1.2"
                      />
                      <text
                        x="-22"
                        dy="3.5"
                        className="font-mono text-[10.5px] font-semibold"
                        fill="#0F172A"
                      >
                        {edge.id}
                      </text>
                      <text
                        x="24"
                        dy="3.5"
                        textAnchor="end"
                        className="font-mono text-[9.5px] font-semibold"
                        fill={status.textColor}
                      >
                        {isClosed ? 'shut' : `${edge.capacityPerTick}/t`}
                      </text>
                    </>
                  )}

                  {/* Only show subtle bottleneck badge when hintsEnabled AND already past prediction */}
                  {scenario.hintsEnabled && !isPredictionPhase && edge.isBottleneck && (
                    <g transform={`translate(0, ${isSelected ? -29 : -17})`}>
                      <rect x="-34" y="-7" width="68" height="14" rx="3" fill="#0F172A" />
                      <text
                        textAnchor="middle"
                        dy="3"
                        className="font-mono text-[8.5px] font-semibold"
                        fill="#FFFFFF"
                      >
                        BOTTLENECK
                      </text>
                    </g>
                  )}
                </g>
              </g>
            );
          })}

          {/* External Source / Sink Nodes */}
          {(scenario.externalNodes ?? []).map((ext) => (
            <g key={ext.id} transform={`translate(${ext.x}, ${ext.y})`}>
              <rect
                x="-46"
                y="-16"
                width="92"
                height="32"
                rx="6"
                fill={ext.kind === 'source' ? '#F8FAFC' : '#F1F5F9'}
                stroke="#94A3B8"
                strokeWidth="1.2"
              />
              <text
                textAnchor="middle"
                dy="-1"
                className="font-mono text-[10px] font-semibold"
                fill="#0F172A"
              >
                {ext.id}
              </text>
              <text
                textAnchor="middle"
                dy="11"
                className="font-mono text-[9px]"
                fill="#475569"
              >
                {ext.kind === 'source' ? `${ext.baseRatePerTick ?? 0}/tick` : 'EXIT'}
              </text>
            </g>
          ))}

          {/* Junction Nodes (J1-J5) */}
          {scenario.junctions.map((j) => {
            const outEdges = liveEdges.filter((e) => e.from === j.id);
            const isJunctionBoxBlocked = outEdges.some((e) => e.isBlocked);

            return (
              <g key={j.id} transform={`translate(${j.x}, ${j.y})`}>
                <circle
                  r="23"
                  fill={isJunctionBoxBlocked ? '#FEF2F2' : '#FFFFFF'}
                  stroke={isJunctionBoxBlocked ? '#DC2626' : '#0F172A'}
                  strokeWidth={isJunctionBoxBlocked ? '2.5' : '2'}
                />
                <text
                  textAnchor="middle"
                  dy="4"
                  className="font-display text-[13px] font-bold"
                  fill={isJunctionBoxBlocked ? '#B91C1C' : '#0F172A'}
                >
                  {j.id}
                </text>
                {isJunctionBoxBlocked && (
                  <text
                    textAnchor="middle"
                    dy="36"
                    className="font-mono text-[9.5px] font-semibold"
                    fill="#B91C1C"
                  >
                    BOX LOCKED
                  </text>
                )}
              </g>
            );
          })}

          {/* Emergency Vehicle Marker */}
          {snapshot?.emergencyPosition && (
            <g
              transform={`translate(${snapshot.emergencyPosition.x}, ${snapshot.emergencyPosition.y})`}
            >
              {isPlaying && snapshot.emergencyPosition.status === 'in_transit' && (
                <circle r="16" fill="none" stroke="#DC2626" strokeWidth="2" className="ems-pulse" />
              )}
              <rect
                x="-15"
                y="-15"
                width="30"
                height="30"
                rx="7"
                fill={
                  snapshot.emergencyPosition.status === 'arrived'
                    ? '#059669'
                    : '#DC2626'
                }
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
              <path
                d="M -6 0 H 6 M 0 -6 V 6"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <text
                y="-20"
                textAnchor="middle"
                className="font-mono text-[9.5px] font-semibold"
                fill="#0F172A"
              >
                {snapshot.emergencyPosition.status === 'arrived' ? 'EMS ARRIVED' : 'EMS'}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
