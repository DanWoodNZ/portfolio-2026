"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, Maximize, ChevronLeft, ChevronRight } from "lucide-react";
import { getVisualFeedItems } from "@/lib/cms";
import SafariVideo from "@/components/SafariVideo";

export interface FeedItem {
  id: string;
  title: string;
  aspectRatio: string;
  src?: string;
  order_index?: number;
}

const FALLBACK_FEED_DATA: FeedItem[] = [
  { id: "feed-1", title: "VISUAL EXPLORATION 01", aspectRatio: "aspect-[4/5]", src: "/assets/misc/placeholder.jpg", order_index: 1 },
  { id: "feed-2", title: "SYSTEM STUDY 02", aspectRatio: "aspect-[16/10]", src: "/assets/misc/placeholder.jpg", order_index: 2 },
  { id: "feed-3", title: "INTERFACE PROTOTYPE 03", aspectRatio: "aspect-[1/1]", src: "/assets/misc/placeholder.jpg", order_index: 3 },
  { id: "feed-4", title: "DESIGN TOKEN 04", aspectRatio: "aspect-[3/4]", src: "/assets/misc/placeholder.jpg", order_index: 4 },
  { id: "feed-5", title: "COMPONENT ARCHITECTURE 05", aspectRatio: "aspect-[4/3]", src: "/assets/misc/placeholder.jpg", order_index: 5 },
  { id: "feed-6", title: "MOBILE INTERACTION 06", aspectRatio: "aspect-[9/16]", src: "/assets/misc/placeholder.jpg", order_index: 6 },
  { id: "feed-7", title: "TYPOGRAPHIC SCALE 07", aspectRatio: "aspect-[1/1]", src: "/assets/misc/placeholder.jpg", order_index: 7 },
  { id: "feed-8", title: "MOTION PROTOTYPE 08", aspectRatio: "aspect-[16/9]", src: "/assets/misc/placeholder.jpg", order_index: 8 },
  { id: "feed-9", title: "ICONOGRAPHY SYSTEM 09", aspectRatio: "aspect-[4/5]", src: "/assets/misc/placeholder.jpg", order_index: 9 },
  { id: "feed-10", title: "SPATIAL INTERFACE 10", aspectRatio: "aspect-[16/10]", src: "/assets/misc/placeholder.jpg", order_index: 10 },
  { id: "feed-11", title: "SYSTEM ARCHIVE 11", aspectRatio: "aspect-[3/4]", src: "/assets/misc/placeholder.jpg", order_index: 11 },
  { id: "feed-12", title: "BRAND GUIDELINES 12", aspectRatio: "aspect-[1/1]", src: "/assets/misc/placeholder.jpg", order_index: 12 },
];

const isVideo = (src?: string) => {
  if (!src) return false;
  const lower = src.toLowerCase();
  return (
    lower.endsWith(".mp4") ||
    lower.endsWith(".webm") ||
    lower.endsWith(".mov") ||
    lower.startsWith("data:video/") ||
    lower.includes(".mp4?") ||
    lower.includes(".webm?")
  );
};

interface VisualFeedCardProps {
  item: FeedItem;
  colIdx: number;
  rowIdx: number;
  colCount: number;
  onSelect: () => void;
}

