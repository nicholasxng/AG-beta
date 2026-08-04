/**
 * NavItem — sidebar navigation item.
 * Extracted from JackAndJillLayout.tsx per AGY-59.
 */
import React from 'react';

export interface NavItemProps {
  id: string;
  icon: React.ElementType;
  label: string;
  badge?: string;
  active?: boolean;
  onClick: (id: string) => void;
}

// ⚡ Bolt: Memoize NavItem to prevent sidebar re-renders on activeView change
export const NavItem = React.memo(function NavItem({ id, icon: Icon, label, badge, active, onClick }: NavItemProps) {
  return (
    <div
      onClick={() => onClick(id)}
      className={`flex items-center justify-between px-3 py-[7px] rounded-md cursor-pointer transition-colors duration-200 ${active ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'}`}
    >
      <div className="flex items-center gap-3">
        <span className={`${active ? 'text-blue-600' : 'text-gray-400 group-hover:text-gray-500'}`}>
          <Icon size={18} />
        </span>
        <span className="text-[14px]">{label}</span>
      </div>
      {badge && (
        <div className="bg-blue-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
          {badge}
        </div>
      )}
    </div>
  );
});
