"use client";

import React, { useEffect, useState } from "react";
import { Delete } from "lucide-react";

export function WoodOSLogoSVG({ size = 56 }: { size?: number }) {
  const height = Math.round(size * (704 / 550));
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 100 128"
      fill="none"
      aria-label="WoodOS Logo"
    >
      <rect x="0" y="0" width="16.5" height="85.9" fill="white" />
      <rect x="14.2" y="83.6" width="16.2" height="44.4" fill="white" />
      <rect x="28.2" y="41.6" width="16.2" height="44.2" fill="white" />
      <rect x="41.8" y="0" width="16.5" height="44.2" fill="white" />
      <rect x="55.8" y="41.6" width="16.5" height="44.2" fill="white" />
      <rect x="69.8" y="83.6" width="16.2" height="44.4" fill="white" />
      <rect x="83.8" y="0" width="16.2" height="85.9" fill="white" />
    </svg>
  );
}

interface PinGateProps {
  onUnlocked: () => void;
}

export default function WoodOSPinGate({ onUnlocked }: PinGateProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submitPin = async (candidate: string) => {
    if (!candidate.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/os/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: candidate }),
      });
      if (res.ok) {
        onUnlocked();
      } else {
        setError("Incorrect PIN");
        setPin("");
      }
    } catch {
      setError("Network error — try again");
    } finally {
      setBusy(false);
    }
  };

  const pushDigit = (d: string) => {
    if (busy || pin.length >= 6) return;
    setError("");
    const next = pin + d;
    setPin(next);
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const popDigit = () => {
    if (busy) return;
    setPin((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= "0" && e.key <= "9") {
        pushDigit(e.key);
      } else if (e.key === "Backspace") {
        popDigit();
      } else if (e.key === "Enter" && pin.length > 0) {
        void submitPin(pin);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const rows = [
    ["1", "2", "3"],
    ["4", "5", "6"],
    ["7", "8", "9"],
    ["clear", "0", "back"],
  ];

  return (
    <div className="min-h-dvh bg-black text-white flex flex-col items-center justify-center px-6 py-12 relative overflow-hidden">
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] h-[380px] rounded-full opacity-25 blur-3xl"
        style={{
          background: "radial-gradient(circle, rgba(181,148,245,0.45) 0%, rgba(0,0,0,0) 70%)",
        }}
      />

      <div className="relative z-10 w-full max-w-[320px] flex flex-col items-center">
        <WoodOSLogoSVG size={60} />

        <h1 className="mt-6 text-2xl font-semibold tracking-tight">WoodOS</h1>
        <p className="mt-1.5 text-sm text-[#8E8E93]">Enter your PIN to unlock</p>

        {/* PIN Dots */}
        <div className="mt-7 mb-2 flex items-center gap-3.5 h-6">
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`w-3 h-3 rounded-full transition-all duration-150 ${
                idx < pin.length
                  ? "bg-white scale-110"
                  : "bg-white/15"
              }`}
            />
          ))}
        </div>

        <div className="h-5 mb-5 text-xs font-medium text-[#FF6B6B]">
          {error || (busy ? "Unlocking..." : "")}
        </div>

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-3.5 w-full max-w-[264px]">
          {rows.flat().map((key) => {
            if (key === "clear") {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPin("")}
                  className="h-[68px] rounded-full text-xs font-medium text-[#8E8E93] hover:text-white transition-colors"
                >
                  Clear
                </button>
              );
            }
            if (key === "back") {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={popDigit}
                  aria-label="Delete digit"
                  className="h-[68px] rounded-full flex items-center justify-center text-[#8E8E93] hover:text-white transition-colors"
                >
                  <Delete className="w-5 h-5" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => pushDigit(key)}
                className="h-[68px] rounded-full bg-[#141416] hover:bg-[#1E1E22] active:scale-95 text-2xl font-medium tabular-nums text-white transition-all"
              >
                {key}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
