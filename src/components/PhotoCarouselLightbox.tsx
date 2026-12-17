"use client";

import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { HistoryPhotoItem } from "@/lib/cms";

interface PhotoCarouselLightboxProps {
  photos: HistoryPhotoItem[];
  selectedIndex: number | null;
  onClose: () => void;
}

interface TiltFloatingCardProps {
  photo: HistoryPhotoItem;
  index: number;
  total: number;
  isTrackDragging: boolean;
  scaleRef: (el: HTMLDivElement | null) => void;
  onCardTap: () => void;
}

function TiltFloatingCard({
  photo,
  index,
  total,
  isTrackDragging,
  scaleRef,
  onCardTap,
}: TiltFloatingCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const [tilt, setTilt] = useState({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 50,
    sx: 0,
    sy: 28,
    hovered: false,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || isTrackDragging || e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const nx = Math.max(-0.5, Math.min(0.5, px - 0.5));
    const ny = Math.max(-0.5, Math.min(0.5, py - 0.5));

    setTilt({
      rx: -ny * 12,
      ry: nx * 14,
      gx: px * 100,
      gy: py * 100,
      sx: -nx * 24,
      sy: 26 - ny * 18,
      hovered: true,
    });
  };

  const handlePointerLeave = () => {
    setTilt({
      rx: 0,
      ry: 0,
      gx: 50,
      gy: 50,
      sx: 0,
      sy: 28,
      hovered: false,
    });
  };

  const floatClass = `animate-lightbox-float-${index % 4}`;

  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={`${index + 1} of ${total}`}
      className="snap-center shrink-0 flex items-center justify-center py-12 sm:py-16"
      style={{ width: "var(--card-w)" }}
    >
      <div
        ref={scaleRef}
        className="w-full will-change-transform"
        style={{ transform: "scale(0.8)", opacity: 0.48 }}
      >
        <div className={floatClass}>
          <div
            data-lightbox-card="true"
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onClick={(e) => {
              e.stopPropagation();
              onCardTap();
            }}
            style={{
              transform: prefersReducedMotion
                ? undefined
                : `perspective(1100px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) scale3d(${
                    tilt.hovered ? "1.018, 1.018, 1.018" : "1, 1, 1"
                  })`,
              transition: tilt.hovered
                ? "transform 120ms ease-out, box-shadow 180ms ease-out"
                : "transform 480ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 480ms cubic-bezier(0.16, 1, 0.3, 1)",
              boxShadow: `${tilt.sx.toFixed(0)}px ${tilt.sy.toFixed(0)}px 70px rgba(0, 0, 0, 0.82)`,
              transformStyle: "preserve-3d",
            }}
            className="relative w-full aspect-[4/3] rounded-[16px] bg-white p-[4px] select-none cursor-grab active:cursor-grabbing will-change-transform"
          >
            <div className="relative w-full h-full rounded-[12px] overflow-hidden bg-black">
              <img
                src={photo.src}
                alt={photo.alt || `Photo ${index + 1}`}
                draggable={false}
                className="w-full h-full object-cover block pointer-events-none select-none"
              />

              {/* Subtle dynamic specular lighting overlay on hover */}
              {!prefersReducedMotion && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                  style={{
                    opacity: tilt.hovered ? 1 : 0,
                    background: `radial-gradient(circle at ${tilt.gx.toFixed(1)}% ${tilt.gy.toFixed(
                      1
                    )}%, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.1) 32%, transparent 68%)`,
                    mixBlendMode: "soft-light",
                  }}
                />
              )}

              {/* Subtle rim sheen on hover */}
              {!prefersReducedMotion && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[12px] transition-opacity duration-300"
                  style={{
                    opacity: tilt.hovered ? 0.65 : 0,
                    background: `radial-gradient(circle at ${tilt.gx.toFixed(1)}% ${tilt.gy.toFixed(
                      1
                    )}%, rgba(255, 255, 255, 0.22) 0%, transparent 55%)`,
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PhotoCarouselLightbox({
  photos,
  selectedIndex,
  onClose,
}: PhotoCarouselLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const scaleRefs = useRef<(HTMLDivElement | null)[]>([]);
  const prefersReducedMotion = useReducedMotion();

  const isOpen = selectedIndex !== null && photos.length > 0;
  const [activeIndex, setActiveIndex] = useState<number>(selectedIndex ?? 0);
  const [statusMessage, setStatusMessage] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef({
    pointerDown: false,
    isMouseDrag: false,
    startX: 0,
    startY: 0,
    startScrollLeft: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    moved: false,
    startedOnCard: false,
  });
  const rafScrollRef = useRef<number | null>(null);
  const wheelSnapTimerRef = useRef<number | null>(null);

  // Continuous scale & opacity driven directly by each slide's distance from the center
  const updateSlideScales = useCallback(() => {
    const track = trackRef.current;
    if (!track || track.children.length === 0) return;

    const viewportCenter = track.scrollLeft + track.clientWidth / 2;
    const firstSlide = track.children[0] as HTMLElement | undefined;
    const secondSlide = track.children[1] as HTMLElement | undefined;
    const slideStep =
      firstSlide && secondSlide
        ? Math.max(1, secondSlide.offsetLeft - firstSlide.offsetLeft)
        : Math.max(1, (firstSlide?.offsetWidth ?? track.clientWidth) * 0.9);

    let nearestIdx = 0;
    let nearestDist = Infinity;

    for (let i = 0; i < track.children.length; i++) {
      const slideEl = track.children[i] as HTMLElement;
      const slideCenter = slideEl.offsetLeft + slideEl.offsetWidth / 2;
      const dist = Math.abs(slideCenter - viewportCenter);

      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIdx = i;
      }

      // Smooth cosine easing from 1 (focused in middle) to 0 (adjacent peeking cards)
      const normalized = Math.min(1, dist / slideStep);
      const focus = 0.5 * (1 + Math.cos(Math.PI * normalized));

      const scaleEl = scaleRefs.current[i];
      if (scaleEl) {
        const scale = 0.76 + 0.34 * focus; // 0.76 on sides -> 1.10 when centered
        const opacity = 0.42 + 0.58 * focus; // 0.42 on sides -> 1.0 when centered
        scaleEl.style.transform = `scale(${scale.toFixed(4)})`;
        scaleEl.style.opacity = opacity.toFixed(3);
      }
    }

    setActiveIndex((prev) => {
      if (prev !== nearestIdx) {
        setStatusMessage(`Photo ${nearestIdx + 1} of ${photos.length}`);
      }
      return nearestIdx;
    });
  }, [photos.length]);

  const getSlideScrollLeft = useCallback((idx: number) => {
    const track = trackRef.current;
    if (!track) return 0;
    const target = track.children[idx] as HTMLElement | undefined;
    if (!target) return 0;
    return target.offsetLeft + target.offsetWidth / 2 - track.clientWidth / 2;
  }, []);

  const scrollToSlide = useCallback(
    (idx: number, instant = false) => {
      const track = trackRef.current;
      if (!track || photos.length === 0) return;
      const clamped = Math.max(0, Math.min(photos.length - 1, idx));
      const left = getSlideScrollLeft(clamped);
      track.scrollTo({
        left,
        behavior: instant || prefersReducedMotion ? "instant" : "smooth",
      });
      setActiveIndex(clamped);
      if (instant) {
        requestAnimationFrame(updateSlideScales);
      }
    },
    [getSlideScrollLeft, photos.length, prefersReducedMotion, updateSlideScales]
  );

  // Sync native <dialog> modal open/close state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Listen for native close event (Esc, back gesture, closedby="any", close button)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      setStatusMessage("");
      onClose();
    };
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  // Center the tapped card and compute initial continuous scale immediately on open
  useLayoutEffect(() => {
    if (!isOpen || selectedIndex === null) return;
    const clamped = Math.max(0, Math.min(photos.length - 1, selectedIndex));
    setActiveIndex(clamped);

    const frameId = requestAnimationFrame(() => {
      scrollToSlide(clamped, true);
      updateSlideScales();
    });
    return () => cancelAnimationFrame(frameId);
  }, [isOpen, selectedIndex, photos.length, scrollToSlide, updateSlideScales]);

  // Recompute scales on window resize while open
  useEffect(() => {
    if (!isOpen) return;
    const handleResize = () => updateSlideScales();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isOpen, updateSlideScales]);

  // Keyboard arrow navigation while open
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = Math.min(photos.length - 1, activeIndex + 1);
        scrollToSlide(next);
        setStatusMessage(`Photo ${next + 1} of ${photos.length}`);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = Math.max(0, activeIndex - 1);
        scrollToSlide(prev);
        setStatusMessage(`Photo ${prev + 1} of ${photos.length}`);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, activeIndex, photos.length, scrollToSlide]);

  // Cleanup timers/rAF on unmount
  useEffect(() => {
    return () => {
      if (rafScrollRef.current) cancelAnimationFrame(rafScrollRef.current);
      if (wheelSnapTimerRef.current) window.clearTimeout(wheelSnapTimerRef.current);
    };
  }, []);

  const handleTrackScroll = () => {
    if (rafScrollRef.current) return;
    rafScrollRef.current = requestAnimationFrame(() => {
      rafScrollRef.current = null;
      updateSlideScales();
    });
  };

  // Allow vertical mouse wheel to horizontally scroll the carousel smoothly (non-passive listener)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !isOpen) return;

    const onWheel = (e: WheelEvent) => {
      const track = trackRef.current;
      if (!track) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && Math.abs(e.deltaY) >= 1) {
        e.preventDefault();
        track.style.scrollSnapType = "none";
        track.scrollLeft += e.deltaY * 1.15;
        updateSlideScales();

        if (wheelSnapTimerRef.current) {
          window.clearTimeout(wheelSnapTimerRef.current);
        }
        wheelSnapTimerRef.current = window.setTimeout(() => {
          if (trackRef.current) {
            trackRef.current.style.scrollSnapType = "x mandatory";
          }
        }, 140);
      }
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [isOpen, updateSlideScales]);

  // Pointer down on the carousel stage (supports mouse drag-to-scroll & outside tap to close)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const target = e.target as HTMLElement;
    const startedOnClose = !!target.closest("[data-lightbox-close='true']");
    if (startedOnClose) return;

    const startedOnCard = !!target.closest("[data-lightbox-card='true']");
    const track = trackRef.current;

    dragStateRef.current = {
      pointerDown: true,
      isMouseDrag: e.pointerType === "mouse",
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: track ? track.scrollLeft : 0,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      moved: false,
      startedOnCard,
    };

    if (e.pointerType === "mouse" && track) {
      track.style.scrollSnapType = "none";
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStateRef.current;
    if (!ds.pointerDown) return;

    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    if (!ds.moved && Math.hypot(dx, dy) > 8) {
      ds.moved = true;
      if (ds.isMouseDrag) {
        setIsDragging(true);
      }
    }

    if (ds.isMouseDrag && ds.moved && trackRef.current) {
      const now = performance.now();
      const dt = Math.max(1, now - ds.lastTime);
      ds.velocityX = (e.clientX - ds.lastX) / dt;
      ds.lastX = e.clientX;
      ds.lastTime = now;
      trackRef.current.scrollLeft = ds.startScrollLeft - dx;
      updateSlideScales();
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStateRef.current;
    if (!ds.pointerDown) return;
    ds.pointerDown = false;

    const track = trackRef.current;

    if (ds.isMouseDrag && track) {
      setIsDragging(false);

      if (ds.moved) {
        const center = track.scrollLeft + track.clientWidth / 2;
        let nearestIdx = activeIndex;
        let nearestDist = Infinity;
        for (let i = 0; i < track.children.length; i++) {
          const el = track.children[i] as HTMLElement;
          const elCenter = el.offsetLeft + el.offsetWidth / 2;
          const dist = Math.abs(elCenter - center);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearestIdx = i;
          }
        }
        let targetIdx = nearestIdx;
        if (ds.velocityX < -0.35 && targetIdx < photos.length - 1) {
          targetIdx += 1;
        } else if (ds.velocityX > 0.35 && targetIdx > 0) {
          targetIdx -= 1;
        }

        track.style.scrollSnapType = "x mandatory";
        scrollToSlide(targetIdx);
        return;
      }

      track.style.scrollSnapType = "x mandatory";
    }

    const target = e.target as HTMLElement;
    const endedOnCard = !!target.closest("[data-lightbox-card='true']");
    const endedOnClose = !!target.closest("[data-lightbox-close='true']");

    if (!ds.moved && !ds.startedOnCard && !endedOnCard && !endedOnClose) {
      dialogRef.current?.close();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-label="Photo gallery lightbox"
      className="portfolio-modal-dialog fixed inset-0 w-screen h-screen max-w-none max-h-none m-0 p-0 bg-transparent border-0 overflow-hidden"
    >
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={stageRef}
            key="photo-lightbox-stage"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.25, ease: "easeOut" }}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={() => {
              dragStateRef.current.pointerDown = false;
              setIsDragging(false);
              if (trackRef.current) {
                trackRef.current.style.scrollSnapType = "x mandatory";
              }
            }}
            className="w-full h-full flex flex-col items-center justify-center relative select-none"
            style={{ touchAction: "pan-x" }}
          >
            {/* Visually hidden polite status announcement for screen readers */}
            <p className="sr-only" role="status" aria-live="polite">
              {statusMessage}
            </p>

            {/* Horizontal Peek Carousel Track */}
            <section
              aria-roledescription="carousel"
              aria-label="Photos"
              className="w-full flex items-center justify-center"
            >
              <div
                ref={trackRef}
                onScroll={handleTrackScroll}
                tabIndex={0}
                role="group"
                aria-label="Photo slides"
                className="no-scrollbar flex items-center gap-6 sm:gap-10 md:gap-14 overflow-x-auto snap-x snap-mandatory w-full focus:outline-none [--card-w:min(540px,72vw)] sm:[--card-w:min(580px,60vw)] lg:[--card-w:min(640px,46vw)]"
                style={{
                  overscrollBehaviorX: "contain",
                  paddingInline: "calc(50% - var(--card-w) / 2)",
                  WebkitOverflowScrolling: "touch",
                }}
              >
                {photos.map((photo, idx) => (
                  <TiltFloatingCard
                    key={photo.id || idx}
                    photo={photo}
                    index={idx}
                    total={photos.length}
                    isTrackDragging={isDragging}
                    scaleRef={(el) => {
                      scaleRefs.current[idx] = el;
                    }}
                    onCardTap={() => {
                      if (dragStateRef.current.moved) return;
                      if (idx !== activeIndex) {
                        scrollToSlide(idx);
                      }
                    }}
                  />
                ))}
              </div>
            </section>

            {/* Borderless Close Icon Button Below the Cards */}
            <motion.button
              type="button"
              data-lightbox-close="true"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.92 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.92 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => {
                e.stopPropagation();
                dialogRef.current?.close();
              }}
              aria-label="Close lightbox"
              className="mt-2 sm:mt-4 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 border-0 text-white backdrop-blur-md flex items-center justify-center transition-all hover:scale-105 active:scale-95 shadow-[0_12px_32px_rgba(0,0,0,0.55)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5FE8D]"
            >
              <X size={20} strokeWidth={2} />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </dialog>
  );
}
