import React from 'react';
import { motion } from 'framer-motion';

export const revealVariants = {
  hidden: { 
    opacity: 0, 
    y: 20 
  },
  visible: (customDelay = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.55,
      delay: customDelay,
      ease: [0.21, 0.47, 0.32, 0.98],
    },
  }),
};

export const SectionReveal = ({ children, delay = 0, className = "" }) => (
  <motion.div
    initial="hidden"
    whileInView="visible"
    viewport={{ once: true, margin: "-60px" }}
    variants={revealVariants}
    custom={delay}
    className={className}
  >
    {children}
  </motion.div>
);
