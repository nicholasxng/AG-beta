import React, { useState } from 'react';
import { X } from 'lucide-react';
import { FitLevel } from '../types';

interface AddSignalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (signal: string) => void;
  category: string; // 'location' | 'compensation' | 'culture' | 'role'
  fitLevel: FitLevel;
}

export function AddSignalModal({ isOpen, onClose, onAdd, category, fitLevel }: AddSignalModalProps) {
  const [signalText, setSignalText] = useState('');

  if (!isOpen) return null;

  const displayCategory = category.charAt(0).toUpperCase() + category.slice(1);
  const displayFitLevel = fitLevel === 'not_a_fit' 
    ? 'Not a Fit' 
    : fitLevel.charAt(0).toUpperCase() + fitLevel.slice(1);

  // Context-aware examples
  const getExample = () => {
    switch (category) {
      case 'location':
        if (fitLevel === 'excellent') return 'e.g., "Fully remote" or "Within 20 minutes commute of SF"';
        if (fitLevel === 'not_a_fit') return 'e.g., "Requires relocation outside the Bay Area"';
        return 'e.g., "Hybrid with maximum 2 days in office"';
      case 'compensation':
        if (fitLevel === 'excellent') return 'e.g., "Base salary above $190,000"';
        if (fitLevel === 'not_a_fit') return 'e.g., "No equity component or health benefits"';
        return 'e.g., "Flexible bonus structure"';
      case 'culture':
        if (fitLevel === 'excellent') return 'e.g., "Async-first communication and high autonomy"';
        if (fitLevel === 'not_a_fit') return 'e.g., "Mandatory weekend on-call or micro-management"';
        return 'e.g., "Structured mentorship programs"';
      case 'role':
        if (fitLevel === 'excellent') return 'e.g., "Architecting frontend systems using React & TS"';
        if (fitLevel === 'not_a_fit') return 'e.g., "Legacy system maintenance with no greenfield work"';
        return 'e.g., "Opportunity to transition into a tech lead role"';
      default:
        return '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (signalText.trim()) {
      onAdd(signalText.trim());
      setSignalText('');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs font-['Epilogue',sans-serif]">
      <div className="bg-white border border-gray-200 rounded-xl w-full max-w-md p-6 shadow-xl relative">
        <button 
          aria-label="Close modal"
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
        >
          <X size={18} />
        </button>

        <h3 className="text-[16px] font-semibold text-gray-900 mb-2">
          Add Signal to {displayCategory} ({displayFitLevel})
        </h3>
        <p className="text-[13px] text-gray-500 mb-4 leading-relaxed">
          Describe a signal that indicates this fit level for your search brief.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <textarea
              value={signalText}
              onChange={(e) => setSignalText(e.target.value)}
              placeholder="Describe the preference or constraint..."
              rows={3}
              className="w-full border border-gray-200 rounded-lg p-3 text-[14px] focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
              required
              autoFocus
            />
            <p className="text-[11px] text-gray-400 mt-1 italic">
              {getExample()}
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-200 rounded-md text-[13px] font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!signalText.trim()}
              className="px-4 py-2 bg-black hover:bg-gray-800 text-white rounded-md text-[13px] font-medium disabled:opacity-50 transition-colors"
            >
              Add Signal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
