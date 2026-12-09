import { Fragment } from 'react';
import type { ReactNode } from 'react';
import { Glass } from './Glass';
import './Sidebar.css';

export interface SidebarItem {
  id: string;
  label: string;
  /** Outline icon used by default; optionally supply activeIcon for filled active state. */
  icon: ReactNode;
  activeIcon?: ReactNode;
  badge?: string | number;
  hasAttentionDot?: boolean;
  shortcut?: string;
}

export interface SidebarSection {
  id: string;
  label?: string;
  items: readonly SidebarItem[];
}

export interface SidebarProps {
  ariaLabel: string;
  sections: readonly SidebarSection[];
  selectedId: string;
  onSelect: (id: string) => void;
  compact?: boolean;
  footer?: ReactNode;
  className?: string;
}

/**
 * Apple HIG Sidebar (<= 2 levels of hierarchy, persistent tinted capsule selection,
 * supports icon-only compact rail).
 */
export function Sidebar({
  ariaLabel,
  sections,
  selectedId,
  onSelect,
  compact = false,
  footer,
  className = '',
}: SidebarProps) {
  return (
    <Glass
      elevation="chrome"
      radius="inspector"
      className={['sidebar', compact ? 'sidebar--compact' : '', className]
        .filter(Boolean)
        .join(' ')}
    >
      <nav aria-label={ariaLabel} style={{ width: '100%' }}>
        {sections.map((section, sIdx) => (
          <Fragment key={section.id}>
            {sIdx > 0 && <hr className="sidebar__divider" />}
            {section.label && <div className="sidebar__section-label">{section.label}</div>}
            <ul className="sidebar__list">
              {section.items.map((item) => {
                const isSelected = item.id === selectedId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="sidebar__item"
                      aria-current={isSelected ? 'page' : undefined}
                      title={compact ? item.label : undefined}
                      aria-label={compact ? item.label : undefined}
                      onClick={() => onSelect(item.id)}
                    >
                      <span className="sidebar__icon" aria-hidden="true">
                        {isSelected && item.activeIcon ? item.activeIcon : item.icon}
                      </span>
                      <span className="sidebar__label">{item.label}</span>
                      {item.hasAttentionDot && (
                        <span className="sidebar__dot" aria-label="New items available" />
                      )}
                      {item.badge !== undefined && (
                        <span className="sidebar__badge-text">{item.badge}</span>
                      )}
                      {item.shortcut && (
                        <span className="sidebar__shortcut" aria-hidden="true">
                          {item.shortcut}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Fragment>
        ))}
      </nav>

      {footer && (
        <>
          <hr className="sidebar__divider" />
          <div className="sidebar__footer">{footer}</div>
        </>
      )}
    </Glass>
  );
}
