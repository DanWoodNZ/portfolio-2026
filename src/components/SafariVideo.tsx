"use client";

import React, { useRef, useEffect, useCallback } from "react";

interface SafariVideoProps extends React.VideoHTMLAttributes<HTMLVideoElement> {
  src?: string;
  className?: string;
}

export default function SafariVideo({
  src,
  className,
  autoPlay = true,
  loop = true,
  muted = true,
  playsInline = true,
  preload = "auto",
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

    let observer: IntersectionObserver;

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
        { threshold: 0.1 }
      );
      
      observer.observe(el);
    }

    return () => {
      if (observer) {
        observer.disconnect();
      }
    };
  }, [src, autoPlay]);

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