function VisualFeedCard({ item, colIdx, rowIdx, colCount, onSelect }: VisualFeedCardProps) {
  const slotRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"hidden" | "entering" | "static">("hidden");

  // Compute Shopify.design directional fan-in, upward glide, and organic duration per card
  const motionVars = useMemo(() => {
    const seed = colIdx * 7 + rowIdx * 13;
    const colSpread = colCount === 1 ? 0 : (colIdx / (colCount - 1)) * 2 - 1;
    const isCompact = colCount <= 2;
    const xSpread = isCompact ? 80 : 320;
    const yBase = isCompact ? 120 : 280;
    const yStep = isCompact ? 40 : 90;
    const dur = 1.5 + (seed % 4) * 0.2;
    const delay = colIdx * 0.06;

    return {
      durMs: Math.round((dur + delay) * 1000),
      style: {
        "--card-x": `${Math.round(colSpread * xSpread)}px`,
        "--card-y": `${yBase + (rowIdx % 3) * yStep}px`,
        "--card-dur": `${dur.toFixed(1)}s`,
        "--card-delay": `${delay.toFixed(2)}s`,
      } as React.CSSProperties,
    };
  }, [colIdx, rowIdx, colCount]);

  useEffect(() => {
    if (phase !== "hidden") return;
    const slot = slotRef.current;
    if (!slot) return;

    // Immediately settle when user prefers reduced motion
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setPhase("static");
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            observer.disconnect();
            setPhase("entering");
            break;
          }
        }
      },
      { threshold: 0, rootMargin: "0px 0px -4% 0px" }
    );

    observer.observe(slot);
    return () => observer.disconnect();
  }, [phase]);

  // Transition cleanly from entrance animation to spring-hover static state
  useEffect(() => {
    if (phase !== "entering") return;
    const card = cardRef.current;
    if (!card) return;

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      setPhase("static");
    };

    card.addEventListener("animationend", finish, { once: true });
    // Safety fallback in case the browser tab was backgrounded mid-animation
    const safetyTimer = window.setTimeout(finish, motionVars.durMs + 300);

    return () => {
      card.removeEventListener("animationend", finish);
      window.clearTimeout(safetyTimer);
    };
  }, [phase, motionVars.durMs]);

  const phaseClass =
    phase === "entering" ? "card-in" : phase === "static" ? "card-static" : "";

  return (
    <div ref={slotRef} className="w-full">
      <div
        ref={cardRef}
        style={motionVars.style}
        onClick={onSelect}
        className={`visual-feed-card ${phaseClass} group block w-full rounded-[12px] border border-white/12 overflow-hidden relative cursor-pointer shadow-lg bg-[#141414] h-auto`}
      >
        {isVideo(item.src) ? (
          <SafariVideo
            src={item.src}
            preload="auto"
            rootMargin="600px 0px"
            className="w-full h-auto block"
          />
        ) : (
          <img
            src={item.src || "/assets/misc/placeholder.jpg"}
            alt={item.title}
            loading="eager"
            decoding="async"
            fetchPriority="low"
            className="w-full h-auto block"
          />
        )}
        {/* Maximize Icon on hover in bottom right corner without dark overlay */}
        <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-10">
          <div className="w-8 h-8 rounded-[6px] bg-black/60 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white shadow-md">
            <Maximize size={14} strokeWidth={2} />
          </div>
        </div>
      </div>
    </div>
  );
}

interface MasonryFeedProps {
  initialItems?: FeedItem[];
  className?: string;
}

