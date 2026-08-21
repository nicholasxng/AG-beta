import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bell, Menu, X } from 'lucide-react';
import { NAV_ITEMS } from './Sidebar';
import logo from '../../assets/atlas-logo.jpg';

interface MobileNavProps {
  activeTab: string;
  onNavigate: (tab: string) => void;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
}

export default function MobileNav({ activeTab, onNavigate, isOpen, setIsOpen }: MobileNavProps) {
  const handleNav = (tab: string) => {
    onNavigate(tab);
    setIsOpen(false);
  };

  return (
    <>
      <nav className="md:hidden flex justify-between items-center w-full px-5 h-16 fixed top-0 bg-brand-surface border-b border-brand-outline-variant z-50 shadow-sm shrink-0">
        <button
          aria-label="Home"
          onClick={() => handleNav('Strategic Overview')}
          className="flex items-center gap-2 focus:outline-none cursor-pointer hover:opacity-85 transition-opacity"
        >
          <img src={logo} alt="Atlas Collective Logo" className="w-6 h-6 object-contain rounded" />
          <span className="text-xl font-black text-brand-primary tracking-tight">Atlas Collective</span>
        </button>
        <div className="flex items-center gap-2">
          <button
            aria-label="Notifications"
            className="p-2 text-brand-on-surface-variant hover:text-brand-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
          >
            <Bell size={18} />
          </button>
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-2 text-brand-on-surface-variant hover:text-brand-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded"
            aria-label="Toggle Menu"
          >
            {isOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden fixed top-16 left-0 right-0 bg-brand-surface border-b border-brand-outline-variant z-40 p-4 shadow-lg shrink-0"
          >
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold text-brand-outline uppercase tracking-wider px-2 mb-2">
                Agency Navigation
              </span>
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.name;

                return (
                  <button
                    key={item.name}
                    onClick={() => handleNav(item.name)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider text-left ${
                      isActive
                        ? 'bg-brand-primary-container text-brand-on-primary-container'
                        : 'text-brand-on-surface-variant hover:bg-brand-surface-container'
                    }`}
                  >
                    <Icon size={14} />
                    {item.name}
                  </button>
                );
              })}
              <hr className="my-2 border-brand-outline-variant" />
              <button className="w-full bg-brand-primary text-brand-on-primary font-bold text-xs uppercase tracking-wider py-2.5 rounded-lg mb-2">
                Contact Advisor
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
