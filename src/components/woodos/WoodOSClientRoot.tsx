"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BedDouble,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cloud,
  Copy,
  CreditCard,
  Flame,
  LayoutDashboard,
  Lock,
  Moon,
  MoreHorizontal,
  NotebookText,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  Share2,
  Sunrise,
  Trash2,
  TrendingUp,
  Upload,
  User,
  Wallet,
  X,
} from "lucide-react";
import WoodOSPinGate, { WoodOSLogoSVG } from "./WoodOSPinGate";
import WoodOSWeightView, { WebWeightEntry } from "./WoodOSWeightView";
import WoodOSBooksView, { WebBookItem } from "./WoodOSBooksView";
import WoodOSFinancesView, {
  FinanceSubTab,
  WebFinancePayload,
} from "./WoodOSFinancesView";
import WoodOSNoteShareModal, {
  CollaboratorAvatarStack,
  WebNoteShare,
} from "./WoodOSNoteShareModal";
import seedBooks from "@/data/woodos/seed-books.json";
import seedWeights from "@/data/woodos/seed-weights.json";
import { SAMPLE_WOODFI_STORE, computeWoodFiDashboard } from "@/lib/woodos-finance";

type NavPage =
  | "overview"
  | "steps"
  | "weight"
  | "books"
  | "sleep"
  | "notes"
  | "finances"
  | "account";

