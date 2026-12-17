"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";

interface VintageScoreboardProps {
  score: number;
  high: number;
  flashKey: number;
}

/**
 * 5x7 dot-matrix patterns matching classic incandescent bulb scoreboards
 * (recessed circular sockets with warm amber glowing bulbs).
 */
const DIGIT_PATTERNS: Record<string, string[]> = {
  "0": [
    "01110",
    "10001",
    "10001",
    "10001",
    "10001",
    "10001",
    "01110",
  ],
  "1": [
    "00100",
    "01100",
    "00100",
    "00100",
    "00100",
    "00100",
    "01110",
  ],
  "2": [
    "01110",
    "10001",
    "00001",
    "00110",
    "01000",
    "10000",
    "11111",
  ],
  "3": [
    "01110",
    "10001",
    "00001",
    "00110",
    "00001",
    "10001",
    "01110",
  ],
  "4": [
    "00010",
    "00110",
    "01010",
    "10010",
    "11111",
    "00010",
    "00010",
  ],
  "5": [
    "11111",
    "10000",
    "11110",
    "00001",
    "00001",
    "10001",
    "01110",
  ],
  "6": [
    "01110",
    "10000",
    "11110",
    "10001",
    "10001",
    "10001",
    "01110",
  ],
  "7": [
    "11111",
    "00001",
    "00010",
    "00100",
    "01000",
    "01000",
    "01000",
  ],
  "8": [
    "01110",
    "10001",
    "10001",
    "01110",
    "10001",
    "10001",
    "01110",
  ],
  "9": [
    "01110",
    "10001",
    "10001",
    "01111",
    "00001",
    "00010",
    "01100",
  ],
};

function BulbDigit({ char, dimmed = false }: { char: string; dimmed?: boolean }) {
  const rows = DIGIT_PATTERNS[char] || DIGIT_PATTERNS["0"];
  return (
    <div className="grid grid-cols-5 gap-[2px] sm:gap-[2.5px]">
      {rows.map((row, rIdx) =>
        row.split("").map((cell, cIdx) => {
          const lit = cell === "1" && !dimmed;
          return (
            <span
              key={`${rIdx}-${cIdx}`}
              className="w-[4.5px] h-[4.5px] sm:w-[5.5px] sm:h-[5.5px] rounded-full block transition-all duration-150"
              style={
                lit
                  ? {
                      background:
                        "radial-gradient(circle at 38% 35%, #FFF8D6 0%, #FFC84A 45%, #E87D14 95%)",
                      boxShadow:
                        "0 0 5px rgba(255, 190, 60, 0.9), 0 0 11px rgba(255, 140, 24, 0.55), inset 0 0 1px rgba(255,255,255,0.8)",
                    }
                  : {
                      background:
                        "radial-gradient(circle at 40% 35%, #161C22 0%, #090C0F 75%, #050708 100%)",
                      boxShadow: "inset 0 1px 1.5px rgba(0,0,0,0.9), 0 0.5px 0 rgba(255,255,255,0.08)",
                    }
              }
            />
          );
        })
      )}
    </div>
  );
}

function BulbNumber({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(99, value));
  const tens = Math.floor(clamped / 10);
  const ones = clamped % 10;
  return (
    <div className="flex items-center gap-2 sm:gap-2.5 px-2 py-1.5 rounded-[4px] bg-[#0B0F13]/85 border border-white/[0.06] shadow-[inset_0_2px_6px_rgba(0,0,0,0.9)]">
      <BulbDigit char={String(tens)} dimmed={clamped < 10} />
      <BulbDigit char={String(ones)} dimmed={false} />
    </div>
  );
}

