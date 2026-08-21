import React from 'react';
import { motion } from 'motion/react';

interface LoadingAnimationProps {
  size?: 'sm' | 'md' | 'lg';
  color?: string;
  label?: string;
}

export const LoadingAnimation: React.FC<LoadingAnimationProps> = ({ 
  size = 'md', 
  color = 'bg-blue-600 dark:bg-brand-primary', 
  label 
}) => {
  const dimensions = {
    sm: 'h-4 w-1',
    md: 'h-6 w-1.5',
    lg: 'h-8 w-2',
  };

  const containerHeights = {
    sm: 'h-8',
    md: 'h-12',
    lg: 'h-16',
  };

  const containerGaps = {
    sm: 'gap-1',
    md: 'gap-1.5',
    lg: 'gap-2',
  };

  const labelSpacing = {
    sm: 'mt-2',
    md: 'mt-3',
    lg: 'mt-6',
  };

  return (
    <div className="flex flex-col items-center justify-center font-['Epilogue',sans-serif]">
      <div className={`flex items-center justify-center ${containerHeights[size]} ${containerGaps[size]}`}>
        {[0, 1, 2, 3].map((index) => (
          <motion.div
            key={index}
            className={`${dimensions[size]} ${color} rounded-full origin-center`}
            animate={{
              scaleY: [1, 1.8, 1],
              opacity: [0.5, 1, 0.5],
            }}
            transition={{
              duration: 0.8,
              repeat: Infinity,
              delay: index * 0.15,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>
      {label && (
        <motion.p
          animate={{ opacity: [0.4, 0.8, 0.4] }}
          transition={{ duration: 1.5, repeat: Infinity }}
          className={`text-xs font-semibold text-gray-500 dark:text-brand-on-surface-variant tracking-widest uppercase ${labelSpacing[size]}`}
        >
          {label}
        </motion.p>
      )}
    </div>
  );
};
