"use client";

import React, { useState } from "react";
import { Globe, Link2, Loader2, Search, X } from "lucide-react";
import logosData from "@/data/woodos/logos.json";

export const LIGHT_INVERT_LOGOS = new Set([
  "/logos/apple-tv.png",
  "/logos/apple.png",
  "/logos/aut-student-loan.png",
  "/logos/hbomax.png",
  "/logos/huel.png",
  "/logos/uber.png",
  "/logos/volvo-car.png",
  "/logos/empower-white.png",
]);

export function shouldInvertLogoInLightMode(url?: string | null): boolean {
  if (!url) return false;
  return LIGHT_INVERT_LOGOS.has(url) || url.toLowerCase().endsWith("-white.png");
}

interface SearchLogoResult {
  id: string;
  label: string;
  url: string;
  source: string;
}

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
  const [activeTab, setActiveTab] = useState<"search" | "logos" | "credit-cards">(defaultTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchLogoResult[]>([]);
  const [searchAttempted, setSearchAttempted] = useState(false);
  const [customUrl, setCustomUrl] = useState("");

  const isCard = Boolean(value && value.includes("/credit-cards/"));

  const runSearch = async () => {
    const q = searchQuery.trim();
    if (!q || searching) return;
    setSearching(true);
    setSearchAttempted(true);
    try {
      const res = await fetch(`/api/os/logos/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(Array.isArray(data.results) ? data.results : []);
      }
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setActiveTab(isCard ? "credit-cards" : defaultTab);
          setCustomUrl(value && value.startsWith("http") ? value : "");
          setOpen(true);
        }}
        className={`${
          isCard ? "w-16 h-11 rounded-lg" : "w-12 h-12 rounded-full"
        } bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center overflow-hidden transition-colors shrink-0 disabled:opacity-50`}
        title="Choose logo or search web"
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={value}
            alt="Selected logo"
            data-light-invert={shouldInvertLogoInLightMode(value) ? "true" : undefined}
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
            className="w-full max-w-[500px] max-h-[82vh] flex flex-col bg-[#141416] rounded-[24px] overflow-hidden shadow-2xl"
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

              <div className="flex bg-[#1B1B1F] p-1 rounded-full mt-4 gap-1">
                {(
                  [
                    { id: "search", label: "Search / URL" },
                    { id: "logos", label: `Logos (${logosData.logos.length})` },
                    { id: "credit-cards", label: `Cards (${logosData.creditCards.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`flex-1 py-2 text-xs font-semibold rounded-full transition-colors ${
                      activeTab === t.id
                        ? "bg-white text-black"
                        : "text-[#8E8E93] hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-4">
              {activeTab === "search" && (
                <div className="space-y-4">
                  {/* Live Web Brand Logo Search */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#8E8E93] flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5" /> Search brand logos
                    </p>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-[#8E8E93] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void runSearch();
                            }
                          }}
                          placeholder="Shopify, Huel, Equinox, Netflix..."
                          className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#1B1B1F] text-sm text-white placeholder:text-[#6E6E73] outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void runSearch()}
                        disabled={searching || !searchQuery.trim()}
                        className="h-10 px-4 rounded-xl bg-white text-black text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1.5"
                      >
                        {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Search"}
                      </button>
                    </div>
                  </div>

                  {searchResults.length > 0 && (
                    <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
                      {searchResults.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onChange(item.url);
                            setOpen(false);
                          }}
                          title={`${item.label} (${item.source})`}
                          className="group flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-[#1B1B1F] hover:bg-white/10 transition-colors"
                        >
                          <div className="w-12 h-12 rounded-xl overflow-hidden bg-white/[0.06] flex items-center justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.url}
                              alt={item.label}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span className="text-[10px] text-[#8E8E93] truncate w-full text-center">
                            {item.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchAttempted && !searching && searchResults.length === 0 && (
                    <p className="text-xs text-[#8E8E93] text-center py-3">
                      No logos found—try another keyword or paste a direct image URL below.
                    </p>
                  )}

                  {/* Paste Any Direct Image URL */}
                  <div className="pt-2 border-t border-white/[0.06] space-y-2">
                    <p className="text-xs font-medium text-[#8E8E93] flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5" /> Or paste any image URL
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={customUrl}
                        onChange={(e) => setCustomUrl(e.target.value)}
                        placeholder="https://example.com/logo.png"
                        className="flex-1 h-10 px-3 rounded-xl bg-[#1B1B1F] text-sm text-white placeholder:text-[#6E6E73] outline-none"
                      />
                      <button
                        type="button"
                        disabled={!customUrl.trim().startsWith("http")}
                        onClick={() => {
                          onChange(customUrl.trim());
                          setOpen(false);
                        }}
                        className="h-10 px-4 rounded-xl bg-white text-black text-xs font-semibold disabled:opacity-40"
                      >
                        Use URL
                      </button>
                    </div>
                  </div>
                </div>
              )}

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
                      className={`aspect-square rounded-2xl bg-[#1B1B1F] overflow-hidden hover:bg-white/10 transition-all p-1.5 flex items-center justify-center ${
                        value === logo ? "ring-2 ring-white" : ""
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={logo}
                        alt={logo}
                        data-light-invert={shouldInvertLogoInLightMode(logo) ? "true" : undefined}
                        className="w-full h-full object-contain rounded-lg"
                      />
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
                      className={`aspect-[1.58/1] rounded-2xl bg-[#1B1B1F] overflow-hidden hover:bg-white/10 transition-all p-1.5 ${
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
                  className="mt-2 w-full h-10 rounded-full bg-[#FF6B6B]/15 hover:bg-[#FF6B6B]/25 text-[#FF6B6B] text-xs font-semibold transition-colors"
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
