"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BedDouble,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Flame,
  Lock,
  Moon,
  NotebookText,
  Plus,
  RefreshCw,
  Scale,
  Sunrise,
  Trash2,
  User,
  Wallet,
} from "lucide-react";
import WoodOSPinGate, { WoodOSLogoSVG } from "./WoodOSPinGate";
import WoodOSWeightView, { WebWeightEntry } from "./WoodOSWeightView";
import WoodOSBooksView, { WebBookItem } from "./WoodOSBooksView";
import seedBooks from "@/data/woodos/seed-books.json";
import seedWeights from "@/data/woodos/seed-weights.json";

type TabKey = "schedule" | "sleep" | "notes" | "finances" | "account";
type SubView = null | "weight" | "books" | "steps";

interface WebNote {
  id: string;
  title: string;
  body: string;
  category: "fun" | "work" | "life";
  updated_at: string;
}

interface WebHabit {
  id: string;
  title: string;
  completed: boolean;
}

interface WebTask {
  id: string;
  title: string;
  is_completed: boolean;
}

const DEFAULT_NOTES: WebNote[] = [
  {
    id: "note-1",
    title: "Movies & TV",
    category: "fun",
    updated_at: "2026-10-15T12:00:00Z",
    body: "Shows:\n- from\n- for all mankind\n- yellowjackets\n- euphoria\n\nComedy:\n- Waiting\n- Scary Movie\n- Phenomenon",
  },
  {
    id: "note-2",
    title: "To do",
    category: "work",
    updated_at: "2026-10-15T12:00:00Z",
    body: "- Connect unified Supabase schema\n- Review WoodOS mobile build\n- Sync WoodFinancial snapshots",
  },
  {
    id: "note-3",
    title: "Projects",
    category: "work",
    updated_at: "2026-10-15T12:00:00Z",
    body: "WoodOS (iOS + Web)\n- Book & Weight trackers\n- Sleep & rotary alarm\n- WoodFinancial overview",
  },
  {
    id: "note-4",
    title: "Baby names",
    category: "life",
    updated_at: "2026-10-15T12:00:00Z",
    body: "- Nora\n- Clara\n- Theo\n- Julian",
  },
];

const DEFAULT_HABITS: WebHabit[] = [
  { id: "h1", title: "Drink TMRW", completed: true },
  { id: "h2", title: "Workout", completed: false },
  { id: "h3", title: "Drink water", completed: false },
  { id: "h4", title: "Take supps", completed: true },
];

const DEFAULT_TASKS: WebTask[] = [
  { id: "t1", title: "Finish onboarding", is_completed: false },
  { id: "t2", title: "Update Figma plan pages", is_completed: false },
];

const SAMPLE_FINANCE = {
  netWorth: 142650,
  monthlyIncome: 11400,
  monthlyExpenses: 7820,
  monthlySurplus: 3580,
  totalDebt: 28400,
  totalAssets: 171050,
  debts: [
    { id: "d1", name: "Auto Loan", type: "Loans", balance: 18400, startingBalance: 26000, minimumPayment: 520, monthsRemaining: 36 },
    { id: "d2", name: "Sapphire Reserve", type: "Credit cards", balance: 4200, startingBalance: 6500, minimumPayment: 450, monthsRemaining: 10 },
    { id: "d3", name: "Home Improvement", type: "Installments", balance: 5800, startingBalance: 9600, minimumPayment: 450, monthsRemaining: 13 },
  ],
  investments: [
    { id: "i1", name: "401(k) Retirement", category: "Retirement", currentValue: 96400, monthlyContribution: 1250 },
    { id: "i2", name: "Brokerage Index", category: "Stocks", currentValue: 48250, monthlyContribution: 600 },
    { id: "i3", name: "High-Yield Savings", category: "Cash", currentValue: 26400, monthlyContribution: 400 },
  ],
};

