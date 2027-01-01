"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import logosData from "@/data/woodos/logos.json";

interface WoodOSLogoPickerProps {
  value: string | null;
  onChange: (value: string | null) => void;
  defaultTab?: "logos" | "credit-cards";
  disabled?: boolean;
}

export default function WoodOSLogoPicker({
  value,
  onChange,
  defaultTab = "logos",
  disabled = false,
}: WoodOSLogoPickerProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"logos" | "credit-cards">(defaultTab);

  const isCard = Boolean(value && value.includes("/credit-cards/"));

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setActiveTab(isCard ? "credit-cards" : defaultTab);
          setOpen(true);
        }}
        className={`${
          isCard ? "w-16 h-11 rounded-lg" : "w-12 h-12 rounded-full"
        } bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center overflow-hidden transition-colors shrink-0 disabled:opacity-50`}
        title="Choose logo or card image"
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt="Selected logo"
            className={`w-full h-full ${isCard ? "object-contain" : "object-cover"}`}
          />
        ) : (
          <span className="text-[11px] font-medium text-[#8E8E93]">Logo</span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-[460px] max-h-[80vh] flex flex-col bg-[#141416] rounded-[24px] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 pb-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Select Image</h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#8E8E93] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex bg-black p-1 rounded-full mt-4 gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("logos")}
                  className={`flex-1 py-2 text-xs font-semibold rounded-full transition-colors ${
                    activeTab === "logos"
                      ? "bg-white text-black"
                      : "text-[#8E8E93] hover:text-white"
                  }`}
                >
                  Logos ({logosData.logos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("credit-cards")}
                  className={`flex-1 py-2 text-xs font-semibold rounded-full transition-colors ${
                    activeTab === "credit-cards"
                      ? "bg-white text-black"
                      : "text-[#8E8E93] hover:text-white"
                  }`}
                >
                  Credit Cards ({logosData.creditCards.length})
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-5">
              {activeTab === "logos" && (
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
                  {logosData.logos.map((logo) => (
                    <button
                      key={logo}
                      type="button"
                      onClick={() => {
                        onChange(logo);
                        setOpen(false);
                      }}
                      className={`aspect-square rounded-2xl bg-black/60 overflow-hidden hover:bg-white/10 transition-all ${
                        value === logo ? "ring-2 ring-white" : ""
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={logo} alt={logo} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

              {activeTab === "credit-cards" && (
                <div className="grid grid-cols-2 gap-3">
                  {logosData.creditCards.map((card) => (
                    <button
                      key={card}
                      type="button"
                      onClick={() => {
                        onChange(card);
                        setOpen(false);
                      }}
                      className={`aspect-[1.58/1] rounded-2xl bg-black/60 overflow-hidden hover:bg-white/10 transition-all p-1 ${
                        value === card ? "ring-2 ring-white" : ""
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={card} alt={card} className="w-full h-full object-contain" />
                    </button>
                  ))}
                </div>
              )}

              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                  className="mt-5 w-full h-10 rounded-full bg-[#FF6B6B]/15 hover:bg-[#FF6B6B]/25 text-[#FF6B6B] text-xs font-semibold transition-colors"
                >
                  Remove Selection
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
