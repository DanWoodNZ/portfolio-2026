"use client";

import React, { useRef, useEffect } from "react";

interface SafariVideoProps extends React.VideoHTMLAttributes<HTMLVideoElement> {
  src?: string;
  className?: string;
  rootMargin?: string;
}

export default function SafariVideo({
  src,
  className,
  autoPlay = true,
  loop = true,
  muted = true,
  playsInline = true,
  preload = "auto",
  rootMargin = "0px",
  ...props
}: SafariVideoProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    el.defaultMuted = true;
    el.muted = true;
    el.setAttribute("playsinline", "true");
    el.setAttribute("webkit-playsinline", "true");

    // Eagerly prime buffering in the background when preload="auto"
    if (preload === "auto" && el.readyState === 0 && src) {
      el.load();
    }

    let observer: IntersectionObserver | undefined;

    if (autoPlay) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const playPromise = el.play();
              if (playPromise !== undefined) {
                playPromise.catch(() => {
                  // Autoplay blocked by Low Power Mode or iOS interaction policy
                });
              }
            } else {
              el.pause();
            }
          });
        },
        { threshold: 0.01, rootMargin }
      );

      observer.observe(el);
    }

    return () => {
      if (observer) {
        observer.disconnect();
      }
    };
  }, [src, autoPlay, preload, rootMargin]);

  return (
    <video
      ref={videoRef}
      src={src}
      loop={loop}
      muted={muted}
      playsInline={playsInline}
      preload={preload}
      className={className}
      style={{ willChange: "transform", transform: "translateZ(0)", WebkitTransform: "translateZ(0)" }}
      {...props}
    />
  );
}
