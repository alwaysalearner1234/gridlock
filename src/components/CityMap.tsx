import React from 'react';
import type { RoadEdge, ScenarioConfig, TickSnapshot } from '../sim/types';

interface CityMapProps {
  scenario: ScenarioConfig;
  snapshot: TickSnapshot | null;
  selectedRoadId: string | null;
  onSelectRoad: (edgeId: string) => void;
  viewMode: 'student' | 'baseline';
  isPredictionPhase: boolean;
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

export const CityMap: React.FC<CityMapProps> = ({
  scenario,
  snapshot,
  selectedRoadId,
  onSelectRoad,
  viewMode,
  isPredictionPhase,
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

        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 inline-block" />
            <span>Nominal</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-600 inline-block" />
            <span>&ge;60% High</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" />
            <span>Blocked (Spillback)</span>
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
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#0284C7" />
            </marker>
            <marker
              id="arrow-high"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#D97706" />
            </marker>
            <marker
              id="arrow-blocked"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#DC2626" />
            </marker>
            <marker
              id="arrow-closed"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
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

            return (
              <g key={src.id}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={q > 12 ? '#D97706' : '#64748B'}
                  strokeWidth="3"
                  strokeDasharray="6 4"
                  markerEnd={q > 12 ? 'url(#arrow-high)' : 'url(#arrow-closed)'}
                />
                {q > 0 && (
                  <g transform={`translate(${(x1 + x2) / 2}, ${(y1 + y2) / 2 - 14})`}>
                    <rect
                      x="-26"
                      y="-9"
                      width="52"
                      height="18"
                      rx="4"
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

            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;

            // Offset label perpendicular to road so horizontal/vertical/diagonal edges stay crisp
            const nx = -uy;
            const ny = ux;
            const labelOffset = edge.id === 'R4' ? -24 : 26;
            const boxX = midX + nx * labelOffset;
            const boxY = midY + ny * labelOffset;

            const markerId = isClosed
              ? 'url(#arrow-closed)'
              : status.badgeText === 'BLOCKED'
                ? 'url(#arrow-blocked)'
                : status.badgeText === 'HIGH'
                  ? 'url(#arrow-high)'
                  : 'url(#arrow-nominal)';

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
                  strokeWidth="28"
                />

                {/* Selection halo */}
                {isSelected && (
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#0F172A"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeOpacity="0.18"
                  />
                )}

                {/* Road base casing */}
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isClosed ? '#CBD5E1' : '#E2E8F0'}
                  strokeWidth="10"
                  strokeLinecap="round"
                />

                {/* Active road flow line */}
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={status.stroke}
                  strokeWidth={isSelected ? '5.5' : '4'}
                  strokeDasharray={isClosed ? '6 6' : undefined}
                  strokeLinecap="round"
                  markerEnd={markerId}
                />

                {/* Spillback physical block bar near upstream entrance */}
                {status.badgeText === 'BLOCKED' && (
                  <g transform={`translate(${x1 + ux * 10}, ${y1 + uy * 10})`}>
                    <line
                      x1={-nx * 10}
                      y1={-ny * 10}
                      x2={nx * 10}
                      y2={ny * 10}
                      stroke="#DC2626"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {/* Road ID & Live Queue Bar Card */}
                <g transform={`translate(${boxX}, ${boxY})`}>
                  <rect
                    x="-40"
                    y="-22"
                    width="80"
                    height="44"
                    rx="6"
                    fill="#FFFFFF"
                    stroke={isSelected ? '#0F172A' : status.stroke}
                    strokeWidth={isSelected ? '2' : '1.2'}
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
                      <rect
                        x="-33"
                        y="0"
                        width={barWidth}
                        height="6"
                        rx="3"
                        fill="#E2E8F0"
                      />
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
                        {status.badgeText === 'BLOCKED'
                          ? 'BLK'
                          : status.badgeText === 'HIGH'
                            ? 'HIGH'
                            : 'OK'}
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

                  {/* Only show subtle bottleneck badge when hintsEnabled AND already past prediction */}
                  {scenario.hintsEnabled && !isPredictionPhase && edge.isBottleneck && (
                    <g transform="translate(0, -29)">
                      <rect
                        x="-34"
                        y="-7"
                        width="68"
                        height="14"
                        rx="3"
                        fill="#0F172A"
                      />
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
