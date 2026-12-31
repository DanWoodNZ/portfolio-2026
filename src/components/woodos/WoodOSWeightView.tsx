"use client";

import React, { useMemo, useRef, useState } from "react";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";

export interface WebWeightEntry {
  id: string;
  date: string; // YYYY-MM-DD
  weight_lbs: number;
  photo_url: string | null;
}

type RangeKey = "1M" | "2M" | "3M" | "6M" | "1Y" | "All";
const RANGES: RangeKey[] = ["1M", "2M", "3M", "6M", "1Y", "All"];

interface Props {
  entries: WebWeightEntry[];
  onBack: () => void;
  onAdd: (date: string, weightLbs: number) => void;
  onDelete: (id: string) => void;
}

function formatLongDate(iso: string): string {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function formatShortDate(iso: string): string {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatMD(iso: string): string {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3) return iso;
  return `${parts[1]}/${parts[2]}`;
}

export default function WoodOSWeightView({ entries, onBack, onAdd, onDelete }: Props) {
  const [range, setRange] = useState<RangeKey>("3M");
  const [scrubIdx, setScrubIdx] = useState<number | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [draftWeight, setDraftWeight] = useState(() =>
    entries[0] ? entries[0].weight_lbs.toFixed(1) : "248.4"
  );
  const [draftDate, setDraftDate] = useState(() => new Date().toISOString().slice(0, 10));
  const svgRef = useRef<SVGSVGElement | null>(null);

  const sortedDesc = useMemo(
    () => [...entries].sort((a, b) => (a.date < b.date ? 1 : -1)),
    [entries]
  );

  const chartEntries = useMemo(() => {
    const asc = [...sortedDesc].reverse();
    if (range === "All" || asc.length === 0) return asc;
    const monthsMap: Record<Exclude<RangeKey, "All">, number> = {
      "1M": 1,
      "2M": 2,
      "3M": 3,
      "6M": 6,
      "1Y": 12,
    };
    const last = new Date(asc[asc.length - 1].date + "T12:00:00");
    const cutoff = new Date(last);
    cutoff.setMonth(cutoff.getMonth() - monthsMap[range]);
    const filtered = asc.filter((e) => new Date(e.date + "T12:00:00") >= cutoff);
    return filtered.length >= 2 ? filtered : asc.slice(-Math.min(asc.length, 4));
  }, [sortedDesc, range]);

  const activeEntry =
    scrubIdx !== null && chartEntries[scrubIdx] ? chartEntries[scrubIdx] : sortedDesc[0];

  const { minY, maxY, points } = useMemo(() => {
    const weights = chartEntries.map((e) => e.weight_lbs);
    const low = Math.min(...(weights.length ? weights : [240]));
    const high = Math.max(...(weights.length ? weights : [270]));
    const min = Math.floor((low - 5) / 10) * 10;
    const max = Math.max(min + 20, Math.ceil((high + 5) / 10) * 10);
    const span = Math.max(1, max - min);
    const pts = chartEntries.map((e, i) => ({
      x: chartEntries.length > 1 ? (i / (chartEntries.length - 1)) * 100 : 50,
      y: 100 - ((e.weight_lbs - min) / span) * 100,
    }));
    return { minY: min, maxY: max, points: pts };
  }, [chartEntries]);

  const yTicks = useMemo(() => {
    const step = (maxY - minY) / 3;
    return [maxY, minY + step * 2, minY + step, minY].map((v) => Math.round(v));
  }, [minY, maxY]);

  const xTicks = useMemo(() => {
    if (chartEntries.length === 0) return [];
    if (chartEntries.length <= 5) return chartEntries.map((e) => formatMD(e.date));
    const n = chartEntries.length;
    return [0, Math.floor(n / 4), Math.floor(n / 2), Math.floor((n * 3) / 4), n - 1].map((i) =>
      formatMD(chartEntries[i].date)
    );
  }, [chartEntries]);

  const linePath = useMemo(() => {
    if (points.length < 2) return "";
    return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  }, [points]);

  const areaPath = useMemo(() => {
    if (!linePath || points.length < 2) return "";
    return `${linePath} L ${points[points.length - 1].x} 100 L ${points[0].x} 100 Z`;
  }, [linePath, points]);

  const updateScrubFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || points.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    let nearest = 0;
    let bestDist = Infinity;
    points.forEach((p, idx) => {
      const d = Math.abs(p.x - pct);
      if (d < bestDist) {
        bestDist = d;
        nearest = idx;
      }
    });
    setScrubIdx(nearest);
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 rounded-full bg-[#141416] hover:bg-[#1E1E22] flex items-center justify-center transition-colors"
          aria-label="Back to Schedule"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-medium text-white/90">
          {activeEntry ? formatShortDate(activeEntry.date) : "Weight Tracker"}
        </span>
        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          className="w-10 h-10 rounded-full bg-[#141416] hover:bg-[#1E1E22] flex items-center justify-center transition-colors"
          aria-label="Log weight"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Add Weight Inline Card */}
      {showAdd && (
        <div className="bg-[#141416] rounded-[20px] p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-[#8E8E93]">Weight (lbs)</span>
              <input
                type="number"
                step="0.1"
                value={draftWeight}
                onChange={(e) => setDraftWeight(e.target.value)}
                className="mt-1 w-full rounded-xl bg-black px-3 py-2.5 text-sm font-semibold tabular-nums text-white outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#8E8E93]">Date</span>
              <input
                type="date"
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
                className="mt-1 w-full rounded-xl bg-black px-3 py-2.5 text-sm font-medium text-white outline-none"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-full text-xs font-medium text-[#8E8E93] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const parsed = parseFloat(draftWeight);
                if (!Number.isNaN(parsed) && parsed > 0) {
                  onAdd(draftDate, parsed);
                  setShowAdd(false);
                }
              }}
              className="px-5 py-2 rounded-full bg-white text-black text-xs font-semibold"
            >
              Save entry
            </button>
          </div>
        </div>
      )}

      {/* Active Weight Header (Updates live as you drag across the graph!) */}
      <div>
        <p className={`text-sm font-medium ${scrubIdx !== null ? "text-[#F294C2]" : "text-[#8E8E93]"}`}>
          {scrubIdx !== null && activeEntry ? formatShortDate(activeEntry.date) : "Current weight"}
        </p>
        <div className="mt-0.5 flex items-baseline gap-1.5">
          <span className="text-[44px] leading-none font-bold tracking-[-0.03em] tabular-nums">
            {activeEntry ? activeEntry.weight_lbs.toFixed(1) : "—"}
          </span>
          <span className="text-sm font-medium text-[#8E8E93]">lbs</span>
        </div>
      </div>

      {/* Interactive Scrubbable Pink Area Line Chart */}
      <div className="select-none touch-none">
        <div className="flex gap-3 items-stretch h-[200px]">
          <div className="flex flex-col justify-between text-[11px] font-medium tabular-nums text-[#8E8E93] w-7">
            {yTicks.map((t, i) => (
              <span key={i}>{t}</span>
            ))}
          </div>
          <div className="flex-1 relative">
            <svg
              ref={svgRef}
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="w-full h-full overflow-visible cursor-ew-resize"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                updateScrubFromClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (e.buttons === 1 || e.pointerType === "mouse") {
                  if (e.buttons === 1 || scrubIdx !== null) {
                    updateScrubFromClientX(e.clientX);
                  }
                }
              }}
              onPointerUp={() => setScrubIdx(null)}
              onPointerLeave={() => setScrubIdx(null)}
            >
              <defs>
                <linearGradient id="weightPinkGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F294C2" stopOpacity="0.34" />
                  <stop offset="85%" stopColor="#F294C2" stopOpacity="0.04" />
                  <stop offset="100%" stopColor="#F294C2" stopOpacity="0" />
                </linearGradient>
              </defs>

              {[0, 33.33, 66.66, 100].map((y) => (
                <line
                  key={y}
                  x1="0"
                  y1={y}
                  x2="100"
                  y2={y}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="0.6"
                  vectorEffect="non-scaling-stroke"
                />
              ))}

              {areaPath && <path d={areaPath} fill="url(#weightPinkGrad)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#F294C2"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              )}

              {scrubIdx !== null && points[scrubIdx] && (
                <line
                  x1={points[scrubIdx].x}
                  y1="0"
                  x2={points[scrubIdx].x}
                  y2="100"
                  stroke="rgba(242,148,194,0.6)"
                  strokeWidth="1"
                  strokeDasharray="4 3"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>

            {/* Glowing Pink Scrubber Dot */}
            {scrubIdx !== null && points[scrubIdx] && (
              <div
                className="pointer-events-none absolute w-3 h-3 rounded-full bg-[#F294C2] ring-2 ring-black shadow-[0_0_12px_#F294C2]"
                style={{
                  left: `calc(${points[scrubIdx].x}% - 6px)`,
                  top: `calc(${points[scrubIdx].y}% - 6px)`,
                }}
              />
            )}
          </div>
        </div>

        <div className="mt-2.5 pl-10 flex justify-between text-[11px] font-medium tabular-nums text-[#8E8E93]">
          {xTicks.map((lbl, idx) => (
            <span key={idx}>{lbl}</span>
          ))}
        </div>
      </div>

      {/* Time Range Pills */}
      <div className="grid grid-cols-6 gap-2">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => {
              setScrubIdx(null);
              setRange(r);
            }}
            className={`h-9 rounded-full text-xs font-semibold transition-colors ${
              range === r ? "bg-[#2C2C30] text-white" : "bg-[#141416] text-[#8E8E93] hover:text-white"
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {/* Entries List */}
      <div className="space-y-3">
        <h2 className="text-[19px] font-semibold tracking-[-0.02em]">Entries</h2>
        <div className="space-y-2.5">
          {sortedDesc.map((entry) => (
            <div
              key={entry.id}
              className="group bg-[#141416] rounded-[20px] px-[18px] py-4 flex items-center justify-between"
            >
              <div>
                <p className="text-base font-semibold tabular-nums">
                  {entry.weight_lbs.toFixed(1)} lbs
                </p>
                <p className="text-xs text-[#8E8E93] mt-0.5">{formatLongDate(entry.date)}</p>
              </div>
              <button
                type="button"
                onClick={() => onDelete(entry.id)}
                className="opacity-40 group-hover:opacity-100 p-2 rounded-full text-[#8E8E93] hover:text-[#FF6B6B] transition-all"
                aria-label="Delete weight entry"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
