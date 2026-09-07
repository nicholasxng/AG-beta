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
  collapsed?: boolean;
  onClick: (id: string) => void;
}

// ⚡ Bolt: Memoize NavItem to prevent sidebar re-renders on activeView change
export const NavItem = React.memo(function NavItem({
  id,
  icon: Icon,
  label,
  badge,
  active,
  collapsed = false,
  onClick,
}: NavItemProps) {
  const isSoonBadge = badge === 'Soon';
  return (
    <div
      onClick={() => onClick(id)}
      role="button"
      tabIndex={0}
      title={label}
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick(id);
        }
      }}
      className={`group relative flex items-center ${
        collapsed ? 'justify-center p-2.5 my-0.5 rounded-lg' : 'justify-between px-3 py-[7px] rounded-md'
      } cursor-pointer transition-all duration-200 ${
        active
          ? 'bg-brand-primary-container text-blue-700 dark:text-brand-on-primary-container font-medium'
          : 'text-gray-600 dark:text-brand-on-surface-variant hover:bg-gray-100 dark:hover:bg-brand-surface-container hover:text-gray-900 dark:hover:text-brand-on-surface'
      }`}
    >
      <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3'}`}>
        <span
          className={`relative ${
            active
              ? 'text-brand-primary'
              : 'text-brand-outline group-hover:text-gray-500 dark:group-hover:text-brand-on-surface-variant'
          }`}
        >
          <Icon size={18} />
          {collapsed && badge && !isSoonBadge && (
            <span className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-blue-500 dark:bg-brand-primary ring-2 ring-brand-surface-low" />
          )}
        </span>
        {!collapsed && <span className="text-[14px] truncate">{label}</span>}
      </div>
      {!collapsed && badge && (
        isSoonBadge ? (
          <div className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full border text-gray-400 dark:text-brand-on-surface-variant border-gray-200 dark:border-brand-outline-variant bg-transparent tracking-wide">
            SOON
          </div>
        ) : (
          <div className="bg-blue-500 dark:bg-brand-primary text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
            {badge}
          </div>
        )
      )}

      {/* Hover Tooltip when sidebar is collapsed */}
      {collapsed && (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3.5 hidden group-hover:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-900 dark:bg-brand-surface-highest text-white text-xs font-semibold shadow-xl whitespace-nowrap z-50 animate-in fade-in zoom-in-95 duration-100"
        >
          <span>{label}</span>
          {badge && (
            <span
              className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                isSoonBadge
                  ? 'bg-gray-800 dark:bg-gray-700 text-gray-300'
                  : 'bg-brand-primary text-white'
              }`}
            >
              {badge}
            </span>
          )}
        </div>
      )}
    </div>
  );
});
