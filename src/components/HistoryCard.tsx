"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { getHistoryPhotos, HistoryPhotoItem } from "@/lib/cms";
import { INITIAL_HISTORY_PHOTOS } from "@/data/projects";

export default function HistoryCard() {
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);
  const [photos, setPhotos] = useState<HistoryPhotoItem[]>(INITIAL_HISTORY_PHOTOS);

  useEffect(() => {
    const fetchPhotos = async () => {
      const live = await getHistoryPhotos();
      if (live && live.length > 0) {
        setPhotos(live);
      }
    };
    fetchPhotos();
    window.addEventListener("history-updated", fetchPhotos);
    window.addEventListener("storage-update", fetchPhotos);
    window.addEventListener("storage", fetchPhotos);
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("cms_channel");
      bc.onmessage = () => fetchPhotos();
    } catch (e) {}
    return () => {
      window.removeEventListener("history-updated", fetchPhotos);
      window.removeEventListener("storage-update", fetchPhotos);
      window.removeEventListener("storage", fetchPhotos);
      if (bc) bc.close();
    };
  }, []);

  const goNext = () => {
    setSelectedPhotoIndex((prev) =>
      prev !== null ? (prev + 1) % photos.length : null
    );
  };

  const goPrev = () => {
    setSelectedPhotoIndex((prev) =>
      prev !== null ? (prev - 1 + photos.length) % photos.length : null
    );
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedPhotoIndex === null) return;
      if (e.key === "Escape") setSelectedPhotoIndex(null);
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedPhotoIndex, photos.length]);

  // Lock body scroll when lightbox is open
  useEffect(() => {
    if (selectedPhotoIndex !== null) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [selectedPhotoIndex]);

  const STACK_STYLES = [
    { outer: "top-0 left-0 animate-float-1 z-10", inner: "group-hover/stack:-translate-x-1 group-hover/stack:-translate-y-1 group-hover/stack:-rotate-8" },
    { outer: "top-1 left-14 animate-float-2 z-20", inner: "group-hover/stack:translate-x-1.5 group-hover/stack:-translate-y-0.5 group-hover/stack:rotate-8" },
    { outer: "top-10 left-3 animate-float-3 z-30", inner: "group-hover/stack:-translate-x-0.5 group-hover/stack:translate-y-1.5 group-hover/stack:-rotate-4" },
    { outer: "top-12 left-16 animate-float-4 z-40", inner: "group-hover/stack:translate-x-2 group-hover/stack:translate-y-1 group-hover/stack:rotate-4" },
  ];

  return (
    <>
      <div className="col-span-full lg:col-span-1 bg-black border border-white/12 rounded-[12px] p-6 flex flex-col justify-between h-auto lg:h-[calc((100svh-88px)/2)] lg:min-h-[360px] overflow-hidden group/card">
        {/* Top-Left Polaroid Stack Area */}
        <div
          className="relative w-full h-[140px] md:h-[160px] flex items-start justify-start cursor-pointer group/stack pt-1 pl-1"
          onClick={() => setSelectedPhotoIndex(0)}
        >
          {photos.slice(0, 4).map((photo, idx) => {
              const style = STACK_STYLES[idx % STACK_STYLES.length];
              return (
                <div key={photo.id || idx} className={`absolute ${style.outer}`}>
                  <motion.div
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    className={`w-[80px] h-[80px] rounded-[8px] bg-white p-1 shadow-xl overflow-hidden transition-all duration-300 ease-out group-hover/stack:scale-105 group-hover/stack:z-50 ${style.inner}`}
                  >
                    <img
                      src={photo.src}
                      alt={photo.alt || "History photo"}
                      className="w-full h-full object-cover rounded-[4px]"
                    />
                  </motion.div>
                </div>
              );
            })}
        </div>

        {/* Bottom Text Area (Space in-between fills automatically via justify-between) */}
        <div className="space-y-2 mt-auto pt-4">
          <h2 className="text-body-small font-medium text-white leading-snug">
            A little background
          </h2>
          <p className="text-[15px] md:text-[16px] text-white/50 leading-[24px]">
            My path to design was a little unconventional. I have degrees in film and software engineering, and spent time making movies and running a creative agency before pivoting into product design. I’m a dual citizen of 🇳🇿 New Zealand and the 🇺🇸 US and have spent most of my life between both. Today, I live in Hoboken with my wife Paige, our daughter Elva, and our dog Archie. Outside of work, i'm into photography, film & enjoy the occasional round of tennis.
          </p>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {selectedPhotoIndex !== null && (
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
              onClick={() => setSelectedPhotoIndex(null)}
            />

            {/* Static Top-Right Close Icon */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                setSelectedPhotoIndex(null);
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
              <div className="relative flex items-center justify-center max-w-full max-h-[85vh]">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={selectedPhotoIndex}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="bg-white p-2 md:p-3 rounded-[12px] shadow-2xl"
                  >
                    <img
                    src={photos[selectedPhotoIndex]?.src}
                    alt={photos[selectedPhotoIndex]?.alt || "History photo"}
                    className="max-w-full max-h-[80vh] w-auto h-auto object-contain block mx-auto rounded-[6px]"
                  />
                </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
