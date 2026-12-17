"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence, useMotionValue, useReducedMotion } from "framer-motion";
import { Check, Copy, X } from "lucide-react";
import PaperAirplaneScene from "@/components/PaperAirplaneScene";
import VintageScoreboard from "@/components/VintageScoreboard";

// Flip to true to re-enable grabbing the airplane & launching the 3D basketball mini-game
const ENABLE_BASKETBALL_GAME = false;

interface EmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  email?: string;
}

export default function EmailModal({
  isOpen,
  onClose,
  email = "danrobertwood@gmail.com",
}: EmailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const copyResetTimerRef = useRef<number | null>(null);
  const touchToastTimerRef = useRef<number | null>(null);
  const isClosingRef = useRef(false);
  const planeInteractionRef = useRef(false);

  const [showContent, setShowContent] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [isGameMode, setIsGameMode] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [touchCopiedVisible, setTouchCopiedVisible] = useState(false);
  const [isHoveringEmail, setIsHoveringEmail] = useState(false);
  const [planeHoverState, setPlaneHoverState] = useState<"idle" | "hover" | "grabbed">("idle");

  // Local session-only score & high score (not persisted across visits)
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [scoreFlashKey, setScoreFlashKey] = useState(0);

  const prefersReducedMotion = useReducedMotion();
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const copyEmail = useCallback(
    async (fromTouch = false) => {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(email);
        } else {
          const textarea = document.createElement("textarea");
          textarea.value = email;
          textarea.style.position = "fixed";
          textarea.style.opacity = "0";
          document.body.appendChild(textarea);
          textarea.select();
          document.execCommand("copy");
          document.body.removeChild(textarea);
        }
      } catch {
        // Clipboard may be restricted in some contexts; still show feedback
      }

      setIsCopied(true);
      if (copyResetTimerRef.current) {
        window.clearTimeout(copyResetTimerRef.current);
      }
      copyResetTimerRef.current = window.setTimeout(() => {
        setIsCopied(false);
      }, 2000);

      // Only show screen toast on touch devices where there is no hover cursor pill
      if (fromTouch || !isHoveringEmail) {
        setTouchCopiedVisible(true);
        if (touchToastTimerRef.current) {
          window.clearTimeout(touchToastTimerRef.current);
        }
        touchToastTimerRef.current = window.setTimeout(() => {
          setTouchCopiedVisible(false);
        }, 2000);
      }
    },
    [email, isHoveringEmail]
  );

  const requestClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsExiting(true);
    setIsHoveringEmail(false);
    setPlaneHoverState("idle");
    setIsCopied(false);
    setTouchCopiedVisible(false);
    if (copyResetTimerRef.current) window.clearTimeout(copyResetTimerRef.current);
    if (touchToastTimerRef.current) window.clearTimeout(touchToastTimerRef.current);
    setShowContent(false);
  }, []);

  const finalizeClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog && dialog.open) {
      dialog.close();
    }
    isClosingRef.current = false;
    setIsExiting(false);
    setIsGameMode(false);
    setShowScoreboard(false);
    setScore(0);
    onClose();
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      isClosingRef.current = false;
      setIsExiting(false);
      setIsGameMode(false);
      setShowScoreboard(false);
      setScore(0);
      setIsCopied(false);
      setTouchCopiedVisible(false);
      if (!dialog.open) {
        dialog.showModal();
      }
      setShowContent(true);
    } else if (dialog.open) {
      requestClose();
    }
  }, [isOpen, requestClose]);

  // Intercept native Esc / cancel so exit animation plays before dialog closes
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      requestClose();
    };

    const handleClose = () => {
      if (!isClosingRef.current) {
        setShowContent(false);
        setIsExiting(false);
        setIsGameMode(false);
        setShowScoreboard(false);
        setScore(0);
        setIsHoveringEmail(false);
        setPlaneHoverState("idle");
        setIsCopied(false);
        setTouchCopiedVisible(false);
        onClose();
      }
    };

    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("close", handleClose);
    };
  }, [onClose, requestClose]);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current) window.clearTimeout(copyResetTimerRef.current);
      if (touchToastTimerRef.current) window.clearTimeout(touchToastTimerRef.current);
    };
  }, []);

  const handleEnterGameMode = useCallback(() => {
    setIsGameMode(true);
    setIsHoveringEmail(false);
  }, []);

  const handleShowScoreboard = useCallback(() => {
    setShowScoreboard(true);
  }, []);

  const handleExitGame = useCallback(() => {
    setIsGameMode(false);
    setShowScoreboard(false);
    setScore(0);
  }, []);

  const handleBasketScored = useCallback(() => {
    setScore((prev) => {
      const next = prev + 3;
      setHighScore((h) => Math.max(h, next));
      return next;
    });
    setScoreFlashKey((k) => k + 1);
  }, []);

  const handleBasketMissed = useCallback(() => {
    setScore(0);
  }, []);

  const characters = email.split("");

  const stageCursorClass =
    planeHoverState === "grabbed"
      ? "cursor-grabbing"
      : planeHoverState === "hover"
        ? "cursor-grab"
        : "";

  return (
    <dialog
      ref={dialogRef}
      aria-label="Contact email address"
      className="email-modal-dialog fixed inset-0 w-screen h-screen max-w-none max-h-none m-0 p-0 bg-transparent border-0 overflow-hidden"
    >
      <AnimatePresence
        onExitComplete={() => {
          if (isClosingRef.current) {
            finalizeClose();
          }
        }}
      >
        {showContent && (
          <motion.div
            ref={stageRef}
            key="email-overlay"
            initial={{ opacity: 0 }}
            animate={{
              opacity: 1,
              transition: { duration: prefersReducedMotion ? 0.1 : 0.28, ease: "easeOut" },
            }}
            exit={{
              opacity: 0,
              transition: {
                duration: prefersReducedMotion ? 0.1 : 0.28,
                delay: prefersReducedMotion ? 0 : 0.12,
                ease: [0.4, 0, 1, 1],
              },
            }}
            onPointerMove={(e) => {
              mouseX.set(e.clientX);
              mouseY.set(e.clientY);
            }}
            className={`w-full h-full flex items-center justify-center px-6 relative select-none transition-colors duration-500 ${
              isGameMode ? "bg-black" : "bg-black/90 backdrop-blur-2xl"
            } ${stageCursorClass}`}
          >
            {/* Three.js 3D Paper Airplane (basketball mini-game gated by ENABLE_BASKETBALL_GAME) */}
            <PaperAirplaneScene
              stageRef={stageRef}
              isActive={showContent}
              isExiting={isExiting}
              isGameMode={isGameMode}
              interactive={ENABLE_BASKETBALL_GAME}
              planeInteractionRef={planeInteractionRef}
              onHoverChange={setPlaneHoverState}
              onEnterGameMode={handleEnterGameMode}
              onShowScoreboard={handleShowScoreboard}
              onBasketScored={handleBasketScored}
              onBasketMissed={handleBasketMissed}
            />

            {/* Vintage Industrial Scoreboard slides in from the left as the hoop appears */}
            <div className="fixed top-4 left-4 md:left-6 z-40">
              <AnimatePresence>
                {isGameMode && showScoreboard && (
                  <VintageScoreboard
                    score={score}
                    high={highScore}
                    flashKey={scoreFlashKey}
                  />
                )}
              </AnimatePresence>
            </div>

            {/* Floating Copy / Copied Pill Cursor when hovering the email */}
            <AnimatePresence>
              {isHoveringEmail && planeHoverState !== "grabbed" && (
                <motion.div
                  key="copy-cursor-pill"
                  style={{
                    position: "fixed",
                    top: 0,
                    left: 0,
                    x: mouseX,
                    y: mouseY,
                    pointerEvents: "none",
                    zIndex: 60,
                  }}
                >
                  <motion.div
                    style={{ x: 16, y: 16 }}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
                    animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                    className="px-3.5 py-1.5 rounded-full bg-black/90 border border-white/20 text-white font-mono text-[11px] font-medium tracking-widest uppercase shadow-[0_10px_30px_rgba(0,0,0,0.8)] backdrop-blur-md whitespace-nowrap flex items-center gap-1.5"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      {isCopied ? (
                        <motion.span
                          key="copied-label"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.14 }}
                          className="inline-flex items-center gap-1.5 text-[#E5FE8D]"
                        >
                          <Check size={12} strokeWidth={2.5} className="shrink-0" />
                          <span>Copied</span>
                        </motion.span>
                      ) : (
                        <motion.span
                          key="copy-label"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.14 }}
                          className="inline-flex items-center gap-1.5"
                        >
                          <Copy size={12} strokeWidth={2} className="text-[#E5FE8D] shrink-0" />
                          <span>Copy</span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Top-Right Controls: Exit Game pill (when in game) + Circular Close X icon */}
            <div className="fixed top-4 right-4 md:right-6 z-50 flex items-center gap-2">
              <AnimatePresence>
                {isGameMode && (
                  <motion.button
                    key="exit-game-btn"
                    type="button"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 10, scale: 0.9 }}
                    animate={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : {
                            opacity: 1,
                            x: 0,
                            scale: 1,
                            transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] },
                          }
                    }
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            x: 8,
                            scale: 0.9,
                            transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
                          }
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      handleExitGame();
                    }}
                    className="h-9 sm:h-10 px-4 rounded-full bg-white/10 hover:bg-white/20 border-0 text-white font-mono text-[11px] tracking-[0.08em] uppercase backdrop-blur-md flex items-center justify-center transition-colors hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5FE8D]"
                  >
                    Exit game
                  </motion.button>
                )}
              </AnimatePresence>

              <motion.button
                type="button"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85, rotate: -45 }}
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : {
                        opacity: 1,
                        scale: 1,
                        rotate: 0,
                        transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] },
                      }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        scale: 0.85,
                        rotate: 45,
                        transition: { duration: 0.22, ease: [0.4, 0, 1, 1] },
                      }
                }
                onClick={(e) => {
                  e.stopPropagation();
                  requestClose();
                }}
                aria-label="Close email overlay"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/10 hover:bg-white/20 border-0 text-white backdrop-blur-md flex items-center justify-center transition-colors hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5FE8D]"
              >
                <X size={16} strokeWidth={2} />
              </motion.button>
            </div>

            {/* Centered email shrinks and fades out as the plane crumples into the ball */}
            <motion.div
              animate={
                isGameMode
                  ? { opacity: 0, scale: 0.72, filter: "blur(8px)" }
                  : { opacity: 1, scale: 1, filter: "blur(0px)" }
              }
              transition={{
                duration: prefersReducedMotion ? 0.15 : 0.55,
                ease: [0.16, 1, 0.3, 1],
              }}
              className={`relative flex items-center justify-center z-20 ${
                isGameMode ? "pointer-events-none" : ""
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  const isTouch = !isHoveringEmail;
                  copyEmail(isTouch);
                  e.stopPropagation();
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType !== "touch") {
                    mouseX.set(e.clientX);
                    mouseY.set(e.clientY);
                    setIsHoveringEmail(true);
                  }
                }}
                onPointerLeave={() => setIsHoveringEmail(false)}
                aria-label={`Copy email address ${email}`}
                className="group relative cursor-pointer bg-transparent border-0 p-2 focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-[#E5FE8D] rounded-xl active:scale-[0.985] transition-transform"
              >
                <span className="inline-flex flex-wrap justify-center font-sans font-bold tracking-[-0.035em] text-white group-hover:text-[#E5FE8D] transition-colors duration-200 text-[clamp(1.35rem,4.6vw,4.25rem)] leading-[1.1] drop-shadow-[0_12px_40px_rgba(0,0,0,0.65)]">
                  {prefersReducedMotion ? (
                    email
                  ) : (
                    characters.map((char, idx) => (
                      <motion.span
                        key={`${char}-${idx}`}
                        initial={{ opacity: 0, y: 24, filter: "blur(10px)" }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          filter: "blur(0px)",
                          transition: {
                            duration: 0.48,
                            delay: 0.04 + idx * 0.015,
                            ease: [0.16, 1, 0.3, 1],
                          },
                        }}
                        exit={{
                          opacity: 0,
                          y: 24,
                          filter: "blur(10px)",
                          transition: {
                            duration: 0.24,
                            delay: (characters.length - 1 - idx) * 0.007,
                            ease: [0.4, 0, 1, 1],
                          },
                        }}
                        className="inline-block"
                      >
                        {char}
                      </motion.span>
                    ))
                  )}
                </span>
              </button>

              {/* Accessible screen-reader status + touch-only copied pill */}
              <div
                className="absolute top-full left-1/2 -translate-x-1/2 mt-5 h-10 flex items-center justify-center pointer-events-none"
                role="status"
                aria-live="polite"
              >
                <span className="sr-only">{isCopied ? "Email address copied to clipboard" : ""}</span>
                <AnimatePresence mode="wait">
                  {touchCopiedVisible && !isHoveringEmail && (
                    <motion.div
                      key="touch-copied-pill"
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 8, scale: 0.92, filter: "blur(6px)" }
                      }
                      animate={
                        prefersReducedMotion
                          ? { opacity: 1 }
                          : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }
                      }
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 6, scale: 0.92, filter: "blur(6px)" }
                      }
                      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-md text-white font-mono text-[12px] tracking-[0.08em] uppercase shadow-[0_10px_30px_rgba(0,0,0,0.45)] whitespace-nowrap"
                    >
                      <Check size={14} strokeWidth={2.5} className="text-[#E5FE8D]" />
                      <span>Copied</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </dialog>
  );
}