interface WebNote {
  id: string;
  title: string;
  body: string;
  category: "fun" | "work" | "life";
  updated_at: string;
  share?: WebNoteShare | null;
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

interface WebSleepLog {
  recorded_date: string;
  asleep_minutes: number;
  in_bed_minutes: number;
  quality_percent: number;
}

interface WebStepLog {
  recorded_date: string;
  steps: number;
  goal: number;
}

interface WebAlarm {
  id: string;
  label: string;
  hour: number;
  minute: number;
  is_pm: boolean;
  repeat_days: boolean[];
  is_enabled: boolean;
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
    body: "- Migrate WoodFinancial data to Supabase\n- Review WoodOS iOS + Web sync\n- Prep weekly roadmap",
  },
  {
    id: "note-3",
    title: "Projects",
    category: "work",
    updated_at: "2026-10-15T12:00:00Z",
    body: "WoodOS (iOS + Web)\n- Book & Weight trackers\n- Sleep & rotary alarm\n- WoodFinancial unified suite",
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

const INITIAL_FINANCE = computeWoodFiDashboard(SAMPLE_WOODFI_STORE, 0);

const DEFAULT_STEP_BARS = [
  { day: "Wed", val: 10800 },
  { day: "Thu", val: 7600 },
  { day: "Fri", val: 10900 },
  { day: "Sat", val: 12450 },
  { day: "Sun", val: 4920 },
  { day: "Mon", val: 11200 },
  { day: "Tue", val: 5761 },
];

export default function WoodOSClientRoot({
  initialAuthenticated,
}: {
  initialAuthenticated: boolean;
}) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [page, setPage] = useState<NavPage>("overview");
  const [financeSubTab, setFinanceSubTab] = useState<FinanceSubTab>("dashboard");
  const [financesOpen, setFinancesOpen] = useState(true);
  const [appearance, setAppearance] = useState<"auto" | "light" | "dark">(() => {
    if (typeof window === "undefined") return "auto";
    try {
      const saved = window.localStorage.getItem("woodOS.appearance");
      if (saved === "auto" || saved === "light" || saved === "dark") return saved;
    } catch {
      // ignore storage errors
    }
    return "auto";
  });
  const [systemPrefersLight, setSystemPrefersLight] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-color-scheme: light)").matches;
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersLight(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("woodOS.appearance", appearance);
    } catch {
      // ignore storage errors
    }
  }, [appearance]);

  const resolvedTheme: "light" | "dark" =
    appearance === "auto" ? (systemPrefersLight ? "light" : "dark") : appearance;

  // Sync status
  const [supabaseSynced, setSupabaseSynced] = useState(false);
  const [supabaseError, setSupabaseError] = useState<string | null>(null);
  const [financeLoading, setFinanceLoading] = useState(false);
  const [projectedMonths, setProjectedMonths] = useState(0);

  // Entities
  const [books, setBooks] = useState<WebBookItem[]>(seedBooks as WebBookItem[]);
  const [weights, setWeights] = useState<WebWeightEntry[]>(seedWeights as WebWeightEntry[]);
  const [notes, setNotes] = useState<WebNote[]>(DEFAULT_NOTES);
  const [habits, setHabits] = useState<WebHabit[]>(DEFAULT_HABITS);
  const [tasks, setTasks] = useState<WebTask[]>(DEFAULT_TASKS);
  const [sleepLogs, setSleepLogs] = useState<WebSleepLog[]>([]);
  const [stepLogs, setStepLogs] = useState<WebStepLog[]>([]);
  const [alarms, setAlarms] = useState<WebAlarm[]>([]);
  const [finance, setFinance] = useState<WebFinancePayload>({
    ...INITIAL_FINANCE,
    isLive: false,
  });

  // Notes dynamic morph-open state
  const [noteFilter, setNoteFilter] = useState<"all" | "work" | "life" | "fun">("all");
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [noteMenuOpen, setNoteMenuOpen] = useState(false);
  const [noteCategoryMenuOpen, setNoteCategoryMenuOpen] = useState(false);
  const [shareModalNoteId, setShareModalNoteId] = useState<string | null>(null);

  // Quick add state
  const [addingTask, setAddingTask] = useState(false);
  const [newTaskText, setNewTaskText] = useState("");
  const [addingHabit, setAddingHabit] = useState(false);
  const [newHabitText, setNewHabitText] = useState("");
  const [accountMsg, setAccountMsg] = useState("");
  const accountImportRef = useRef<HTMLInputElement | null>(null);

  // Step tracker range state
  const [stepMode, setStepMode] = useState<"Daily" | "Weekly" | "Monthly">("Weekly");
  const stepBars = useMemo(() => {
    if (stepLogs.length === 0) return DEFAULT_STEP_BARS;
    return stepLogs
      .slice(0, 7)
      .reverse()
      .map((s) => {
        const d = new Date(`${s.recorded_date}T12:00:00`);
        return {
          day: Number.isNaN(d.getTime())
            ? s.recorded_date.slice(5)
            : d.toLocaleDateString("en-US", { weekday: "short" }),
          val: Number(s.steps || 0),
        };
      });
  }, [stepLogs]);
  const todayStepsVal = stepLogs[0]?.steps ?? 5761;
  const todayStepGoal = stepLogs[0]?.goal ?? 10000;
  const todayStepsCompact =
    todayStepsVal >= 1000 ? `${(todayStepsVal / 1000).toFixed(1)}k` : String(todayStepsVal);
  const latestSleep = sleepLogs[0] ?? {
    recorded_date: "",
    asleep_minutes: 430,
    in_bed_minutes: 410,
    quality_percent: 86,
  };
  const fmtMins = (mins: number) => `${Math.floor(mins / 60)}h ${mins % 60}m`;

  const pushSync = (payload: Record<string, unknown>) => {
    void fetch("/api/os/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
  };

  const loadFinance = useCallback(async (months: number) => {
    setFinanceLoading(true);
    try {
      const res = await fetch(`/api/os/finance?months=${months}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setFinance(data);
      }
    } finally {
      setFinanceLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const res = await fetch("/api/os/sync", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setSupabaseSynced(Boolean(data.supabaseSynced));
      setSupabaseError(data.supabaseError || null);
      if (Array.isArray(data.books) && data.books.length) setBooks(data.books);
      if (Array.isArray(data.weights) && data.weights.length) setWeights(data.weights);
      if (Array.isArray(data.notes) && data.notes.length) {
        setNotes(data.notes);
      }
      if (Array.isArray(data.habits) && data.habits.length) {
        const todayIso = new Date().toISOString().slice(0, 10);
        setHabits(
          (data.habits as Array<{ id: string; title: string; last_completed_day?: string | null }>).map((h) => ({
            id: h.id,
            title: h.title,
            completed: h.last_completed_day === todayIso,
          }))
        );
      }
      if (Array.isArray(data.tasks) && data.tasks.length) setTasks(data.tasks);
      if (Array.isArray(data.sleepLogs) && data.sleepLogs.length) setSleepLogs(data.sleepLogs);
      if (Array.isArray(data.stepLogs) && data.stepLogs.length) setStepLogs(data.stepLogs);
      if (Array.isArray(data.alarms) && data.alarms.length) setAlarms(data.alarms);
    } catch {
      // Retain local seed cleanly
    }
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    const hydrate = async () => {
      try {
        const [syncRes, finRes] = await Promise.all([
          fetch("/api/os/sync", { cache: "no-store" }),
          fetch(`/api/os/finance?months=${projectedMonths}`, { cache: "no-store" }),
        ]);
        if (!active) return;
        if (syncRes.ok) {
          const data = await syncRes.json();
          setSupabaseSynced(Boolean(data.supabaseSynced));
          setSupabaseError(data.supabaseError || null);
          if (Array.isArray(data.books) && data.books.length) setBooks(data.books);
          if (Array.isArray(data.weights) && data.weights.length) setWeights(data.weights);
          if (Array.isArray(data.notes) && data.notes.length) {
            setNotes(data.notes);
          }
          if (Array.isArray(data.habits) && data.habits.length) {
            const todayIso = new Date().toISOString().slice(0, 10);
            setHabits(
              (data.habits as Array<{ id: string; title: string; last_completed_day?: string | null }>).map((h) => ({
                id: h.id,
                title: h.title,
                completed: h.last_completed_day === todayIso,
              }))
            );
          }
          if (Array.isArray(data.tasks) && data.tasks.length) setTasks(data.tasks);
          if (Array.isArray(data.sleepLogs) && data.sleepLogs.length) setSleepLogs(data.sleepLogs);
          if (Array.isArray(data.stepLogs) && data.stepLogs.length) setStepLogs(data.stepLogs);
          if (Array.isArray(data.alarms) && data.alarms.length) setAlarms(data.alarms);
        }
        if (finRes.ok) {
          const finData = await finRes.json();
          setFinance(finData);
        }
      } catch {
        // Keep local seed cleanly
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, [authenticated, projectedMonths]);

  const mutateFinance = async (payload: Record<string, unknown>) => {
    setFinanceLoading(true);
    try {
      const res = await fetch("/api/os/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const updated = await res.json();
        setFinance(updated);
      }
    } finally {
      setFinanceLoading(false);
    }
  };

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
  const greeting = useMemo(() => {
    const h = today.getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  }, [today]);

  if (!authenticated) {
    return <WoodOSPinGate onUnlocked={() => setAuthenticated(true)} />;
  }

  const filteredNotes =
    noteFilter === "all" ? notes : notes.filter((n) => n.category === noteFilter);
  const activeNote = selectedNoteId ? notes.find((n) => n.id === selectedNoteId) || null : null;
  const completedHabits = habits.filter((h) => h.completed).length;

  const lockOS = async () => {
    await fetch("/api/os/auth", { method: "DELETE" });
    setAuthenticated(false);
  };

  const navBtnClass = (active: boolean) =>
    `w-full flex items-center gap-3 px-3 h-9 rounded-xl text-[13.5px] font-medium transition-colors ${
      active
        ? "bg-[#1C1C20] text-white"
        : "text-[#8E8E93] hover:text-white hover:bg-white/[0.04]"
    }`;

  return (
    <div
      data-woodos-theme={resolvedTheme}
      className="woodos-shell min-h-dvh bg-black text-white flex flex-col lg:flex-row transition-colors duration-200"
    >
      {/* ==================== PERSISTENT DESKTOP LEFT SIDEBAR ==================== */}
      <aside className="hidden lg:flex lg:flex-col w-[256px] shrink-0 bg-[#08080A] border-r border-white/[0.06] h-dvh sticky top-0 px-4 py-5 justify-between">
        <div className="space-y-6 overflow-y-auto no-scrollbar">
          {/* Brand Header */}
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-black flex items-center justify-center woodos-logo-badge">
                <WoodOSLogoSVG size={16} />
              </div>
              <div>
                <p className="text-[15px] font-bold tracking-[-0.02em] leading-none">WoodOS</p>
                <p className="text-[11px] text-[#8E8E93] mt-0.5">Personal Life OS</p>
              </div>
            </div>
            <span
              title={supabaseSynced ? "Synced with Supabase" : supabaseError || "Local fallback"}
              className={`w-2 h-2 rounded-full ${
                supabaseSynced ? "bg-[#8EC65A]" : "bg-[#F0A663]"
              }`}
            />
          </div>

          {/* Group 1: Daily */}
          <div className="space-y-1">
            <p className="px-3 text-[10px] font-semibold tracking-[0.08em] text-[#6E6E73] uppercase mb-1.5">
              Daily
            </p>
            <button
              type="button"
              onClick={() => setPage("overview")}
              className={navBtnClass(page === "overview")}
            >
              <Sunrise className="w-4 h-4" /> Overview
            </button>
            <button
              type="button"
              onClick={() => setPage("sleep")}
              className={navBtnClass(page === "sleep")}
            >
              <Moon className="w-4 h-4 text-[#B594F5]" /> Sleep & Alarms
            </button>
            <button
              type="button"
              onClick={() => setPage("notes")}
              className={navBtnClass(page === "notes")}
            >
              <NotebookText className="w-4 h-4" /> Notes
              <span className="ml-auto text-[11px] text-[#6E6E73] tabular-nums">{notes.length}</span>
            </button>
          </div>

          {/* Group 2: Trackers */}
          <div className="space-y-1">
            <p className="px-3 text-[10px] font-semibold tracking-[0.08em] text-[#6E6E73] uppercase mb-1.5">
              Trackers
            </p>
            <button
              type="button"
              onClick={() => setPage("steps")}
              className={navBtnClass(page === "steps")}
            >
              <Flame className="w-4 h-4 text-[#F0A663]" /> Steps
              <span className="ml-auto text-[11px] text-[#6E6E73] tabular-nums">5.8k</span>
            </button>
            <button
              type="button"
              onClick={() => setPage("weight")}
              className={navBtnClass(page === "weight")}
            >
              <Scale className="w-4 h-4 text-[#F294C2]" /> Weight
              <span className="ml-auto text-[11px] text-[#6E6E73] tabular-nums">
                {latestWeight ? `${latestWeight.weight_lbs.toFixed(1)}` : "—"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPage("books")}
              className={navBtnClass(page === "books")}
            >
              <BookOpen className="w-4 h-4 text-[#5AD6C9]" /> Books
              <span className="ml-auto text-[11px] text-[#6E6E73] tabular-nums">
                {books.length}
              </span>
            </button>
          </div>

          {/* Group 3: Nested WoodFinancial Navigation */}
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setFinancesOpen((o) => !o)}
              className="w-full px-3 flex items-center justify-between text-[10px] font-semibold tracking-[0.08em] text-[#6E6E73] uppercase mb-1 hover:text-white transition-colors"
            >
              <span>Finances</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  financesOpen ? "rotate-0" : "-rotate-90"
                }`}
              />
            </button>

            {financesOpen && (
              <div className="space-y-1">
                {(
                  [
                    { id: "dashboard", label: "Overview", Icon: LayoutDashboard },
                    { id: "transactions", label: "Activity", Icon: Receipt },
                    { id: "debt", label: "Debt", Icon: CreditCard },
                    { id: "investments", label: "Assets", Icon: TrendingUp },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setPage("finances");
                      setFinanceSubTab(id);
                    }}
                    className={navBtnClass(page === "finances" && financeSubTab === id)}
                  >
                    <Icon className="w-4 h-4" /> {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar Footer */}
        <div className="pt-4 border-t border-white/[0.06] space-y-1">
          <button
            type="button"
            onClick={() => setPage("account")}
            className={navBtnClass(page === "account")}
          >
            <User className="w-4 h-4" /> Account & Sync
          </button>
          <button
            type="button"
            onClick={lockOS}
            className="w-full flex items-center gap-3 px-3 h-9 rounded-xl text-[13.5px] font-medium text-[#8E8E93] hover:text-[#FF6B6B] hover:bg-white/[0.04] transition-colors"
          >
            <Lock className="w-4 h-4" /> Lock WoodOS
          </button>
        </div>
      </aside>

      {/* ==================== MAIN WORKSPACE ==================== */}
      <main className="flex-1 min-w-0 pb-28 lg:pb-12">
        <div className="max-w-[1140px] mx-auto px-5 sm:px-8 lg:px-10 py-6 lg:py-8">
          {/* ---------- OVERVIEW (HOME / SCHEDULE) ---------- */}
          {page === "overview" && (
            <div className="space-y-6">
              {/* Top 12-Col Bento: Equal 50/50 Waterfall Hero + Editorial Briefing */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-6 relative min-h-[192px] lg:min-h-[216px] rounded-[24px] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/assets/woodos/jungle-waterfall.png"
                    alt="Jungle waterfall"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/15 to-black/55" />
                  <div data-woodos-hero-photo className="relative h-full p-6 flex flex-col justify-between text-white">
                    <div className="flex items-center justify-between text-sm font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <Cloud className="w-4 h-4 fill-white" /> Cloudy
                      </span>
                      <span className="tabular-nums">45°F</span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-[56px] leading-none font-bold tracking-[-0.03em] tabular-nums">
                        {dayNum}
                      </span>
                      <span className="text-sm font-medium text-white/90">{shortDate}</span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6 bg-[#141416] rounded-[24px] p-6 flex flex-col justify-between gap-4">
                  <p className="text-[20px] lg:text-[21px] leading-[1.45] tracking-[-0.015em] text-[#8E8E93]">
                    {greeting} <strong className="font-semibold text-white">Dan,</strong> today
                    you have{" "}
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

                  <div className="flex items-center justify-between pt-2 text-xs text-[#8E8E93]">
                    <span>WoodFinancial Net Worth</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPage("finances");
                        setFinanceSubTab("dashboard");
                      }}
                      className="font-semibold text-white tabular-nums hover:text-[#8EC65A] transition-colors"
                    >
                      {new Intl.NumberFormat("en-US", {
                        style: "currency",
                        currency: "USD",
                        maximumFractionDigits: 0,
                      }).format(finance.netWorth)}{" "}
                      →
                    </button>
                  </div>
                </div>
              </div>

              {/* 4-Across Tracker Tiles */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => setPage("steps")}
                  className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[20px] px-5 h-[78px] flex items-center justify-between text-left transition-colors"
                >
                  <div>
                    <p className="text-xs font-medium text-[#8E8E93]">Steps</p>
                    <p className="text-lg font-semibold tabular-nums mt-0.5">{todayStepsCompact}</p>
                  </div>
                  <Flame className="w-5 h-5 text-[#F0A663] fill-[#F0A663]" />
                </button>

                <button
                  type="button"
                  onClick={() => setPage("sleep")}
                  className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[20px] px-5 h-[78px] flex items-center justify-between text-left transition-colors"
                >
                  <div>
                    <p className="text-xs font-medium text-[#8E8E93]">Sleep</p>
                    <p className="text-lg font-semibold tabular-nums mt-0.5">
                      {latestSleep.quality_percent}%
                    </p>
                  </div>
                  <BedDouble className="w-5 h-5 text-[#B594F5]" />
                </button>

                <button
                  type="button"
                  onClick={() => setPage("weight")}
                  className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[20px] px-5 h-[78px] flex items-center justify-between text-left transition-colors"
                >
                  <div>
                    <p className="text-xs font-medium text-[#8E8E93]">Weight</p>
                    <p className="text-lg font-semibold tabular-nums mt-0.5">
                      {latestWeight ? `${latestWeight.weight_lbs.toFixed(1)} lbs` : "—"}
                    </p>
                  </div>
                  <Scale className="w-5 h-5 text-[#F294C2]" />
                </button>

                <button
                  type="button"
                  onClick={() => setPage("books")}
                  className="bg-[#141416] hover:bg-[#1B1B1F] rounded-[20px] px-5 h-[78px] flex items-center justify-between text-left transition-colors"
                >
                  <div>
                    <p className="text-xs font-medium text-[#8E8E93]">Books</p>
                    <p className="text-lg font-semibold tabular-nums mt-0.5">
                      {finishedBooksCount} read
                    </p>
                  </div>
                  <BookOpen className="w-5 h-5 text-[#5AD6C9]" />
                </button>
              </div>

              {/* 2-Column 50/50 Bento: Meetings (Left Half) | Tasks + Habits Stacked (Right Half) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {/* Meetings (50% width) */}
                <section className="space-y-3">
                  <h2 className="text-[19px] font-semibold tracking-[-0.02em]">Meetings</h2>
                  <div className="space-y-2.5">
                    {[
                      { time: "10:00 – 11:00am", title: "Design sync" },
                      { time: "2:00 – 3:00pm", title: "Product review" },
                      { time: "3:30 – 4:00pm", title: "Weekly wrap-up" },
                    ].map((m) => (
                      <div
                        key={m.title}
                        className="bg-[#141416] rounded-[18px] px-4 py-3.5 flex items-center justify-between"
                      >
                        <div>
                          <p className="text-[11.5px] text-[#8E8E93] tabular-nums">{m.time}</p>
                          <p className="text-[15px] font-semibold mt-0.5">{m.title}</p>
                        </div>
                        <span className="w-6 h-6 rounded-md bg-[#4C8DF6] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                          {dayNum}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Right Column: Tasks above Habits */}
                <div className="space-y-6">
                  {/* Tasks */}
                  <section className="space-y-3">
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
                      placeholder="New task + Enter..."
                      className="w-full rounded-2xl bg-[#141416] px-4 py-3 text-sm text-white outline-none"
                      autoFocus
                    />
                  )}
                  <div className="space-y-2.5">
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
                  </div>
                </section>

                {/* Habits */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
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
                            item: {
                              id: h.id,
                              title: h.title,
                              last_completed_day: null,
                              sort_order: habits.length,
                            },
                          });
                          setNewHabitText("");
                          setAddingHabit(false);
                        }
                      }}
                      placeholder="New habit + Enter..."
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
                        className={`h-[98px] rounded-[20px] flex flex-col items-center justify-center gap-2.5 transition-colors ${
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
              </div>
            </div>
          )}

          {/* ---------- STEPS ---------- */}
          {page === "steps" && (
            <div className="space-y-6">
              <div>
                <p className="text-sm font-medium text-[#8E8E93]">Steps today</p>
                <h1 className="text-4xl lg:text-[48px] leading-tight font-bold tracking-[-0.03em] tabular-nums">
                  {todayStepsVal.toLocaleString()}
                </h1>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-[#141416] rounded-[24px] p-8 flex items-center justify-center">
                  <div className="w-full max-w-[340px] h-[160px] rounded-full border-[8px] border-white/10 p-2.5 flex items-center justify-center">
                    <div className="w-full h-full rounded-full border-[8px] border-[#FF7A00] shadow-[0_0_28px_rgba(255,122,0,0.3)] flex items-center justify-center">
                      <span className="text-sm font-semibold tabular-nums">
                        {Math.min(100, Math.round((todayStepsVal / Math.max(1, todayStepGoal)) * 100))}% of{" "}
                        {Math.round(todayStepGoal / 1000)}k goal
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-[#141416] rounded-[24px] p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold">History</h2>
                    <div className="inline-flex bg-[#1B1B1F] p-1 rounded-full gap-1">
                      {(["Daily", "Weekly", "Monthly"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setStepMode(m)}
                          className={`px-3 h-7 rounded-full text-xs font-semibold ${
                            stepMode === m ? "bg-[#2C2C30] text-white" : "text-[#8E8E93]"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="h-[190px] flex items-end justify-between gap-3 pt-4">
                    {stepBars.map((b) => (
                      <div key={b.day} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                        <div
                          className="w-6 rounded-full bg-gradient-to-b from-[#F0A663] to-[#C86814]"
                          style={{ height: `${Math.max(12, (b.val / 15000) * 100)}%` }}
                        />
                        <span className="text-[11px] text-[#8E8E93]">{b.day}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---------- WEIGHT ---------- */}
          {page === "weight" && (
            <WoodOSWeightView
              entries={weights}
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

          {/* ---------- BOOKS ---------- */}
          {page === "books" && (
            <WoodOSBooksView
              books={books}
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

          {/* ---------- SLEEP ---------- */}
          {page === "sleep" && (
            <div className="space-y-6">
              <div data-woodos-hero-photo className="rounded-[26px] p-7 bg-gradient-to-br from-[#2E2240] via-[#191324] to-[#121214] text-white flex flex-wrap items-center justify-between gap-6">
                <div>
                  <p className="text-sm text-white/65">Last night</p>
                  <h1 className="text-4xl font-bold tracking-[-0.03em] mt-1">
                    {today.toLocaleDateString("en-US", { weekday: "long" })}
                  </h1>
                  <div className="mt-5 flex gap-8">
                    <div>
                      <p className="text-[10px] font-semibold tracking-wider text-[#8E8E93]">ASLEEP</p>
                      <p className="text-xl font-semibold tabular-nums">
                        {fmtMins(latestSleep.asleep_minutes)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold tracking-wider text-[#8E8E93]">IN BED</p>
                      <p className="text-xl font-semibold tabular-nums">
                        {fmtMins(latestSleep.in_bed_minutes)}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="w-[104px] h-[104px] rounded-full border-[9px] border-[#B594F5] flex flex-col items-center justify-center">
                  <span className="text-[9px] font-semibold tracking-wider text-[#8E8E93]">QUALITY</span>
                  <span className="text-2xl font-bold tabular-nums">{latestSleep.quality_percent}%</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(alarms.length > 0
                  ? alarms.map((a) => {
                      const letters = ["S", "M", "T", "W", "T", "F", "S"];
                      const days = Array.isArray(a.repeat_days)
                        ? a.repeat_days
                            .map((on, i) => (on ? letters[i] : ""))
                            .filter(Boolean)
                            .join(" ")
                        : "M T W T F";
                      const hh = String(a.hour).padStart(2, "0");
                      const mm = String(a.minute).padStart(2, "0");
                      return {
                        id: a.id,
                        time: `${hh}:${mm} ${a.is_pm ? "PM" : "AM"}`,
                        label: a.label,
                        days: days || "Once",
                        enabled: a.is_enabled,
                      };
                    })
                  : [
                      { id: "a1", time: "07:45 AM", label: "Workday", days: "M T W T F", enabled: true },
                      { id: "a2", time: "09:30 AM", label: "Weekend", days: "F", enabled: false },
                      { id: "a3", time: "12:00 PM", label: "Test Alarm", days: "M T W T F", enabled: false },
                    ]
                ).map((a) => (
                  <div key={a.id} className="bg-[#141416] rounded-[20px] p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold tracking-widest text-[#8E8E93]">{a.days}</p>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          a.enabled ? "bg-[#B594F5]" : "bg-white/15"
                        }`}
                      />
                    </div>
                    <p className="text-2xl font-semibold tabular-nums mt-2">{a.time}</p>
                    <p className="text-xs text-[#8E8E93] mt-1">{a.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ---------- NOTES (DYNAMIC MORPH-OPEN EDITOR) ---------- */}
          {page === "notes" && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-[#8E8E93]">You have</p>
                  <h1 className="text-3xl lg:text-4xl font-bold tracking-[-0.03em]">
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
                    setSelectedNoteId(n.id);
                  }}
                  className="h-10 px-4 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> New note
                </button>
              </div>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap gap-1.5">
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
                    className={`px-3.5 h-8 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      noteFilter === f.id
                        ? "bg-[#2C2C30] text-white"
                        : "bg-[#141416] text-white/75 hover:bg-[#1B1B1F]"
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

              {/* Responsive Note Cards Grid — tapping any card morphs it smoothly into the expanded editor */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredNotes.map((n) => {
                  const badgeColor =
                    n.category === "work"
                      ? "#8EC65A"
                      : n.category === "life"
                      ? "#F2AD6E"
                      : "#F495D3";
                  return (
                    <motion.button
                      key={n.id}
                      layoutId={`woodos-note-${n.id}`}
                      type="button"
                      onClick={() => {
                        setNoteMenuOpen(false);
                        setNoteCategoryMenuOpen(false);
                        setSelectedNoteId(n.id);
                      }}
                      transition={{ type: "spring", stiffness: 380, damping: 34 }}
                      className="w-full text-left rounded-[20px] px-5 py-4 bg-[#141416] hover:bg-[#1B1B1F] flex flex-col justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3 w-full">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-[#8E8E93] tabular-nums">
                            {n.updated_at.slice(5, 10).replace("-", "/")} {n.updated_at.slice(0, 4)}
                          </p>
                          <p className="text-lg font-semibold truncate mt-1 text-white">
                            {n.title || "Untitled note"}
                          </p>
                        </div>
                        <span
                          className="w-[62px] h-6 rounded-full text-[10.5px] font-semibold text-[#141416] flex items-center justify-center capitalize shrink-0"
                          style={{ backgroundColor: badgeColor }}
                        >
                          {n.category}
                        </span>
                      </div>

                      {n.body.trim() && (
                        <p className="text-xs text-[#8E8E93] line-clamp-2 leading-relaxed">
                          {n.body}
                        </p>
                      )}

                      {n.share && n.share.access !== "off" && (
                        <div className="pt-0.5 flex items-center justify-between">
                          <CollaboratorAvatarStack share={n.share} size="xs" />
                        </div>
                      )}
                    </motion.button>
                  );
                })}
              </div>

              {/* Dynamic Expanded Note Editor (clean non-warping header growth + fade pill) */}
              <AnimatePresence>
                {activeNote && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    onClick={() => {
                      setNoteMenuOpen(false);
                      setNoteCategoryMenuOpen(false);
                      setSelectedNoteId(null);
                    }}
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-6"
                  >
                    <motion.div
                      layoutId={`woodos-note-${activeNote.id}`}
                      transition={{ type: "spring", stiffness: 380, damping: 34 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (noteMenuOpen) setNoteMenuOpen(false);
                        if (noteCategoryMenuOpen) setNoteCategoryMenuOpen(false);
                      }}
                      className="w-full h-[94dvh] sm:h-auto sm:max-h-[85vh] sm:max-w-2xl bg-[#141416] rounded-t-[28px] sm:rounded-[28px] p-6 sm:p-8 flex flex-col shadow-2xl overflow-hidden"
                    >
                      {/* Top Bar: Fixed-width Category Dropdown + Date | Collaborators + Share + Ellipsis + Close */}
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.16 }}
                        className="flex items-center justify-between gap-3 mb-5"
                      >
                        <div className="flex items-center gap-3 relative">
                          {/* Fixed-Width Category Dropdown Pill */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNoteMenuOpen(false);
                              setNoteCategoryMenuOpen((v) => !v);
                            }}
                            className="w-[74px] h-7 rounded-full text-xs font-semibold text-[#141416] inline-flex items-center justify-center gap-1 capitalize transition-opacity hover:opacity-90"
                            style={{
                              backgroundColor:
                                activeNote.category === "work"
                                  ? "#8EC65A"
                                  : activeNote.category === "life"
                                  ? "#F2AD6E"
                                  : "#F495D3",
                            }}
                            aria-label="Choose note category"
                          >
                            <span>{activeNote.category}</span>
                            <ChevronDown className="w-3 h-3 opacity-70" />
                          </button>

                          {noteCategoryMenuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute left-0 top-9 z-30 w-36 rounded-2xl bg-[#1F1F23] p-1.5 shadow-2xl border border-white/[0.08]"
                            >
                              {(
                                [
                                  { id: "work", label: "Work", color: "#8EC65A" },
                                  { id: "life", label: "Life", color: "#F2AD6E" },
                                  { id: "fun", label: "Fun", color: "#F495D3" },
                                ] as const
                              ).map((cat) => {
                                const isSel = activeNote.category === cat.id;
                                return (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => {
                                      const updated = {
                                        ...activeNote,
                                        category: cat.id,
                                        updated_at: new Date().toISOString(),
                                      };
                                      setNotes((p) =>
                                        p.map((x) => (x.id === activeNote.id ? updated : x))
                                      );
                                      pushSync({ entity: "note", action: "upsert", item: updated });
                                      setNoteCategoryMenuOpen(false);
                                    }}
                                    className={`w-full px-3 h-9 rounded-xl text-left text-xs font-medium flex items-center justify-between transition-colors ${
                                      isSel
                                        ? "bg-white/[0.09] text-white"
                                        : "text-white/80 hover:bg-white/[0.06] hover:text-white"
                                    }`}
                                  >
                                    <span>{cat.label}</span>
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: cat.color }}
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <span className="text-xs font-medium text-[#8E8E93] tabular-nums">
                            {activeNote.updated_at.slice(5, 10).replace("-", "/")}{" "}
                            {activeNote.updated_at.slice(0, 4)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 relative">
                          {/* Live Collaborator Avatars (click to open Share modal) */}
                          <CollaboratorAvatarStack
                            share={activeNote.share}
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNoteMenuOpen(false);
                              setNoteCategoryMenuOpen(false);
                              setShareModalNoteId(activeNote.id);
                            }}
                          />

                          {/* Share Button (Figma × iOS style) */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNoteMenuOpen(false);
                              setNoteCategoryMenuOpen(false);
                              setShareModalNoteId(activeNote.id);
                            }}
                            className={`h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                              activeNote.share && activeNote.share.access !== "off"
                                ? "bg-[#5AD6C9]/15 text-[#5AD6C9] hover:bg-[#5AD6C9]/25"
                                : "bg-[#1B1B1F] hover:bg-white/10 text-white"
                            }`}
                            aria-label="Share note"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>
                              {activeNote.share && activeNote.share.access !== "off"
                                ? "Shared"
                                : "Share"}
                            </span>
                          </button>

                          {/* Ellipsis Menu Button (Duplicate / Delete) */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNoteCategoryMenuOpen(false);
                              setNoteMenuOpen((v) => !v);
                            }}
                            className="w-9 h-9 rounded-full bg-[#1B1B1F] hover:bg-white/10 text-white/80 hover:text-white flex items-center justify-center transition-colors"
                            aria-label="Note options"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {/* Close (X) Button in Top Right */}
                          <button
                            type="button"
                            onClick={() => {
                              setNoteMenuOpen(false);
                              setNoteCategoryMenuOpen(false);
                              setSelectedNoteId(null);
                            }}
                            className="w-9 h-9 rounded-full bg-[#1B1B1F] hover:bg-white/10 text-white/80 hover:text-white flex items-center justify-center transition-colors"
                            aria-label="Close note"
                          >
                            <X className="w-4 h-4" />
                          </button>

                          {/* Ellipsis Dropdown Menu */}
                          {noteMenuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-11 top-11 z-20 w-44 rounded-2xl bg-[#1F1F23] p-1.5 shadow-2xl border border-white/[0.08]"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  const dup: WebNote = {
                                    id: `note-${Date.now()}`,
                                    title: activeNote.title
                                      ? `${activeNote.title} (Copy)`
                                      : "Untitled note",
                                    body: activeNote.body,
                                    category: activeNote.category,
                                    updated_at: new Date().toISOString(),
                                  };
                                  setNotes((p) => [dup, ...p]);
                                  pushSync({ entity: "note", action: "upsert", item: dup });
                                  setNoteMenuOpen(false);
                                  setSelectedNoteId(dup.id);
                                }}
                                className="w-full px-3 h-9 rounded-xl text-left text-xs font-medium text-white hover:bg-white/[0.08] flex items-center gap-2.5 transition-colors"
                              >
                                <Copy className="w-3.5 h-3.5 text-[#8E8E93]" />
                                Duplicate
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  const id = activeNote.id;
                                  setNotes((p) => p.filter((x) => x.id !== id));
                                  pushSync({ entity: "note", action: "delete", id });
                                  setNoteMenuOpen(false);
                                  setSelectedNoteId(null);
                                }}
                                className="w-full px-3 h-9 rounded-xl text-left text-xs font-medium text-[#FF6B6B] hover:bg-[#FF6B6B]/15 flex items-center gap-2.5 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </motion.div>

                      {/* Uniform aspect-preserving header growth (zero horizontal stretching/warping) */}
                      <motion.div
                        initial={{ opacity: 0.72, scale: 0.88, y: -4 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.94 }}
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        style={{ transformOrigin: "left center" }}
                      >
                        <input
                          type="text"
                          value={activeNote.title}
                          onChange={(e) => {
                            const updated = {
                              ...activeNote,
                              title: e.target.value,
                              updated_at: new Date().toISOString(),
                            };
                            setNotes((p) =>
                              p.map((x) => (x.id === activeNote.id ? updated : x))
                            );
                            pushSync({ entity: "note", action: "upsert", item: updated });
                          }}
                          placeholder="Untitled note"
                          autoFocus={!activeNote.title}
                          className="w-full bg-transparent text-3xl font-bold tracking-[-0.025em] outline-none mb-4 text-white placeholder:text-[#6E6E73]"
                        />
                      </motion.div>

                      <motion.textarea
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.18, delay: 0.04 }}
                        value={activeNote.body}
                        onChange={(e) => {
                          const updated = {
                            ...activeNote,
                            body: e.target.value,
                            updated_at: new Date().toISOString(),
                          };
                          setNotes((p) =>
                            p.map((x) => (x.id === activeNote.id ? updated : x))
                          );
                          pushSync({ entity: "note", action: "upsert", item: updated });
                        }}
                        placeholder="Start typing..."
                        className="w-full flex-1 bg-transparent text-[15.5px] leading-relaxed text-white/85 outline-none resize-none min-h-[340px]"
                      />
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Figma × iOS Collaborative Note Share Modal */}
              {shareModalNoteId && (() => {
                const target = notes.find((n) => n.id === shareModalNoteId);
                if (!target) return null;
                return (
                  <WoodOSNoteShareModal
                    noteId={target.id}
                    noteTitle={target.title}
                    share={target.share ?? null}
                    onUpdated={(nextShare) => {
                      setNotes((prev) =>
                        prev.map((x) =>
                          x.id === target.id ? { ...x, share: nextShare } : x
                        )
                      );
                    }}
                    onClose={() => setShareModalNoteId(null)}
                  />
                );
              })()}
            </div>
          )}

          {/* ---------- FINANCES (WOODFINANCIAL SUITE) ---------- */}
          {page === "finances" && (
            <WoodOSFinancesView
              subTab={financeSubTab}
              onChangeSubTab={setFinanceSubTab}
              finance={finance}
              projectedMonths={projectedMonths}
              onChangeProjectedMonths={(m) => {
                setProjectedMonths(m);
                void loadFinance(m);
              }}
              onMutate={mutateFinance}
              onRefresh={() => loadFinance(projectedMonths)}
              loading={financeLoading}
            />
          )}

          {/* ---------- ACCOUNT & SYNC ---------- */}
          {page === "account" && (
            <div className="space-y-5 max-w-xl">
              <div>
                <p className="text-sm text-[#8E8E93]">WoodOS</p>
                <h1 className="text-3xl lg:text-4xl font-bold tracking-[-0.03em]">Account</h1>
              </div>

              {/* Appearance (Auto / Light / Dark) */}
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#8E8E93] px-1">Appearance</p>
                <div className="bg-[#141416] rounded-[20px] p-1.5 grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: "auto", label: "Auto" },
                      { id: "light", label: "Light" },
                      { id: "dark", label: "Dark" },
                    ] as const
                  ).map((opt) => {
                    const active = appearance === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAppearance(opt.id)}
                        className={`h-10 rounded-[14px] text-sm font-semibold transition-colors ${
                          active
                            ? "bg-[#2C2C30] text-white"
                            : "text-[#8E8E93] hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sync */}
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#8E8E93] px-1">Sync</p>
                <div className="bg-[#141416] rounded-[22px] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl bg-black flex items-center justify-center woodos-logo-badge">
                        <WoodOSLogoSVG size={18} />
                      </div>
                      <div>
                        <p className="text-[15px] font-semibold">WoodOS Cloud</p>
                        <p className="text-xs text-[#8E8E93] mt-0.5">
                          {supabaseSynced ? "Connected" : supabaseError || "Checking..."}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void loadAll();
                        void loadFinance(projectedMonths);
                      }}
                      className="h-9 px-4 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Sync
                    </button>
                  </div>

                  <div className="h-px bg-white/[0.06]" />

                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div>
                      <p className="text-lg font-bold tabular-nums">{books.length}</p>
                      <p className="text-[11px] text-[#8E8E93]">Books</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold tabular-nums">{weights.length}</p>
                      <p className="text-[11px] text-[#8E8E93]">Weights</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold tabular-nums">{notes.length}</p>
                      <p className="text-[11px] text-[#8E8E93]">Notes</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Data Import & Lock */}
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#8E8E93] px-1">Data</p>
                <div className="bg-[#141416] rounded-[22px] p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[15px] font-semibold">WoodFinancial JSON</p>
                    <p className="text-xs text-[#8E8E93] mt-0.5">
                      {finance.isLive ? "Live in Supabase" : "Ready for import"}
                    </p>
                    {accountMsg && <p className="text-xs text-[#8EC65A] mt-1">{accountMsg}</p>}
                  </div>
                  <input
                    ref={accountImportRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setAccountMsg("Importing...");
                      try {
                        const json = JSON.parse(await f.text());
                        await mutateFinance({ action: "import", data: json });
                        setAccountMsg("Imported to Supabase.");
                      } catch {
                        setAccountMsg("Import failed.");
                      } finally {
                        e.target.value = "";
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => accountImportRef.current?.click()}
                    className="h-9 px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={lockOS}
                className="w-full h-12 rounded-full bg-[#141416] hover:bg-[#1E1E22] text-[#FF6B6B] font-semibold text-sm flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" /> Lock WoodOS
              </button>
            </div>
          )}
        </div>
      </main>

      {/* ==================== MOBILE BOTTOM FLOATING BAR (<1024px) ==================== */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[428px] rounded-full bg-[#121214]/92 backdrop-blur-xl p-1.5 grid grid-cols-5 shadow-2xl z-40"
      >
        {(
          [
            { id: "overview", label: "Schedule", Icon: Sunrise },
            { id: "sleep", label: "Sleep", Icon: Moon },
            { id: "notes", label: "Notes", Icon: NotebookText },
            { id: "finances", label: "Finances", Icon: Wallet },
            { id: "account", label: "Account", Icon: User },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active =
            page === id || (id === "overview" && (page === "steps" || page === "weight" || page === "books"));
          return (
            <button
              key={id}
              type="button"
              onClick={() => setPage(id)}
              className={`h-[52px] rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? "bg-[#2A2A2E] text-white" : "text-[#8E8E93]"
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
