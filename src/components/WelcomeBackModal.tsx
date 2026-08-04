import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';

interface WelcomeBackModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * WelcomeBackModal — throwaway experimental modal that visually validates the
 * pure-CSS rotating conic-gradient glow ring (see `.glow-ring` in index.css):
 * a registered `@property --angle` animated by `@keyframes rotate-angle`,
 * clipped to a ~2px border ring via `mask-composite: exclude`.
 */
export function WelcomeBackModal({ open, onClose }: WelcomeBackModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="welcome-back"
          role="dialog"
          aria-modal="true"
          aria-label="Welcome back"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs font-['Epilogue',sans-serif]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <motion.div
            className="glow-ring"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            {/* Inner card sits inside the glow wrapper; relative so it paints
                above the blurred halo pseudo-element. */}
            <div className="relative w-full max-w-sm bg-white rounded-[22px] p-8 shadow-xl">
              <button
                aria-label="Close"
                onClick={onClose}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
              >
                <X size={18} />
              </button>

              <h2 className="text-[20px] font-semibold text-gray-900">Welcome back</h2>
              <p className="mt-2 text-[14px] text-gray-500 leading-relaxed">
                Good to see you again — ready to pick up where you left off?
              </p>

              <button
                onClick={onClose}
                className="mt-6 w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2.5 text-[14px] font-medium transition-colors"
              >
                Good to be back
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}