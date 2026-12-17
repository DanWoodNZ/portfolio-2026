"use client";

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { getHistoryPhotos, HistoryPhotoItem } from "@/lib/cms";
import { INITIAL_HISTORY_PHOTOS } from "@/data/projects";
import PhotoCarouselLightbox from "@/components/PhotoCarouselLightbox";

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
    } catch {}
    return () => {
      window.removeEventListener("history-updated", fetchPhotos);
      window.removeEventListener("storage-update", fetchPhotos);
      window.removeEventListener("storage", fetchPhotos);
      if (bc) bc.close();
    };
  }, []);

  const STACK_STYLES = [
    { outer: "top-0 left-0 animate-float-1 z-10", inner: "group-hover/stack:-translate-x-1 group-hover/stack:-translate-y-1 group-hover/stack:-rotate-8" },
    { outer: "top-1 left-14 animate-float-2 z-20", inner: "group-hover/stack:translate-x-1.5 group-hover/stack:-translate-y-0.5 group-hover/stack:rotate-8" },
    { outer: "top-10 left-3 animate-float-3 z-30", inner: "group-hover/stack:-translate-x-0.5 group-hover/stack:translate-y-1.5 group-hover/stack:-rotate-4" },
    { outer: "top-12 left-16 animate-float-4 z-40", inner: "group-hover/stack:translate-x-2 group-hover/stack:translate-y-1 group-hover/stack:rotate-4" },
  ];

  const visiblePhotos = photos.slice(0, 4);

  return (
    <>
      <div className="col-span-full lg:col-span-1 bg-black border border-white/12 rounded-[12px] p-6 flex flex-col justify-between h-auto lg:h-[calc((100svh-88px)/2)] lg:min-h-[360px] overflow-hidden group/card">
        {/* Top-Left Polaroid Stack Area */}
        <div
          className="relative w-full h-[128px] xl:h-[144px] flex items-start justify-start cursor-pointer group/stack pt-1 pl-1"
          onClick={() => setSelectedPhotoIndex(0)}
        >
          {visiblePhotos.map((photo, idx) => {
            const style = STACK_STYLES[idx % STACK_STYLES.length];
            return (
              <button
                key={photo.id || idx}
                type="button"
                aria-label={`Open photo ${idx + 1}: ${photo.alt || "History photo"}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedPhotoIndex(idx);
                }}
                className={`absolute bg-transparent border-0 p-0 cursor-pointer ${style.outer}`}
              >
                <motion.div
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className={`w-[76px] h-[76px] xl:w-[80px] xl:h-[80px] rounded-[8px] bg-white p-1 shadow-xl overflow-hidden transition-all duration-300 ease-out group-hover/stack:scale-105 group-hover/stack:z-50 ${style.inner}`}
                >
                  <img
                    src={photo.src}
                    alt={photo.alt || "History photo"}
                    className="w-full h-full object-cover rounded-[4px]"
                  />
                </motion.div>
              </button>
            );
          })}
        </div>

        {/* Bottom Text Area */}
        <div className="mt-auto pt-3">
          <p className="text-[13px] xl:text-[14px] text-white/50 leading-[20px] xl:leading-[22px]">
            My path to design was a little unconventional. I have degrees in film and software engineering, and spent time making movies and running a creative agency before pivoting into product design. I&apos;m a dual citizen of 🇳🇿 New Zealand and the 🇺🇸 US and have spent most of my life between both. Today, I live in Hoboken with my wife Paige, our daughter Elva, and our dog Archie. Outside of work, i&apos;m into photography, film &amp; enjoy the occasional round of tennis.
          </p>
        </div>
      </div>

      <PhotoCarouselLightbox
        photos={visiblePhotos}
        selectedIndex={selectedPhotoIndex}
        onClose={() => setSelectedPhotoIndex(null)}
      />
    </>
  );
}