export default function MasonryFeed({ initialItems, className }: MasonryFeedProps = {}) {
  const [feedItems, setFeedItems] = useState<FeedItem[]>(() =>
    initialItems && initialItems.length > 0
      ? [...initialItems].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
      : FALLBACK_FEED_DATA
  );
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [colCount, setColCount] = useState<number>(3);

  // Sync single responsive column count so each video/image mounts only once
  useEffect(() => {
    const mqDesktop = window.matchMedia("(min-width: 1024px)");
    const mqTablet = window.matchMedia("(min-width: 768px)");

    const syncCols = () => {
      if (mqDesktop.matches) setColCount(3);
      else if (mqTablet.matches) setColCount(2);
      else setColCount(1);
    };

    syncCols();
    mqDesktop.addEventListener("change", syncCols);
    mqTablet.addEventListener("change", syncCols);
    return () => {
      mqDesktop.removeEventListener("change", syncCols);
      mqTablet.removeEventListener("change", syncCols);
    };
  }, []);

  const loadFeed = async () => {
    const items = await getVisualFeedItems();
    if (items && items.length > 0) {
      const sorted = [...items].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
      setFeedItems(sorted);
    }
  };

  useEffect(() => {
    loadFeed();
    const handleUpdate = () => {
      loadFeed();
    };
    window.addEventListener("visual-feed-updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    window.addEventListener("storage-update", handleUpdate);

    let bc1: BroadcastChannel | null = null;
    let bc2: BroadcastChannel | null = null;
    try {
      bc1 = new BroadcastChannel("cms_channel");
      bc1.onmessage = () => loadFeed();
      bc2 = new BroadcastChannel("portfolio-sync");
      bc2.onmessage = () => loadFeed();
    } catch {
      // BroadcastChannel not supported
    }

    return () => {
      window.removeEventListener("visual-feed-updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
      window.removeEventListener("storage-update", handleUpdate);
      bc1?.close();
      bc2?.close();
    };
  }, []);

  // Pre-decode all feed images in the background while user is above the fold
  useEffect(() => {
    if (typeof window === "undefined") return;
    const preloaded: HTMLImageElement[] = [];

    for (const item of feedItems) {
      if (!item.src || isVideo(item.src)) continue;
      const img = new window.Image();
      img.decoding = "async";
      img.src = item.src;
      img.decode?.().catch(() => {});
      preloaded.push(img);
    }

    return () => {
      preloaded.length = 0;
    };
  }, [feedItems]);

  const currentItem = selectedIndex !== null ? feedItems[selectedIndex] : null;

  const goNext = () => {
    setSelectedIndex((prev) =>
      prev !== null ? (prev + 1) % feedItems.length : null
    );
  };

  const goPrev = () => {
    setSelectedIndex((prev) =>
      prev !== null ? (prev - 1 + feedItems.length) % feedItems.length : null
    );
  };

  // Keyboard navigation: Escape to close, Left/Right arrows to loop infinitely
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedIndex === null) return;
      if (e.key === "Escape") setSelectedIndex(null);
      if (e.key === "ArrowRight") {
        setSelectedIndex((prev) =>
          prev !== null ? (prev + 1) % feedItems.length : null
        );
      }
      if (e.key === "ArrowLeft") {
        setSelectedIndex((prev) =>
          prev !== null ? (prev - 1 + feedItems.length) % feedItems.length : null
        );
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedIndex, feedItems.length]);

  const columns = useMemo(() => {
    const cols: { item: FeedItem; globalIdx: number }[][] = Array.from(
      { length: colCount },
      () => []
    );
    feedItems.forEach((item, idx) => {
      cols[idx % colCount].push({ item, globalIdx: idx });
    });
    return cols;
  }, [feedItems, colCount]);

  return (
    <div className={`py-12 md:py-24 overflow-x-clip ${className || ""}`}>
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
      >
        {columns.map((col, colIdx) => (
          <div key={colIdx} className="flex flex-col gap-2">
            {col.map(({ item, globalIdx }, rowIdx) => (
              <VisualFeedCard
                key={item.id}
                item={item}
                colIdx={colIdx}
                rowIdx={rowIdx}
                colCount={colCount}
                onSelect={() => setSelectedIndex(globalIdx)}
              />
            ))}
          </div>
        ))}
      </div>

      {/* Lightbox Modal */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {currentItem && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: "easeInOut" }}
                className="fixed inset-0 z-[9999] flex items-center justify-center p-4 md:p-12"
              >
                {/* Backdrop with subtle fade and blur */}
                <div
                  className="absolute inset-0 bg-black/85 backdrop-blur-md"
                  onClick={() => setSelectedIndex(null)}
                />

                {/* Static Top-Right Close Icon */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedIndex(null);
                  }}
                  className="fixed top-4 right-4 md:top-8 md:right-8 z-50 w-12 h-12 rounded-full bg-[#1D1D1D] flex items-center justify-center text-white hover:scale-105 transition-all shadow-2xl cursor-pointer"
                  aria-label="Close"
                >
                  <X size={20} strokeWidth={2} />
                </button>

                {/* Left Navigation Arrow */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                  className="fixed left-4 md:left-8 z-50 w-12 h-12 rounded-full bg-[#1D1D1D] flex items-center justify-center text-white hover:scale-105 transition-all shadow-2xl cursor-pointer"
                  aria-label="Previous"
                >
                  <ChevronLeft size={24} strokeWidth={2} />
                </button>

                {/* Right Navigation Arrow */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext();
                  }}
                  className="fixed right-4 md:right-8 z-50 w-12 h-12 rounded-full bg-[#1D1D1D] flex items-center justify-center text-white hover:scale-105 transition-all shadow-2xl cursor-pointer"
                  aria-label="Next"
                >
                  <ChevronRight size={24} strokeWidth={2} />
                </button>

                {/* Lightbox Content Container */}
                <div
                  className="relative z-10 w-full max-w-4xl flex flex-col items-center justify-center p-4 md:p-8 cursor-default animate-in zoom-in-95 duration-300"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Media Container */}
                  <div className="relative flex items-center justify-center max-w-full max-h-[85vh]">
                    {isVideo(currentItem.src) ? (
                      <SafariVideo
                        src={currentItem.src}
                        onClick={(e) => {
                          e.stopPropagation();
                          const v = e.currentTarget;
                          if (v.paused) v.play();
                          else v.pause();
                        }}
                        className="max-w-full max-h-[85vh] w-auto h-auto object-contain block mx-auto rounded-[8px] border border-white/[0.06] cursor-pointer"
                      />
                    ) : (
                      <img
                        src={currentItem.src || "/assets/misc/placeholder.jpg"}
                        alt={currentItem.title}
                        className="max-w-full max-h-[85vh] w-auto h-auto object-contain block mx-auto rounded-[8px] border border-white/[0.06]"
                      />
                    )}
                  </div>

                  {/* Caption below item */}
                  <div className="w-full text-center">
                    <span className="text-mono-small text-white/40 mt-3 block uppercase tracking-wider">
                      {currentItem.title}
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
