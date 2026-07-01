/**
 * NavItem — sidebar navigation item.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';

export interface NavItemProps {
  icon: React.ReactNode;
  label: string;
  badge?: string;
  active?: boolean;
  onClick: () => void;
}

export function NavItem({ icon, label, badge, active, onClick }: NavItemProps) {
  return (
    <div 
      onClick={onClick}
      className={`flex items-center justify-between px-3 py-[7px] rounded-md cursor-pointer transition-colors ${active ? 'bg-[#EAEAEA] text-gray-900 font-medium' : 'text-gray-600 hover:bg-gray-100'}`}
    >
      <div className="flex items-center gap-3">
        <span className={`${active ? 'text-gray-900' : 'text-gray-500'}`}>{icon}</span>
        <span className="text-[14px]">{label}</span>
      </div>
      {badge && (
        <div className="bg-blue-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
          {badge}
        </div>
      )}
    </div>
  );
}