export default function VintageScoreboard({
  score,
  high,
  flashKey,
}: VintageScoreboardProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, x: -56, scale: 0.96, filter: "blur(6px)" }
      }
      animate={
        prefersReducedMotion
          ? { opacity: 1 }
          : {
              opacity: 1,
              x: 0,
              scale: 1,
              filter: "blur(0px)",
              transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] },
            }
      }
      exit={
        prefersReducedMotion
          ? { opacity: 0 }
          : {
              opacity: 0,
              x: -36,
              scale: 0.96,
              filter: "blur(6px)",
              transition: { duration: 0.28, ease: [0.4, 0, 1, 1] },
            }
      }
      aria-label={`Scoreboard: Score ${score}, High ${high}`}
      className="pointer-events-none select-none"
    >
      {/* Distressed brushed galvanized steel outer cabinet */}
      <div
        className="relative rounded-[6px] p-[3px] shadow-[0_18px_45px_rgba(0,0,0,0.85),0_2px_10px_rgba(0,0,0,0.6)]"
        style={{
          background:
            "linear-gradient(145deg, #7A7F80 0%, #4E5457 28%, #2E3336 62%, #5C6163 100%)",
        }}
      >
        {/* Inner dark weathered charcoal-navy steel faceplate */}
        <div
          className="relative rounded-[4px] overflow-hidden border border-black/70"
          style={{
            background:
              "linear-gradient(165deg, #212C35 0%, #161E25 52%, #11171D 100%)",
          }}
        >
          {/* Subtle distressed metal scuff / overhead light sheen */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-30"
            style={{
              background:
                "radial-gradient(ellipse at 25% 0%, rgba(255,255,255,0.22) 0%, transparent 60%), repeating-linear-gradient(90deg, rgba(255,255,255,0.015) 0px, rgba(255,255,255,0.015) 1px, transparent 1px, transparent 4px)",
            }}
          />

          {/* Tiny industrial corner rivets */}
          <span className="absolute top-1.5 left-1.5 w-1 h-1 rounded-full bg-[#5B6368] shadow-[inset_0_0.5px_1px_rgba(0,0,0,0.8)]" />
          <span className="absolute top-1.5 right-1.5 w-1 h-1 rounded-full bg-[#5B6368] shadow-[inset_0_0.5px_1px_rgba(0,0,0,0.8)]" />
          <span className="absolute bottom-1.5 left-1.5 w-1 h-1 rounded-full bg-[#5B6368] shadow-[inset_0_0.5px_1px_rgba(0,0,0,0.8)]" />
          <span className="absolute bottom-1.5 right-1.5 w-1 h-1 rounded-full bg-[#5B6368] shadow-[inset_0_0.5px_1px_rgba(0,0,0,0.8)]" />

          {/* Two vintage metal panels separated by a galvanized vertical seam */}
          <div className="relative z-10 flex items-stretch divide-x divide-[#6A7176]/55">
            {/* SCORE Panel */}
            <div className="px-3 py-2.5 sm:px-3.5 sm:py-3 flex flex-col items-center gap-1.5">
              <span
                className="font-sans font-extrabold uppercase tracking-[0.08em] text-[11px] sm:text-[13px] leading-none"
                style={{
                  color: "#E8E2D2",
                  textShadow: "0 1px 2px rgba(0,0,0,0.85)",
                  transform: "scaleX(0.9)",
                }}
              >
                SCORE
              </span>
              <motion.div
                key={`score-${flashKey}`}
                animate={
                  flashKey > 0 && !prefersReducedMotion
                    ? { scale: [1, 1.05, 1] }
                    : undefined
                }
                transition={{ duration: 0.25 }}
              >
                <BulbNumber value={score} />
              </motion.div>
            </div>

            {/* HIGH Panel */}
            <div className="px-3 py-2.5 sm:px-3.5 sm:py-3 flex flex-col items-center gap-1.5">
              <span
                className="font-sans font-extrabold uppercase tracking-[0.08em] text-[11px] sm:text-[13px] leading-none"
                style={{
                  color: "#E8E2D2",
                  textShadow: "0 1px 2px rgba(0,0,0,0.85)",
                  transform: "scaleX(0.9)",
                }}
              >
                HIGH
              </span>
              <BulbNumber value={high} />
            </div>
          </div>

          {/* Subtle vintage bottom trim bar with glowing indicator lights */}
          <div className="relative z-10 border-t border-[#6A7176]/45 px-3 py-1 flex items-center justify-between bg-black/25">
            <div className="flex items-center gap-1.5">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={
                  score > 0
                    ? {
                        background: "#FF9B26",
                        boxShadow: "0 0 6px rgba(255,155,38,0.9)",
                      }
                    : {
                        background: "#1A2026",
                        boxShadow: "inset 0 0.5px 1px rgba(0,0,0,0.9)",
                      }
                }
              />
              <span className="font-mono text-[8px] tracking-[0.14em] uppercase text-[#C9C3B4]/75">
                3 PT
              </span>
            </div>
            <span className="font-mono text-[8px] tracking-[0.1em] uppercase text-[#C9C3B4]/55">
              STREAK
            </span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
