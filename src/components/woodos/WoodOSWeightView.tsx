"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";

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

export default function WoodOSWeightView({ entries, onAdd, onDelete }: Props) {
  const [range, setRange] = useState<RangeKey>("3M");
  const [scrubIdx, setScrubIdx] = useState<number | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [baselineId, setBaselineId] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem("woodOS.weightBaselineId") || "";
    } catch {
      return "";
    }
  });
  const [draftWeight, setDraftWeight] = useState(() =>
    entries[0] ? entries[0].weight_lbs.toFixed(1) : "248.4"
  );
  const [draftDate, setDraftDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [calMonthDate, setCalMonthDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const datePickerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!datePickerOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (datePickerRef.current && !datePickerRef.current.contains(e.target as Node)) {
        setDatePickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, [datePickerOpen]);

  const sortedDesc = useMemo(
    () => [...entries].sort((a, b) => (a.date < b.date ? 1 : -1)),
    [entries]
  );

  const { chartEntries, windowStartMs, windowEndMs, bridgeStartWeight, rangeCaption } = useMemo(() => {
    const asc = [...sortedDesc].reverse();
    if (asc.length === 0) {
      return {
        chartEntries: asc,
        windowStartMs: 0,
        windowEndMs: 86400000,
        bridgeStartWeight: null as number | null,
        rangeCaption: "No entries",
      };
    }
    const toMs = (iso: string) => new Date(iso + "T12:00:00").getTime();
    const firstMs = toMs(asc[0].date);
    const lastMs = toMs(asc[asc.length - 1].date);

    const fmtDate = (ms: number, includeYear: boolean) => {
      const d = new Date(ms);
      return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        ...(includeYear ? { year: "2-digit" } : {}),
      });
    };

    if (range === "All") {
      const endMs = Math.max(lastMs, firstMs + 86400000);
      return {
        chartEntries: asc,
        windowStartMs: firstMs,
        windowEndMs: endMs,
        bridgeStartWeight: null as number | null,
        rangeCaption: `${fmtDate(firstMs, true)} – ${fmtDate(lastMs, true)} · ${asc.length} logs`,
      };
    }

    const monthsMap: Record<Exclude<RangeKey, "All">, number> = {
      "1M": 1,
      "2M": 2,
      "3M": 3,
      "6M": 6,
      "1Y": 12,
    };
    const endDate = new Date(lastMs);
    const startDate = new Date(endDate);
    startDate.setMonth(startDate.getMonth() - monthsMap[range]);
    const startMs = startDate.getTime();
    const endMs = Math.max(lastMs, startMs + 86400000);

    const inWindow = asc.filter((e) => {
      const t = toMs(e.date);
      return t >= startMs && t <= endMs;
    });

    // Find immediately preceding entry before startMs to draw a smooth dashed trend bridge
    // across empty months (like Apple Health) so 6M and 1Y visibly zoom out without blank voids!
    let prevBefore: WebWeightEntry | null = null;
    for (let i = asc.length - 1; i >= 0; i--) {
      if (toMs(asc[i].date) < startMs) {
        prevBefore = asc[i];
        break;
      }
    }

    let bridgeW: number | null = null;
    if (prevBefore && inWindow.length > 0) {
      const t0 = toMs(prevBefore.date);
      const t1 = toMs(inWindow[0].date);
      if (t1 > t0 && t1 > startMs) {
        const frac = (startMs - t0) / (t1 - t0);
        bridgeW = prevBefore.weight_lbs + (inWindow[0].weight_lbs - prevBefore.weight_lbs) * frac;
      }
    }

    const showYr = range === "1Y";
    const caption = `${fmtDate(startMs, showYr)} – ${fmtDate(lastMs, showYr)} · ${inWindow.length} ${
      inWindow.length === 1 ? "log" : "logs"
    }`;

    return {
      chartEntries: inWindow,
      windowStartMs: startMs,
      windowEndMs: endMs,
      bridgeStartWeight: bridgeW,
      rangeCaption: caption,
    };
  }, [sortedDesc, range]);

  const activeEntry =
    scrubIdx !== null && chartEntries[scrubIdx] ? chartEntries[scrubIdx] : sortedDesc[0];

  const { minY, maxY, points, bridgeStartPt } = useMemo(() => {
    const weights = chartEntries.map((e) => e.weight_lbs);
    if (bridgeStartWeight !== null) weights.push(bridgeStartWeight);
    const low = Math.min(...(weights.length ? weights : [240]));
    const high = Math.max(...(weights.length ? weights : [270]));
    const min = Math.floor((low - 5) / 10) * 10;
    const max = Math.max(min + 20, Math.ceil((high + 5) / 10) * 10);
    const spanY = Math.max(1, max - min);
    const spanX = Math.max(1, windowEndMs - windowStartMs);
    const pts = chartEntries.map((e) => {
      const t = new Date(e.date + "T12:00:00").getTime();
      const normX = Math.max(0, Math.min(1, (t - windowStartMs) / spanX));
      return {
        x: normX * 100,
        y: 100 - ((e.weight_lbs - min) / spanY) * 100,
      };
    });
    const bPt =
      bridgeStartWeight !== null && pts.length > 0 && pts[0].x > 1.5
        ? { x: 0, y: 100 - ((bridgeStartWeight - min) / spanY) * 100 }
        : null;
    return { minY: min, maxY: max, points: pts, bridgeStartPt: bPt };
  }, [chartEntries, windowStartMs, windowEndMs, bridgeStartWeight]);

  const yTicks = useMemo(() => {
    const step = (maxY - minY) / 3;
    return [maxY, minY + step * 2, minY + step, minY].map((v) => Math.round(v));
  }, [minY, maxY]);

  const xTicks = useMemo(() => {
    const span = Math.max(1, windowEndMs - windowStartMs);
    const multiYear = range === "All" && span > 365 * 2 * 86400 * 1000;
    const multiMonth = span > 150 * 86400 * 1000;
    return [0, 1, 2, 3, 4].map((i) => {
      const d = new Date(windowStartMs + span * (i / 4));
      if (multiYear) return String(d.getFullYear());
      if (multiMonth) return d.toLocaleDateString("en-US", { month: "short" });
      return `${d.getMonth() + 1}/${d.getDate()}`;
    });
  }, [windowStartMs, windowEndMs, range]);

  const linePath = useMemo(() => {
    if (points.length < 2) return "";
    return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  }, [points]);

  const areaPath = useMemo(() => {
    if (!linePath || points.length < 2) return "";
    return `${linePath} L ${points[points.length - 1].x} 100 L ${points[0].x} 100 Z`;
  }, [linePath, points]);

  const rangeDelta = useMemo(() => {
    if (chartEntries.length < 2) return 0;
    return chartEntries[chartEntries.length - 1].weight_lbs - chartEntries[0].weight_lbs;
  }, [chartEntries]);

  const lowestWeight = useMemo(
    () => (sortedDesc.length ? Math.min(...sortedDesc.map((e) => e.weight_lbs)) : 0),
    [sortedDesc]
  );

  const highestWeight = useMemo(
    () => (sortedDesc.length ? Math.max(...sortedDesc.map((e) => e.weight_lbs)) : 0),
    [sortedDesc]
  );

  const baselineEntry = useMemo(() => {
    if (baselineId) {
      const match = sortedDesc.find((e) => e.id === baselineId);
      if (match) return match;
    }
    return sortedDesc[sortedDesc.length - 1] || null;
  }, [sortedDesc, baselineId]);

  const progressSinceBaseline = useMemo(() => {
    if (!baselineEntry || !activeEntry) return null;
    const delta = activeEntry.weight_lbs - baselineEntry.weight_lbs;
    const pct = baselineEntry.weight_lbs > 0 ? Math.abs(delta / baselineEntry.weight_lbs) * 100 : 0;
    const d1 = new Date(baselineEntry.date + "T12:00:00").getTime();
    const d2 = new Date(activeEntry.date + "T12:00:00").getTime();
    const days = Math.round(Math.abs(d2 - d1) / (1000 * 60 * 60 * 24));
    const span =
      days === 0
        ? ""
        : days < 14
          ? `${days}d`
          : days < 60
            ? `${Math.floor(days / 7)}w`
            : `${Math.max(1, Math.round(days / 30.4))} mo`;
    return { delta, pct, span, isLoss: delta <= 0 };
  }, [baselineEntry, activeEntry]);

  const handleSelectBaseline = (id: string) => {
    setBaselineId(id);
    try {
      window.localStorage.setItem("woodOS.weightBaselineId", id);
    } catch {
      // ignore storage errors
    }
  };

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
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={`text-sm font-medium ${scrubIdx !== null ? "text-[#F294C2]" : "text-[#8E8E93]"}`}>
            {scrubIdx !== null && activeEntry
              ? `Weight on ${formatShortDate(activeEntry.date)}`
              : "Current weight"}
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-4xl lg:text-[48px] leading-none font-bold tracking-[-0.03em] tabular-nums">
              {activeEntry ? activeEntry.weight_lbs.toFixed(1) : "—"}
            </span>
            <span className="text-base font-medium text-[#8E8E93]">lbs</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-[#141416] p-1 rounded-full gap-1">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setScrubIdx(null);
                  setRange(r);
                }}
                className={`px-3 h-8 rounded-full text-xs font-semibold transition-colors ${
                  range === r ? "bg-[#2C2C30] text-white" : "text-[#8E8E93] hover:text-white"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="h-10 px-4 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Log weight
          </button>
        </div>
      </div>

      {showAdd && (
        <div className="bg-[#141416] rounded-[20px] p-5 flex flex-wrap items-end gap-3">
          <label className="block flex-1 min-w-[140px]">
            <span className="text-xs text-[#8E8E93]">Weight (lbs)</span>
            <input
              type="number"
              step="0.1"
              value={draftWeight}
              onChange={(e) => setDraftWeight(e.target.value)}
              className="mt-1 w-full h-10 rounded-xl bg-[#1B1B1F] px-3 text-sm font-semibold tabular-nums text-white outline-none"
            />
          </label>
          <div className="block flex-1 min-w-[175px] relative" ref={datePickerRef}>
            <span className="text-xs text-[#8E8E93]">Date</span>
            <button
              type="button"
              onClick={() => {
                const parts = draftDate.split("-").map(Number);
                if (parts.length === 3) {
                  setCalMonthDate(new Date(parts[0], parts[1] - 1, 1));
                }
                setDatePickerOpen((v) => !v);
              }}
              className="mt-1 w-full h-10 rounded-xl bg-[#1B1B1F] hover:bg-white/[0.08] px-3 text-sm font-medium text-white flex items-center justify-between transition-colors"
            >
              <span className="tabular-nums">{formatShortDate(draftDate)}</span>
              <Calendar className="w-4 h-4 text-[#8E8E93]" />
            </button>

            {datePickerOpen && (() => {
              const year = calMonthDate.getFullYear();
              const month = calMonthDate.getMonth();
              const firstWeekday = new Date(year, month, 1).getDay();
              const daysInMonth = new Date(year, month + 1, 0).getDate();
              const cells: Array<number | null> = [
                ...Array.from({ length: firstWeekday }, () => null),
                ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
              ];
              const todayIso = new Date().toISOString().slice(0, 10);
              const monthLabel = calMonthDate.toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
              });

              return (
                <div className="absolute left-0 top-[72px] z-40 w-[280px] rounded-[22px] bg-[#141416] p-4 shadow-2xl border border-white/[0.08] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">{monthLabel}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCalMonthDate(new Date(year, month - 1, 1))}
                        className="w-7 h-7 rounded-full bg-[#1B1B1F] hover:bg-white/10 flex items-center justify-center text-white"
                        aria-label="Previous month"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCalMonthDate(new Date(year, month + 1, 1))}
                        className="w-7 h-7 rounded-full bg-[#1B1B1F] hover:bg-white/10 flex items-center justify-center text-white"
                        aria-label="Next month"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#8E8E93]">
                    {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                      <span key={i} className="py-1">
                        {d}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {cells.map((day, idx) => {
                      if (day === null) return <span key={idx} className="h-8" />;
                      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                      const isSel = iso === draftDate;
                      const isToday = iso === todayIso;
                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => {
                            setDraftDate(iso);
                            setDatePickerOpen(false);
                          }}
                          className={`h-8 rounded-full text-xs font-medium tabular-nums transition-colors ${
                            isSel
                              ? "bg-[#F294C2] text-[#141416] font-bold"
                              : isToday
                              ? "bg-[#1B1B1F] text-[#F294C2] font-semibold"
                              : "text-white hover:bg-white/[0.08]"
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setDraftDate(todayIso);
                        const now = new Date();
                        setCalMonthDate(new Date(now.getFullYear(), now.getMonth(), 1));
                        setDatePickerOpen(false);
                      }}
                      className="text-xs font-semibold text-[#F294C2] hover:opacity-80"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setDatePickerOpen(false)}
                      className="text-xs font-medium text-[#8E8E93] hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
          <button
            type="button"
            onClick={() => {
              const parsed = parseFloat(draftWeight);
              if (!Number.isNaN(parsed) && parsed > 0) {
                onAdd(draftDate, parsed);
                setShowAdd(false);
              }
            }}
            className="h-10 px-5 rounded-xl bg-white text-black text-xs font-semibold"
          >
            Save entry
          </button>
        </div>
      )}

      {/* Wide Interactive Scrubbable Pink Chart Card */}
      <div className="bg-[#141416] rounded-[24px] p-6 select-none touch-none">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-medium text-[#8E8E93] tabular-nums">
            {rangeCaption}
          </span>
          <span
            className={`text-xs font-semibold tabular-nums ${
              rangeDelta <= 0 ? "text-[#8EC65A]" : "text-[#F294C2]"
            }`}
          >
            {rangeDelta > 0 ? "+" : ""}
            {rangeDelta.toFixed(1)} lbs ({range})
          </span>
        </div>

        <div className="flex gap-4 items-stretch h-[240px]">
          <div className="flex flex-col justify-between text-[11px] font-medium tabular-nums text-[#8E8E93] w-8">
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
                  updateScrubFromClientX(e.clientX);
                }
              }}
              onPointerUp={() => setScrubIdx(null)}
              onPointerLeave={() => setScrubIdx(null)}
            >
              <defs>
                <linearGradient id="weightPinkDesktop" x1="0" y1="0" x2="0" y2="1">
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
                  stroke="rgba(142,142,147,0.18)"
                  strokeWidth="0.7"
                  vectorEffect="non-scaling-stroke"
                />
              ))}

              {bridgeStartPt && points.length > 0 && (
                <>
                  <path
                    d={`M ${bridgeStartPt.x} ${bridgeStartPt.y} L ${points[0].x} ${points[0].y} L ${points[0].x} 100 L 0 100 Z`}
                    fill="url(#weightPinkDesktop)"
                    opacity="0.35"
                  />
                  <line
                    x1={bridgeStartPt.x}
                    y1={bridgeStartPt.y}
                    x2={points[0].x}
                    y2={points[0].y}
                    stroke="#F294C2"
                    strokeOpacity="0.45"
                    strokeWidth="1.8"
                    strokeDasharray="4 4"
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              )}
              {areaPath && <path d={areaPath} fill="url(#weightPinkDesktop)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#F294C2"
                  strokeWidth="2.2"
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

            {points.length <= 14 &&
              points.map((p, idx) => (
                <div
                  key={idx}
                  className="pointer-events-none absolute w-2 h-2 rounded-full bg-[#F294C2]"
                  style={{
                    left: `calc(${p.x}% - 4px)`,
                    top: `calc(${p.y}% - 4px)`,
                  }}
                />
              ))}

            {scrubIdx !== null && points[scrubIdx] && (
              <div
                className="pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-[#F294C2] ring-2 ring-[#F294C2]/35 shadow-[0_0_14px_#F294C2]"
                style={{
                  left: `calc(${points[scrubIdx].x}% - 7px)`,
                  top: `calc(${points[scrubIdx].y}% - 7px)`,
                }}
              />
            )}
          </div>
        </div>

        <div className="mt-3 pl-12 flex justify-between text-[11px] font-medium tabular-nums text-[#8E8E93]">
          {xTicks.map((lbl, idx) => (
            <span key={idx}>{lbl}</span>
          ))}
        </div>
      </div>

      {/* Bottom Desktop 2-Column Split: Weight Lost Since Entry + Stats | Entries */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="space-y-3">
          {baselineEntry && activeEntry && progressSinceBaseline && (
            <div className="bg-[#141416] rounded-[22px] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#8E8E93]">
                  {Math.abs(progressSinceBaseline.delta) < 0.05
                    ? "No change"
                    : progressSinceBaseline.isLoss
                      ? "Weight lost"
                      : "Weight gained"}
                </p>
                <div className="relative">
                  <select
                    aria-label="Start entry for weight loss calculation"
                    value={baselineEntry.id}
                    onChange={(e) => handleSelectBaseline(e.target.value)}
                    className="appearance-none bg-[#1B1B1F] hover:bg-white/[0.1] rounded-full pl-3 pr-7 h-7 text-[11.5px] font-semibold text-white outline-none cursor-pointer"
                  >
                    {sortedDesc.map((e) => (
                      <option key={e.id} value={e.id}>
                        Since {formatShortDate(e.date)} ({e.weight_lbs.toFixed(1)} lbs)
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-[#8E8E93] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="flex items-baseline gap-2.5 tabular-nums">
                <p
                  className={`text-3xl font-bold tracking-[-0.03em] ${
                    progressSinceBaseline.isLoss ? "text-[#8EC65A]" : "text-[#F294C2]"
                  }`}
                >
                  {Math.abs(progressSinceBaseline.delta) < 0.05
                    ? "0.0 lbs"
                    : progressSinceBaseline.isLoss
                      ? `-${Math.abs(progressSinceBaseline.delta).toFixed(1)} lbs`
                      : `+${progressSinceBaseline.delta.toFixed(1)} lbs`}
                </p>
                {progressSinceBaseline.pct >= 0.1 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      progressSinceBaseline.isLoss
                        ? "bg-[#8EC65A]/15 text-[#8EC65A]"
                        : "bg-[#F294C2]/15 text-[#F294C2]"
                    }`}
                  >
                    {progressSinceBaseline.pct.toFixed(1)}%
                  </span>
                )}
              </div>

              <p className="text-xs text-[#8E8E93] tabular-nums">
                {baselineEntry.weight_lbs.toFixed(1)} → {activeEntry.weight_lbs.toFixed(1)} lbs
                {progressSinceBaseline.span ? ` · ${progressSinceBaseline.span}` : ""}
              </p>
            </div>
          )}

          <div className="bg-[#141416] rounded-[20px] p-5">
            <p className="text-xs text-[#8E8E93]">Total entries logged</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{sortedDesc.length}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#141416] rounded-[20px] p-5">
              <p className="text-xs text-[#8E8E93]">All-time low</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#8EC65A]">
                {lowestWeight.toFixed(1)}
              </p>
            </div>
            <div className="bg-[#141416] rounded-[20px] p-5">
              <p className="text-xs text-[#8E8E93]">All-time high</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#F294C2]">
                {highestWeight.toFixed(1)}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 bg-[#141416] rounded-[22px] overflow-hidden divide-y divide-white/5">
          <div className="px-5 py-3.5 text-sm font-semibold">Entries</div>
          <div className="max-h-[420px] overflow-y-auto divide-y divide-white/5">
            {sortedDesc.map((entry) => (
              <div
                key={entry.id}
                className="group px-5 py-3.5 flex items-center justify-between hover:bg-white/[0.02]"
              >
                <div>
                  <p className="text-sm font-semibold tabular-nums">
                    {entry.weight_lbs.toFixed(1)} lbs
                  </p>
                  <p className="text-xs text-[#8E8E93]">{formatLongDate(entry.date)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onDelete(entry.id)}
                  className="opacity-30 group-hover:opacity-100 p-1.5 text-[#8E8E93] hover:text-[#FF6B6B]"
                  aria-label="Delete weight entry"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
