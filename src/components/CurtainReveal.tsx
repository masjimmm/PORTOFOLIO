import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CURTAIN_EASE,
  CURTAIN_OPEN_CLIP_PATH,
  getCurtainInitialClipPath,
  type CurtainDirection,
} from '../utils/curtainReveal';

interface CurtainRevealProps {
  direction: CurtainDirection;
  delayMs?: number;
  durationSec?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * GPU-accelerated Directional Curtain Reveal container.
 * Animates clip-path + opacity strictly on the compositor, honoring prefers-reduced-motion.
 */
export const CurtainReveal: React.FC<CurtainRevealProps> = ({
  direction,
  delayMs = 0,
  durationSec = 0.34,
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
        transition={{ duration: 0.14 }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{
        clipPath: getCurtainInitialClipPath(direction),
        opacity: 0,
      }}
      animate={{
        clipPath: CURTAIN_OPEN_CLIP_PATH,
        opacity: 1,
      }}
      exit={{
        opacity: 0,
        transition: { duration: 0.16, ease: CURTAIN_EASE },
      }}
      transition={{
        duration: durationSec,
        delay: delayMs / 1000,
        ease: CURTAIN_EASE,
      }}
      style={{ willChange: 'clip-path, opacity' }}
      className={className}
    >
      {children}
    </motion.div>
  );
};
