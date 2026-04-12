/**
 * NotificationBell Component
 *
 * Displays a bell icon with unread count badge and dropdown for notifications.
 * Uses real-time updates via useNotifications hook.
 *
 * @module components/NotificationBell
 */

import { AnimatePresence, motion } from 'framer-motion';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useNotifications } from '../hooks/useNotifications';
import type { Notification } from '../types';

interface NotificationBellProps {
  employeeId: string;
  direction?: 'bottom' | 'right';
}

// Notification type icons and colors
const notificationStyles: Record<string, { icon: string; color: string; bg: string }> = {
  request_approved: { icon: 'A', color: 'text-ink', bg: 'bg-primary' },
  request_denied: { icon: 'D', color: 'text-ink', bg: 'bg-accent' },
  new_request: { icon: 'N', color: 'text-ink', bg: 'bg-primary/70' },
  reminder: { icon: 'R', color: 'text-ink', bg: 'bg-black/5' },
  request_cancelled: { icon: 'C', color: 'text-ink', bg: 'bg-black/10' },
  balance_updated: { icon: 'B', color: 'text-ink', bg: 'bg-primary/40' },
  welcome: { icon: 'W', color: 'text-ink', bg: 'bg-primary' },
};

// Format relative time
function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Ahora';
  if (diffMins < 60) return `Hace ${diffMins}m`;
  if (diffHours < 24) return `Hace ${diffHours}h`;
  if (diffDays < 7) return `Hace ${diffDays}d`;

  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

// Single notification item
const NotificationItem: React.FC<{
  notification: Notification;
  onRead: (id: string) => void;
}> = ({ notification, onRead }) => {
  const style = notificationStyles[notification.type] || notificationStyles.welcome;

  return (
    <motion.button
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -20 }}
      onClick={() => !notification.is_read && onRead(notification.id)}
      className={`w-full text-left p-3 hover:bg-black/5 transition-colors border-b border-border last:border-b-0 ${
        !notification.is_read ? 'bg-primary/20' : ''
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div
          className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${style.bg}`}
        >
          <span className={`text-[10px] font-bold ${style.color}`}>{style.icon}</span>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p
              className={`text-[12px] font-sans font-semibold truncate ${!notification.is_read ? 'text-ink' : 'text-ink/70'}`}
            >
              {notification.title}
            </p>
            {!notification.is_read && (
              <span className="flex-shrink-0 w-2 h-2 bg-accent rounded-full" />
            )}
          </div>
          {notification.body && (
            <p className="text-[11px] font-sans text-ink/60 mt-0.5 line-clamp-2">
              {notification.body}
            </p>
          )}
          <p className="text-[10px] font-sans text-ink/45 mt-1">
            {formatRelativeTime(notification.created_at)}
          </p>
        </div>
      </div>
    </motion.button>
  );
};

// Bell Icon SVG
const BellIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
    />
  </svg>
);

// Main component
export const NotificationBell: React.FC<NotificationBellProps> = ({
  employeeId,
  direction = 'bottom',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { notifications, unreadCount, isLoading, markAsRead, markAllAsRead } = useNotifications({
    employeeId,
    enabled: true,
    limit: 10,
  });

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close on escape key
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-full text-foreground/70 hover:bg-foreground/10 hover:text-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        aria-label={`Notificaciones${unreadCount > 0 ? ` (${unreadCount} sin leer)` : ''}`}
      >
        <BellIcon className="w-5 h-5" />

        {/* Badge */}
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-accent-foreground bg-accent rounded-full"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      {/* Dropdown */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className={`absolute w-80 bg-card text-card-foreground rounded-lg shadow-card border border-border overflow-hidden z-50 ${
              direction === 'right' ? 'left-full ml-2 top-0' : 'right-0 mt-2'
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-black/5 border-b border-border">
              <h3 className="text-[12px] font-sans font-semibold uppercase tracking-[0.12em]">
                Notificaciones
              </h3>
              {unreadCount > 0 && (
                <button
                  onClick={() => {
                    markAllAsRead();
                  }}
                  className="text-[10px] font-sans text-link hover:text-link/80 font-semibold uppercase tracking-[0.12em]"
                >
                  Marcar todo como leido
                </button>
              )}
            </div>

            {/* Notification List */}
            <div className="max-h-96 overflow-y-auto">
              {isLoading ? (
                <div className="p-4 text-center text-ink/60">
                  <div className="animate-spin w-5 h-5 border-2 border-border border-t-accent rounded-full mx-auto" />
                  <p className="text-[10px] font-sans uppercase tracking-[0.2em] mt-2">
                    Cargando...
                  </p>
                </div>
              ) : notifications.length === 0 ? (
                <div className="p-8 text-center text-ink/60">
                  <BellIcon className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-[12px] font-sans">No tienes notificaciones</p>
                </div>
              ) : (
                <AnimatePresence mode="popLayout">
                  {notifications.map((notification) => (
                    <NotificationItem
                      key={notification.id}
                      notification={notification}
                      onRead={markAsRead}
                    />
                  ))}
                </AnimatePresence>
              )}
            </div>

            {/* Footer */}
            {notifications.length > 0 && (
              <div className="px-4 py-2 bg-black/5 border-t border-border">
                <p className="text-[10px] font-sans uppercase tracking-[0.2em] text-center text-ink/60">
                  Mostrando las ultimas {notifications.length} notificaciones
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default NotificationBell;