function fmtCurrency(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

export default function WoodOSClientRoot({
  initialAuthenticated,
}: {
  initialAuthenticated: boolean;
}) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [tab, setTab] = useState<TabKey>("schedule");
  const [subView, setSubView] = useState<SubView>(null);
  const [supabaseSynced, setSupabaseSynced] = useState(false);

  const [books, setBooks] = useState<WebBookItem[]>(seedBooks as WebBookItem[]);
  const [weights, setWeights] = useState<WebWeightEntry[]>(seedWeights as WebWeightEntry[]);
  const [notes, setNotes] = useState<WebNote[]>(DEFAULT_NOTES);
  const [habits, setHabits] = useState<WebHabit[]>(DEFAULT_HABITS);
  const [tasks, setTasks] = useState<WebTask[]>(DEFAULT_TASKS);
  const [finance, setFinance] = useState(SAMPLE_FINANCE);

  // Notes UI state
  const [noteFilter, setNoteFilter] = useState<"all" | "work" | "life" | "fun">("all");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // Tasks/Habits quick add
  const [addingTask, setAddingTask] = useState(false);
  const [newTaskText, setNewTaskText] = useState("");
  const [addingHabit, setAddingHabit] = useState(false);
  const [newHabitText, setNewHabitText] = useState("");

  // Finance sub-tab
  const [financeTab, setFinanceTab] = useState<"overview" | "debt" | "assets">("overview");

  // Sync helper
  const pushSync = (payload: Record<string, unknown>) => {
    void fetch("/api/os/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
  };

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/os/sync", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        setSupabaseSynced(Boolean(data.supabaseSynced));
        if (Array.isArray(data.books) && data.books.length) setBooks(data.books);
        if (Array.isArray(data.weights) && data.weights.length) setWeights(data.weights);
        if (Array.isArray(data.notes) && data.notes.length) setNotes(data.notes);
        if (Array.isArray(data.habits) && data.habits.length) {
          setHabits(
            data.habits.map((h: any) => ({
              id: h.id,
              title: h.title,
              completed: h.last_completed_day === new Date().toISOString().slice(0, 10),
            }))
          );
        }
        if (Array.isArray(data.tasks) && data.tasks.length) setTasks(data.tasks);
        if (data.finance) setFinance({ ...SAMPLE_FINANCE, ...data.finance });
      } catch {
        // Keep seeded data cleanly
      }
    })();
    return () => {
      active = false;
    };
  }, [authenticated]);

  const latestWeight = useMemo(() => {
    const sorted = [...weights].sort((a, b) => (a.date < b.date ? 1 : -1));
    return sorted[0];
  }, [weights]);

  const finishedBooksCount = useMemo(
    () => books.filter((b) => b.shelf === "finished").length,
    [books]
  );

  const today = useMemo(() => new Date(), []);
  const dayNum = today.getDate();
  const shortDate = today.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    year: "2-digit",
  });

  if (!authenticated) {
    return <WoodOSPinGate onUnlocked={() => setAuthenticated(true)} />;
  }

  const editingNote = notes.find((n) => n.id === editingNoteId) || null;
  const filteredNotes =
    noteFilter === "all" ? notes : notes.filter((n) => n.category === noteFilter);
  const completedHabits = habits.filter((h) => h.completed).length;

  const lockOS = async () => {
    await fetch("/api/os/auth", { method: "DELETE" });
    setAuthenticated(false);
  };

  return (
    <div className="min-h-dvh bg-black text-white flex justify-center">
      <div className="w-full max-w-[460px] min-h-dvh flex flex-col px-5 pt-6 pb-28">
        {/* SCHEDULE TAB */}
        {tab === "schedule" && subView === "weight" && (
          <WoodOSWeightView
            entries={weights}
            onBack={() => setSubView(null)}
            onAdd={(date, weightLbs) => {
              const entry: WebWeightEntry = {
                id: `w-${Date.now()}`,
                date,
                weight_lbs: weightLbs,
                photo_url: null,
              };
              setWeights((prev) => [entry, ...prev]);
              pushSync({ entity: "weight", action: "upsert", item: entry });
            }}
            onDelete={(id) => {
              setWeights((prev) => prev.filter((w) => w.id !== id));
              pushSync({ entity: "weight", action: "delete", id });
            }}
          />
        )}

        {tab === "schedule" && subView === "books" && (
          <WoodOSBooksView
            books={books}
            onBack={() => setSubView(null)}
            onAddBook={(book) => {
              setBooks((prev) => [book, ...prev]);
              pushSync({ entity: "book", action: "upsert", item: book });
            }}
            onToggleShelf={(id) => {
              setBooks((prev) =>
                prev.map((b) => {
                  if (b.id !== id) return b;
                  const updated: WebBookItem = {
                    ...b,
                    shelf: b.shelf === "tbr" ? "finished" : "tbr",
                  };
                  pushSync({ entity: "book", action: "upsert", item: updated });
                  return updated;
                })
              );
            }}
            onDeleteBook={(id) => {
              setBooks((prev) => prev.filter((b) => b.id !== id));
              pushSync({ entity: "book", action: "delete", id });
            }}
          />
        )}

        {tab === "schedule" && subView === "steps" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSubView(null)}
                className="px-3.5 h-9 rounded-full bg-[#141416] text-xs font-medium text-white"
              >
                ← Back
              </button>
              <span className="text-sm font-semibold">Step Tracker</span>
              <span className="w-16" />
            </div>
            <div>
              <p className="text-sm text-[#8E8E93]">Steps today</p>
              <p className="text-[44px] font-bold tracking-[-0.03em] tabular-nums">5,761</p>
            </div>
            <div className="h-[144px] rounded-full border-[8px] border-[#FF7A00] flex items-center justify-center bg-[#141416]/50 shadow-[0_0_24px_rgba(255,122,0,0.2)]">
              <span className="text-sm font-semibold">58% of 10k goal</span>
            </div>
            <p className="text-xs text-[#8E8E93]">
              Live step counts sync automatically from Apple Health via WoodOS iOS once your Supabase schema is connected.
            </p>
          </div>
        )}

        {tab === "schedule" && subView === null && (
          <div className="space-y-6">
            {/* Jungle Waterfall Hero Card */}
            <div className="relative h-[160px] rounded-[24px] overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/woodos/jungle-waterfall.png"
                alt="Jungle waterfall"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/15 to-black/55" />
              <div className="relative h-full p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-sm font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Cloud className="w-4 h-4 fill-white" /> Cloudy
                  </span>
                  <span className="tabular-nums">45°F</span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-[52px] leading-none font-bold tracking-[-0.03em] tabular-nums">
                    {dayNum}
                  </span>
                  <span className="text-sm font-medium text-white/90">{shortDate}</span>
                </div>
              </div>
            </div>

            {/* Editorial Briefing */}
            <p className="text-[20px] leading-[1.45] tracking-[-0.015em] text-[#8E8E93]">
              Good evening <strong className="font-semibold text-white">Dan,</strong> today you
              have{" "}
              <span className="inline-flex items-center gap-1 text-white font-semibold whitespace-nowrap">
                <Calendar className="w-4 h-4 text-[#4C8DF6] inline" /> 3 meetings,
              </span>{" "}
              <span className="inline-flex items-center gap-1 text-white font-semibold whitespace-nowrap">
                <CheckCircle2 className="w-4 h-4 text-[#8EC65A] inline" />{" "}
                {tasks.filter((t) => !t.is_completed).length} tasks,
              </span>{" "}
              and{" "}
              <span className="inline-flex items-center gap-1 text-white font-semibold whitespace-nowrap">
                <RefreshCw className="w-4 h-4 text-[#E56B6F] inline" />{" "}
                {Math.max(0, habits.length - completedHabits)} habits.
              </span>{" "}
              You&apos;re free after{" "}
              <span className="inline-flex items-center gap-1 text-white font-semibold whitespace-nowrap">
                <Clock className="w-4 h-4 text-[#F4D96A] inline" /> 4 pm.
              </span>
            </p>

            {/* 2x2 Tracker Tiles */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSubView("steps")}
                className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[18px] px-4 h-[68px] flex items-center justify-between text-left transition-colors"
              >
                <div>
                  <p className="text-[11.5px] font-medium text-[#8E8E93]">Steps</p>
                  <p className="text-base font-semibold tabular-nums">5.8k</p>
                </div>
                <Flame className="w-4 h-4 text-[#F0A663] fill-[#F0A663]" />
              </button>

              <button
                type="button"
                onClick={() => setTab("sleep")}
                className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[18px] px-4 h-[68px] flex items-center justify-between text-left transition-colors"
              >
                <div>
                  <p className="text-[11.5px] font-medium text-[#8E8E93]">Sleep</p>
                  <p className="text-base font-semibold tabular-nums">86%</p>
                </div>
                <BedDouble className="w-4 h-4 text-[#B594F5]" />
              </button>

              <button
                type="button"
                onClick={() => setSubView("weight")}
                className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[18px] px-4 h-[68px] flex items-center justify-between text-left transition-colors"
              >
                <div>
                  <p className="text-[11.5px] font-medium text-[#8E8E93]">Weight</p>
                  <p className="text-base font-semibold tabular-nums">
                    {latestWeight ? `${latestWeight.weight_lbs.toFixed(1)} lbs` : "—"}
                  </p>
                </div>
                <Scale className="w-4 h-4 text-[#F294C2]" />
              </button>

              <button
                type="button"
                onClick={() => setSubView("books")}
                className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[18px] px-4 h-[68px] flex items-center justify-between text-left transition-colors"
              >
                <div>
                  <p className="text-[11.5px] font-medium text-[#8E8E93]">Books</p>
                  <p className="text-base font-semibold tabular-nums">
                    {finishedBooksCount} read
                  </p>
                </div>
                <BookOpen className="w-4 h-4 text-[#5AD6C9]" />
              </button>
            </div>

            {/* Meetings */}
            <section className="space-y-2.5">
              <h2 className="text-[19px] font-semibold tracking-[-0.02em]">Meetings</h2>
              {[
                { time: "10:00 – 11:00am", title: "Design sync" },
                { time: "2:00 – 3:00pm", title: "Product review" },
              ].map((m) => (
                <div
                  key={m.title}
                  className="bg-[#141416] rounded-[18px] px-4 py-3.5 flex items-center justify-between"
                >
                  <div>
                    <p className="text-[11.5px] text-[#8E8E93] tabular-nums">{m.time}</p>
                    <p className="text-[15px] font-semibold mt-0.5">{m.title}</p>
                  </div>
                  <span className="w-6 h-6 rounded-md bg-[#4C8DF6] text-[11px] font-bold flex items-center justify-center tabular-nums">
                    {dayNum}
                  </span>
                </div>
              ))}
            </section>

            {/* Tasks */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[19px] font-semibold tracking-[-0.02em]">Tasks</h2>
                <button
                  type="button"
                  onClick={() => setAddingTask((v) => !v)}
                  className="px-3.5 h-[30px] rounded-full bg-white text-black text-xs font-semibold"
                >
                  Add
                </button>
              </div>
              {addingTask && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTaskText}
                    onChange={(e) => setNewTaskText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newTaskText.trim()) {
                        const item: WebTask = {
                          id: `task-${Date.now()}`,
                          title: newTaskText.trim(),
                          is_completed: false,
                        };
                        setTasks((p) => [item, ...p]);
                        pushSync({ entity: "task", action: "upsert", item });
                        setNewTaskText("");
                        setAddingTask(false);
                      }
                    }}
                    placeholder="New task..."
                    className="flex-1 rounded-2xl bg-[#141416] px-4 py-3 text-sm text-white outline-none"
                    autoFocus
                  />
                </div>
              )}
              {tasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    const next = { ...t, is_completed: !t.is_completed };
                    setTasks((prev) => prev.map((x) => (x.id === t.id ? next : x)));
                    pushSync({ entity: "task", action: "upsert", item: next });
                  }}
                  className={`w-full rounded-[16px] px-4 py-3.5 flex items-center gap-3 text-left ${
                    t.is_completed ? "bg-[#0E0E10]" : "bg-[#141416]"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                      t.is_completed
                        ? "bg-[#8EC65A]/45 border-[#8EC65A]/60"
                        : "border-white/20"
                    }`}
                  >
                    {t.is_completed && <Check className="w-3 h-3 text-black stroke-[3]" />}
                  </span>
                  <span
                    className={`text-[15px] font-medium ${
                      t.is_completed ? "line-through text-[#6E6E73]" : "text-white"
                    }`}
                  >
                    {t.title}
                  </span>
                </button>
              ))}
            </section>

            {/* Habits 2-Column Grid */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-[19px] font-semibold tracking-[-0.02em]">Habits</h2>
                  <span className="px-2.5 h-6 rounded-full bg-[#141416] text-[11px] font-medium text-[#8E8E93] flex items-center tabular-nums">
                    {completedHabits} of {habits.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingHabit((v) => !v)}
                  className="px-3.5 h-[30px] rounded-full bg-white text-black text-xs font-semibold"
                >
                  Add
                </button>
              </div>
              {addingHabit && (
                <input
                  type="text"
                  value={newHabitText}
                  onChange={(e) => setNewHabitText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newHabitText.trim()) {
                      const h: WebHabit = {
                        id: `habit-${Date.now()}`,
                        title: newHabitText.trim(),
                        completed: false,
                      };
                      setHabits((p) => [...p, h]);
                      pushSync({
                        entity: "habit",
                        action: "upsert",
                        item: { id: h.id, title: h.title, last_completed_day: null, sort_order: habits.length },
                      });
                      setNewHabitText("");
                      setAddingHabit(false);
                    }
                  }}
                  placeholder="New habit..."
                  className="w-full rounded-2xl bg-[#141416] px-4 py-3 text-sm text-white outline-none"
                  autoFocus
                />
              )}
              <div className="grid grid-cols-2 gap-3">
                {habits.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      const done = !h.completed;
                      setHabits((p) =>
                        p.map((x) => (x.id === h.id ? { ...x, completed: done } : x))
                      );
                      pushSync({
                        entity: "habit",
                        action: "upsert",
                        item: {
                          id: h.id,
                          title: h.title,
                          last_completed_day: done ? new Date().toISOString().slice(0, 10) : null,
                        },
                      });
                    }}
                    className={`h-[100px] rounded-[20px] flex flex-col items-center justify-center gap-3 transition-colors ${
                      h.completed ? "bg-[#0E0E10]" : "bg-[#141416]"
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center border ${
                        h.completed
                          ? "bg-[#4C6A36] border-[#628946]"
                          : "border-white/20"
                      }`}
                    >
                      {h.completed && <Check className="w-3.5 h-3.5 text-[#16220E] stroke-[3]" />}
                    </span>
                    <span
                      className={`text-sm font-medium ${
                        h.completed ? "text-[#6E6E73]" : "text-white"
                      }`}
                    >
                      {h.title}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* SLEEP TAB */}
        {tab === "sleep" && (
          <div className="space-y-6">
            <div className="rounded-[24px] p-5 bg-gradient-to-b from-[#2A1F3B] to-[#120F18] flex items-center justify-between">
              <div>
                <p className="text-xs text-white/65">Last night</p>
                <h1 className="text-4xl font-bold tracking-[-0.03em] mt-1">
                  {today.toLocaleDateString("en-US", { weekday: "long" })}
                </h1>
                <div className="mt-4 flex gap-5">
                  <div>
                    <p className="text-[10px] font-semibold tracking-wider text-[#8E8E93]">ASLEEP</p>
                    <p className="text-base font-semibold tabular-nums">7h 10m</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold tracking-wider text-[#8E8E93]">IN BED</p>
                    <p className="text-base font-semibold tabular-nums">6h 50m</p>
                  </div>
                </div>
              </div>
              <div className="w-[88px] h-[88px] rounded-full border-[8px] border-[#B594F5] flex flex-col items-center justify-center">
                <span className="text-[8px] font-semibold tracking-wider text-[#8E8E93]">QUALITY</span>
                <span className="text-lg font-bold tabular-nums">86%</span>
              </div>
            </div>
            <div className="bg-[#141416] rounded-[20px] p-5 space-y-1">
              <p className="text-sm font-semibold">Native iPhone Alarms & Sleep Tracking</p>
              <p className="text-xs text-[#8E8E93] leading-relaxed">
                Rotary dial haptics, AlarmKit wake-up alarms, and nightstand soundscape tracking run natively on your WoodOS iOS app and sync summaries here via Supabase.
              </p>
            </div>
          </div>
        )}

        {/* NOTES TAB */}
        {tab === "notes" && editingNote && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setEditingNoteId(null)}
                className="px-3.5 h-9 rounded-full bg-[#141416] text-xs font-semibold"
              >
                ← Notes
              </button>
              <button
                type="button"
                onClick={() => {
                  setNotes((p) => p.filter((x) => x.id !== editingNote.id));
                  pushSync({ entity: "note", action: "delete", id: editingNote.id });
                  setEditingNoteId(null);
                }}
                className="w-9 h-9 rounded-full bg-[#141416] text-[#FF6B6B] flex items-center justify-center"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={editingNote.title}
              onChange={(e) => {
                const updated = { ...editingNote, title: e.target.value, updated_at: new Date().toISOString() };
                setNotes((p) => p.map((x) => (x.id === editingNote.id ? updated : x)));
                pushSync({ entity: "note", action: "upsert", item: updated });
              }}
              placeholder="Untitled note"
              className="w-full bg-transparent text-3xl font-bold tracking-tight outline-none"
            />
            <textarea
              value={editingNote.body}
              onChange={(e) => {
                const updated = { ...editingNote, body: e.target.value, updated_at: new Date().toISOString() };
                setNotes((p) => p.map((x) => (x.id === editingNote.id ? updated : x)));
                pushSync({ entity: "note", action: "upsert", item: updated });
              }}
              rows={16}
              placeholder="Start typing..."
              className="w-full bg-transparent text-[15px] leading-relaxed text-white/85 outline-none resize-none"
            />
          </div>
        )}

        {tab === "notes" && !editingNote && (
          <div className="space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-[#8E8E93]">You have</p>
                <h1 className="text-[42px] leading-tight font-bold tracking-[-0.03em]">
                  {notes.length} {notes.length === 1 ? "note" : "notes"}
                </h1>
              </div>
              <button
                type="button"
                onClick={() => {
                  const n: WebNote = {
                    id: `note-${Date.now()}`,
                    title: "",
                    body: "",
                    category: noteFilter === "all" ? "fun" : noteFilter,
                    updated_at: new Date().toISOString(),
                  };
                  setNotes((p) => [n, ...p]);
                  pushSync({ entity: "note", action: "upsert", item: n });
                  setEditingNoteId(n.id);
                }}
                className="w-10 h-10 rounded-full bg-[#141416] flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2">
              {(
                [
                  { id: "all", label: "All", dot: null },
                  { id: "work", label: "Work", dot: "#8EC65A" },
                  { id: "life", label: "Life", dot: "#F2AD6E" },
                  { id: "fun", label: "Fun", dot: "#F495D3" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setNoteFilter(f.id)}
                  className={`px-3.5 h-9 rounded-full text-xs font-medium inline-flex items-center gap-1.5 ${
                    noteFilter === f.id ? "bg-[#2C2C30] text-white" : "bg-[#141416] text-white/75"
                  }`}
                >
                  {f.dot && (
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: f.dot }}
                    />
                  )}
                  {f.label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {filteredNotes.map((n) => {
                const badgeColor =
                  n.category === "work"
                    ? "#8EC65A"
                    : n.category === "life"
                    ? "#F2AD6E"
                    : "#F495D3";
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setEditingNoteId(n.id)}
                    className="w-full text-left bg-[#141416] hover:bg-[#1B1B1F] rounded-[20px] px-[18px] py-4 flex items-center justify-between transition-colors"
                  >
                    <div>
                      <p className="text-[11px] font-medium text-[#8E8E93] tabular-nums">
                        {n.updated_at.slice(5, 10).replace("-", "/")} {n.updated_at.slice(0, 4)}
                      </p>
                      <p className="text-[18px] font-semibold mt-1">
                        {n.title || "Untitled note"}
                      </p>
                    </div>
                    <span
                      className="px-3 h-6 rounded-full text-[11px] font-semibold text-black flex items-center capitalize"
                      style={{ backgroundColor: badgeColor }}
                    >
                      {n.category}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* FINANCES TAB (WOODFINANCIAL) */}
        {tab === "finances" && (
          <div className="space-y-5">
            <div>
              <p className="text-sm text-[#8E8E93]">WoodFinancial</p>
              <h1 className="text-[42px] leading-tight font-bold tracking-[-0.03em]">Finances</h1>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(["overview", "debt", "assets"] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setFinanceTab(sec)}
                  className={`h-9 rounded-full text-xs font-semibold capitalize ${
                    financeTab === sec ? "bg-[#2C2C30] text-white" : "bg-[#141416] text-[#8E8E93]"
                  }`}
                >
                  {sec}
                </button>
              ))}
            </div>

            {financeTab === "overview" && (
              <div className="space-y-3">
                <div className="bg-[#141416] rounded-[22px] p-5">
                  <p className="text-xs text-[#8E8E93]">Net worth</p>
                  <p className="mt-1 text-[38px] font-bold tracking-[-0.03em] tabular-nums">
                    {fmtCurrency(finance.netWorth)}
                  </p>
                  <p className="mt-1 text-xs text-[#8E8E93]">
                    Monthly surplus:{" "}
                    <span className="text-[#8EC65A] font-semibold">
                      +{fmtCurrency(finance.monthlySurplus)}
                    </span>
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: "Total income", val: fmtCurrency(finance.monthlyIncome), color: "text-white" },
                    { label: "Total expenses", val: fmtCurrency(finance.monthlyExpenses), color: "text-[#E56B6F]" },
                    { label: "Total debt", val: fmtCurrency(finance.totalDebt), color: "text-[#F0A663]" },
                    { label: "Total assets", val: fmtCurrency(finance.totalAssets), color: "text-[#8EC65A]" },
                  ].map((m) => (
                    <div key={m.label} className="bg-[#141416] rounded-[18px] p-4">
                      <p className="text-xs text-[#8E8E93]">{m.label}</p>
                      <p className={`mt-1 text-xl font-bold tabular-nums ${m.color}`}>{m.val}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {financeTab === "debt" && (
              <div className="space-y-3">
                {finance.debts.map((d) => {
                  const pct = Math.max(4, Math.min(100, (1 - d.balance / d.startingBalance) * 100));
                  return (
                    <div key={d.id} className="bg-[#141416] rounded-[20px] p-4 space-y-2.5">
                      <div className="flex justify-between">
                        <div>
                          <p className="text-sm font-semibold">{d.name}</p>
                          <p className="text-xs text-[#8E8E93]">
                            {d.type} · {fmtCurrency(d.minimumPayment)}/mo
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold tabular-nums">{fmtCurrency(d.balance)}</p>
                          <p className="text-[11px] text-[#F0A663]">{d.monthsRemaining} mo left</p>
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#C86814] to-[#F0A663]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {financeTab === "assets" && (
              <div className="space-y-3">
                {finance.investments.map((inv) => (
                  <div
                    key={inv.id}
                    className="bg-[#141416] rounded-[20px] p-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold">{inv.name}</p>
                      <p className="text-xs text-[#8E8E93]">{inv.category}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-[#8EC65A]">
                        {fmtCurrency(inv.currentValue)}
                      </p>
                      <p className="text-[11px] text-[#8E8E93]">
                        +{fmtCurrency(inv.monthlyContribution)}/mo
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ACCOUNT TAB */}
        {tab === "account" && (
          <div className="space-y-5">
            <h1 className="text-[42px] leading-tight font-bold tracking-[-0.03em]">Account</h1>
            <div className="bg-[#141416] rounded-[22px] p-5 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-black flex items-center justify-center">
                <WoodOSLogoSVG size={22} />
              </div>
              <div>
                <p className="text-base font-bold">WoodOS</p>
                <p className="text-xs text-[#8E8E93]">
                  {supabaseSynced ? "Connected to Unified Supabase Schema" : "Local Seed Mode (Run woodos_unified_schema.sql)"}
                </p>
              </div>
            </div>

            <div className="bg-[#141416] rounded-[22px] p-5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#8E8E93]">Goodreads Library</span>
                <span className="font-semibold tabular-nums">{books.length} books</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8E93]">Weight Logs</span>
                <span className="font-semibold tabular-nums">{weights.length} entries</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8E93]">Notes</span>
                <span className="font-semibold tabular-nums">{notes.length} notes</span>
              </div>
            </div>

            <button
              type="button"
              onClick={lockOS}
              className="w-full h-[52px] rounded-full bg-[#141416] hover:bg-[#1E1E22] text-[#FF6B6B] font-semibold text-sm flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" /> Lock WoodOS
            </button>
          </div>
        )}
      </div>

      {/* Floating Bottom Glass Tab Bar */}
      <nav
        aria-label="WoodOS navigation"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[428px] rounded-full bg-[#121214]/90 backdrop-blur-xl p-1.5 grid grid-cols-5 shadow-2xl"
      >
        {(
          [
            { id: "schedule", label: "Schedule", Icon: Sunrise },
            { id: "sleep", label: "Sleep", Icon: Moon },
            { id: "notes", label: "Notes", Icon: NotebookText },
            { id: "finances", label: "Finances", Icon: Wallet },
            { id: "account", label: "Account", Icon: User },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setSubView(null);
              }}
              className={`h-[52px] rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? "bg-[#2A2A2E] text-white" : "text-[#8E8E93] hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
