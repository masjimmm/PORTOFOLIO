import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CURTAIN_EASE, type CurtainDirection } from '../utils/curtainReveal';

interface CurtainRevealProps {
  direction: CurtainDirection;
  delayMs?: number;
  durationSec?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * Safari iOS / Low-RAM GPU-optimized Directional Reveal container.
 * Animates strictly lightweight `transform` and `opacity` (zero `will-change`,
 * zero off-screen `clip-path` mask buffers) and respects `prefers-reduced-motion`.
 */
export const CurtainReveal: React.FC<CurtainRevealProps> = ({
  direction,
  delayMs = 0,
  durationSec = 0.28,
  className = '',
  children,
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.12 }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  const initialTransform =
    direction === 'left'
      ? { opacity: 0, x: -16, y: 0, scale: 1 }
      : direction === 'right'
      ? { opacity: 0, x: 16, y: 0, scale: 1 }
      : { opacity: 0, x: 0, y: 8, scale: 0.985 };

  return (
    <motion.div
      initial={initialTransform}
      animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      exit={{
        opacity: 0,
        transition: { duration: 0.14, ease: CURTAIN_EASE },
      }}
      transition={{
        duration: durationSec,
        delay: Math.min(delayMs, 280) / 1000,
        ease: CURTAIN_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};
