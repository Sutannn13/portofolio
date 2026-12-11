'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface HoldChargeButtonProps {
  label: string;
  onComplete: () => void;
  holdMs?: number;
  /** Idle hint paragraph (hero size only). */
  hintIdle?: string;
  /** Hint paragraph while the user is holding. */
  hintActive?: string;
  /** Hint paragraph after an early release. */
  hintReleased?: string;
  /** Hint paragraph once the charge completes. */
  hintDone?: string;
  size?: 'hero' | 'compact';
  variant?: 'pill' | 'deck';
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  /** Optional observer for charge progress (drives host-side visuals). */
  onProgress?: (progress: number) => void;
  /** Allow a quick tap/click (<350ms) to trigger completion (enabled by default for compact back buttons). */
  allowQuickClick?: boolean;
}

export default function HoldChargeButton({
  label,
  onComplete,
  holdMs = 2000,
  hintIdle,
  hintActive,
  hintReleased,
  hintDone,
  size = 'hero',
  variant = 'pill',
  disabled = false,
  className = '',
  ariaLabel,
  onProgress,
  allowQuickClick,
}: HoldChargeButtonProps) {
  const [progress, setProgress] = useState(0); // 0 to 1
  const [isHolding, setIsHolding] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [hintMessage, setHintMessage] = useState<string>(hintIdle ?? '');

  const rafRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const pointerDownAtRef = useRef<number>(0);
  const startProgressRef = useRef<number>(0);
  const completedRef = useRef<boolean>(false);
  const progressRef = useRef<number>(0);
  const onProgressRef = useRef(onProgress);

  const quickClickEnabled = allowQuickClick ?? size === 'compact';

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  // Notify observers imperatively at the source (no state->effect->setState loop).
  const emitProgress = useCallback((value: number) => {
    progressRef.current = value;
    setProgress(value);
    onProgressRef.current?.(value);
  }, []);

  const cancelRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const clearResetTimer = useCallback(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  const resetButtonState = useCallback(() => {
    cancelRaf();
    clearResetTimer();
    holdStartRef.current = null;
    startProgressRef.current = 0;
    completedRef.current = false;
    emitProgress(0);
    setIsHolding(false);
    setIsCompleted(false);
    setHintMessage(hintIdle ?? '');
  }, [cancelRaf, clearResetTimer, emitProgress, hintIdle]);

  useEffect(() => {
    return () => {
      cancelRaf();
      clearResetTimer();
    };
  }, [cancelRaf, clearResetTimer]);

  // Reset state whenever transition finishes or when disabled toggles back to false.
  useEffect(() => {
    if (disabled) {
      cancelRaf();
      holdStartRef.current = null;
      return;
    }
    if (completedRef.current || progressRef.current >= 1) {
      resetButtonState();
    }
  }, [disabled, cancelRaf, resetButtonState]);

  useEffect(() => {
    const onArrive = () => resetButtonState();
    window.addEventListener('ppt:arrive', onArrive);
    return () => window.removeEventListener('ppt:arrive', onArrive);
  }, [resetButtonState]);

  const activelyHolding = isHolding && !disabled;

  const startDrain = useCallback(() => {
    cancelRaf();
    const drainFrom = progressRef.current;
    if (drainFrom <= 0.005) {
      emitProgress(0);
      return;
    }
    const drainDuration = Math.max(180, drainFrom * 520);
    const drainStart = performance.now();

    const stepDrain = (now: number) => {
      const elapsed = now - drainStart;
      const t = Math.min(1, elapsed / drainDuration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.max(0, drainFrom * (1 - eased));
      emitProgress(next);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(stepDrain);
      } else {
        emitProgress(0);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(stepDrain);
  }, [cancelRaf, emitProgress]);

  const handleChargeComplete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    cancelRaf();
    clearResetTimer();
    emitProgress(1);
    setIsHolding(false);
    setIsCompleted(true);
    setHintMessage(hintDone ?? hintIdle ?? '');
    onComplete();

    // Auto-reset behind the page transition curtain so returning to this page never leaves it locked.
    resetTimerRef.current = window.setTimeout(() => {
      resetButtonState();
    }, 650);
  }, [cancelRaf, clearResetTimer, emitProgress, onComplete, hintDone, hintIdle, resetButtonState]);

  const startHold = useCallback(() => {
    if (disabled) return;
    if (completedRef.current) {
      completedRef.current = false;
      progressRef.current = 0;
      setIsCompleted(false);
    }
    cancelRaf();
    clearResetTimer();
    pointerDownAtRef.current = performance.now();
    setIsHolding(true);
    setHintMessage(hintActive ?? hintIdle ?? '');
    const durationMs = Math.max(1, holdMs);

    const initialProg = progressRef.current >= 0.99 ? 0 : progressRef.current;
    startProgressRef.current = initialProg;
    const remainingRatio = Math.max(0.05, 1 - initialProg);
    const targetDuration = durationMs * remainingRatio;
    holdStartRef.current = performance.now();

    const stepHold = (now: number) => {
      if (holdStartRef.current === null) return;
      const elapsed = now - holdStartRef.current;
      const ratio = Math.min(1, elapsed / targetDuration);
      const next = Math.min(1, startProgressRef.current + ratio * (1 - startProgressRef.current));
      emitProgress(next);

      if (next >= 1) {
        handleChargeComplete();
        return;
      }
      rafRef.current = requestAnimationFrame(stepHold);
    };

    rafRef.current = requestAnimationFrame(stepHold);
  }, [cancelRaf, clearResetTimer, handleChargeComplete, disabled, holdMs, hintActive, hintIdle, emitProgress]);

  const stopHold = useCallback(() => {
    if (completedRef.current) return;
    if (!isHolding && progressRef.current === 0) return;
    const heldElapsed = performance.now() - pointerDownAtRef.current;
    setIsHolding(false);
    holdStartRef.current = null;

    // Friendly touch: if compact back button was tapped quickly (<350ms) or user reached >=92% of hold, complete!
    if ((quickClickEnabled && heldElapsed > 10 && heldElapsed < 360) || progressRef.current >= 0.92) {
      handleChargeComplete();
      return;
    }

    if (progressRef.current < 1) {
      setHintMessage(hintReleased ?? hintIdle ?? '');
      startDrain();
    }
  }, [isHolding, quickClickEnabled, handleChargeComplete, startDrain, hintReleased, hintIdle]);

  const chars = Array.from(label);
  const percentValue = Math.round(progress * 100);
  const isCompact = size === 'compact';
  const isDeck = variant === 'deck' && !isCompact;
  const isChargingOrDone = activelyHolding || progress > 0.01 || isCompleted;
  const rootClass = isCompact
    ? `inline-flex ${className}`
    : isDeck
      ? `relative z-10 flex w-full flex-col items-stretch ${className}`
      : `relative z-10 mt-6 flex w-full flex-col items-center ${className}`;

  const buttonSurfaceStyle: React.CSSProperties = isDeck
    ? ({
        '--hold-progress': progress,
        background: isCompleted ? '#ffffff' : '#141418',
        borderColor: activelyHolding ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.14)',
        boxShadow: activelyHolding
          ? '0 0 0 1px rgba(241, 107, 13, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.25)'
          : 'inset 0 1px 0 rgba(255, 255, 255, 0.07)',
      } as React.CSSProperties)
    : ({
        '--hold-progress': progress,
        background: isCompleted ? '#ffffff' : 'rgba(255, 255, 255, 0.11)',
        borderColor: activelyHolding ? '#ffffff' : 'rgba(255, 255, 255, 0.32)',
        boxShadow: activelyHolding
          ? '0 0 32px rgba(241, 107, 13, 0.45), 0 8px 28px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.75)'
          : '0 4px 20px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
      } as React.CSSProperties);

  return (
    <div className={rootClass}>
      <button
        type="button"
        aria-label={
          ariaLabel ??
          `${label} - hold ${Math.round(holdMs / 1000)} seconds to activate`
        }
        disabled={disabled}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore pointer capture errors on synthetic events
          }
          startHold();
        }}
        onPointerUp={(e) => {
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // Ignore
          }
          stopHold();
        }}
        onClick={() => {
          if (quickClickEnabled && !disabled && !completedRef.current) {
            handleChargeComplete();
          }
        }}
        onPointerCancel={stopHold}
        onContextMenu={(e) => {
          if (isHolding) e.preventDefault();
        }}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            startHold();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            stopHold();
          }
        }}
        onBlur={stopHold}
        style={buttonSurfaceStyle}
        className={`
          ${isDeck ? '' : 'hold-charge-btn backdrop-blur-xl'}
          group relative flex cursor-pointer items-center
          justify-between overflow-hidden border
          transition-[transform,border-color] duration-200 select-none touch-none
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-tray
          disabled:cursor-not-allowed disabled:opacity-60
          ${
            isCompact
              ? 'h-11 w-fit shrink-0 gap-2 rounded-full border-[1.5px] px-3.5 sm:gap-2.5 sm:px-5'
              : isDeck
                ? 'h-13 w-full gap-3 rounded-xl px-4 sm:h-14 sm:px-5'
                : 'h-[4vw] w-full gap-4 rounded-full border-[1.5px] px-6 max-[1025px]:h-14 max-md:h-14 max-md:gap-2.5 max-md:px-4'
          }
          ${
            activelyHolding
              ? isDeck
                ? 'scale-[0.992]'
                : 'scale-[1.02]'
              : 'hover:border-white/35'
          }
        `}
      >
        {/* Liquid white charge fill driven by hold progress */}
        <span
          aria-hidden="true"
          className={`hold-charge-btn__fill pointer-events-none absolute inset-[-1px] z-10 origin-left ${
            isDeck ? 'rounded-[11px]' : 'rounded-full'
          }`}
          style={{
            background: '#ffffff',
            boxShadow:
              progress > 0.01 && progress < 0.99
                ? '2px 0 10px rgba(241, 107, 13, 0.45)'
                : 'none',
            transform: `scaleX(${progress.toFixed(4)})`,
          }}
        />

        {/* Left indicator: radial ring (hero only; compact has no icon) */}
        {!isCompact && (
          <span
            aria-hidden="true"
            className="relative z-20 flex h-7 w-7 shrink-0 items-center justify-center"
          >
            <svg className="h-7 w-7 -rotate-90" viewBox="0 0 28 28">
              <circle
                cx="14"
                cy="14"
                r="11"
                fill="none"
                stroke={progress > 0.08 ? 'rgba(10,10,10,0.22)' : 'rgba(255,255,255,0.24)'}
                strokeWidth="2"
              />
              <circle
                cx="14"
                cy="14"
                r="11"
                fill="none"
                stroke={progress > 0.08 ? '#0a0a0a' : '#F16B0D'}
                strokeWidth="2.2"
                strokeDasharray={2 * Math.PI * 11}
                strokeDashoffset={2 * Math.PI * 11 * (1 - progress)}
                strokeLinecap="round"
              />
            </svg>
            <span
              className="absolute h-2 w-2 rounded-full transition-colors duration-150"
              style={{
                backgroundColor: progress > 0.08 ? '#0a0a0a' : isDeck ? '#F16B0D' : '#ffffff',
              }}
            />
          </span>
        )}

        {/* Per-character white -> black flip as the fill wave passes */}
        <span
          className={`
            relative z-20 block overflow-hidden font-medium tracking-tight whitespace-nowrap
            ${
              isCompact
                ? 'text-xs sm:text-sm'
                : isDeck
                  ? 'text-sm sm:text-[15px]'
                  : 'text-[1.15vw] max-[1025px]:text-base max-md:text-[13px]'
            }
          `}
        >
          {chars.map((ch, idx) => {
            const charThreshold = 0.25 + (idx / chars.length) * 0.5;
            const isCovered = progress >= charThreshold;
            return (
              <span
                key={idx}
                className="inline-block transition-[color,transform] duration-75"
                style={{
                  color: isCovered ? '#0a0a0a' : '#ffffff',
                  transform: isCovered ? 'translateY(-0.5px)' : 'translateY(0)',
                  whiteSpace: ch === ' ' ? 'pre' : undefined,
                }}
              >
                {ch}
              </span>
            );
          })}
        </span>

        {/* Right readout: HOLD cue at rest in deck variant, live percentage while charging */}
        <span
          aria-hidden="true"
          className={`
            relative z-20 shrink-0 font-mono font-medium tabular-nums tracking-[0.06em] transition-colors duration-150
            ${isCompact ? 'text-[10px]' : 'text-xs'}
          `}
          style={{
            color:
              progress > 0.88
                ? '#0a0a0a'
                : isDeck && !isChargingOrDone
                  ? '#a1a1aa'
                  : 'rgba(255,255,255,0.85)',
          }}
        >
          {isDeck && !isChargingOrDone ? '2.0s' : `${percentValue}%`}
        </span>
      </button>

      {!isCompact && hintIdle && (
        <p
          aria-live="polite"
          className={`mt-2.5 font-mono text-xs tracking-[0.02em] ${
            isDeck
              ? 'flex items-center justify-between text-ink-muted'
              : 'text-center tracking-wide text-white/45'
          }`}
        >
          <span>{hintMessage}</span>
          {isDeck && <span className="hidden sm:inline text-ink-muted">Space / Enter</span>}
        </p>
      )}
    </div>
  );
}
