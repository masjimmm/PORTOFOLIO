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

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{
        opacity: 0,
        scale: 0.97,
        y: 10,
        transition: { duration: 0.16, ease: CURTAIN_EASE },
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
