import React from 'react';
import { NavLink } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HomeIcon,
  CalendarIcon,
  UsersIcon,
  LogoutIcon,
  SettingsIcon,
  BrandLogo,
  BuildingIcon,
  ClockIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from './icons';
import { NotificationBell } from './NotificationBell';
import type { Employee } from '../types';

export const SIDEBAR_WIDTH_EXPANDED = 240;
export const SIDEBAR_WIDTH_COLLAPSED = 64;

interface SidebarProps {
  isCollapsed: boolean;
  isMobileOpen: boolean;
  onToggle: () => void;
  onCloseMobile: () => void;
  profile: Employee;
  logout: () => void;
  isManager: boolean;
  isAdmin: boolean;
  isOwner: boolean;
}

interface SidebarNavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  isCollapsed: boolean;
}

function SidebarNavItem({ to, icon, label, isCollapsed }: SidebarNavItemProps) {
  return (
    <NavLink
      to={to}
      title={isCollapsed ? label : undefined}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
          isCollapsed ? 'justify-center' : ''
        } ${
          isActive
            ? 'bg-primary text-primary-foreground'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted'
        }`
      }
    >
      <span className="flex-shrink-0">{icon}</span>
      <AnimatePresence mode="wait">
        {!isCollapsed && (
          <motion.span
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            transition={{ duration: 0.15 }}
            className="whitespace-nowrap overflow-hidden"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </NavLink>
  );
}

function SidebarContent({
  isCollapsed,
  onToggle,
  profile,
  logout,
  isManager,
  isAdmin,
  isOwner,
}: Omit<SidebarProps, 'isMobileOpen' | 'onCloseMobile'>) {
  return (
    <div className="flex flex-col h-full">
      {/* Brand + Toggle */}
      <div className={`flex items-center h-14 px-3 border-b border-border/50 ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
        {isCollapsed ? (
          <button
            onClick={onToggle}
            className="hidden md:flex items-center justify-center w-8 h-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Expandir menu"
          >
            <ChevronRightIcon className="w-4 h-4" />
          </button>
        ) : (
          <>
            <BrandLogo
              className="text-foreground"
              wordmarkClassName="text-foreground"
              markClassName="bg-primary text-primary-foreground"
            />
            <button
              onClick={onToggle}
              className="hidden md:flex items-center justify-center w-7 h-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors flex-shrink-0"
              title="Colapsar menu"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-2 space-y-1">
        <SidebarNavItem
          to="/dashboard"
          icon={<HomeIcon className="w-4 h-4" />}
          label="Dashboard"
          isCollapsed={isCollapsed}
        />
        <SidebarNavItem
          to="/calendar"
          icon={<CalendarIcon className="w-4 h-4" />}
          label="Calendario"
          isCollapsed={isCollapsed}
        />
        {(isManager || isAdmin) && (
          <>
            <SidebarNavItem
              to="/employees"
              icon={<UsersIcon className="w-4 h-4" />}
              label="Empleados"
              isCollapsed={isCollapsed}
            />
            <SidebarNavItem
              to="/departments"
              icon={<BuildingIcon className="w-4 h-4" />}
              label="Departamentos"
              isCollapsed={isCollapsed}
            />
          </>
        )}
        {(isAdmin || isOwner) && (
          <SidebarNavItem
            to="/audit-logs"
            icon={<ClockIcon className="w-4 h-4" />}
            label="Registro de Actividad"
            isCollapsed={isCollapsed}
          />
        )}
        {isOwner && (
          <SidebarNavItem
            to="/organization"
            icon={<SettingsIcon className="w-4 h-4" />}
            label="Organizacion"
            isCollapsed={isCollapsed}
          />
        )}
      </nav>

      {/* Bottom section */}
      <div className="border-t border-border/50 p-2 space-y-1">
        {/* Notifications */}
        <div className={`flex ${isCollapsed ? 'justify-center' : 'px-1'}`}>
          <NotificationBell
            employeeId={profile.id}
            direction="right"
          />
        </div>

        {/* User info */}
        <AnimatePresence mode="wait">
          {!isCollapsed && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="px-3 py-2"
            >
              <p className="text-sm font-medium text-foreground truncate">
                {profile.full_name}
              </p>
              {profile.organization && (
                <p className="text-xs text-muted-foreground truncate">
                  {profile.organization.name}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Logout */}
        <button
          onClick={logout}
          title="Cerrar Sesion"
          className={`flex items-center gap-3 w-full px-3 py-2.5 text-sm font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors ${
            isCollapsed ? 'justify-center' : ''
          }`}
        >
          <LogoutIcon className="w-4 h-4 flex-shrink-0" />
          <AnimatePresence mode="wait">
            {!isCollapsed && (
              <motion.span
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.15 }}
                className="whitespace-nowrap overflow-hidden"
              >
                Cerrar Sesion
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </div>
    </div>
  );
}

export function Sidebar({
  isCollapsed,
  isMobileOpen,
  onToggle,
  onCloseMobile,
  profile,
  logout,
  isManager,
  isAdmin,
  isOwner,
}: SidebarProps) {
  const width = isCollapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED;

  return (
    <>
      {/* Desktop sidebar */}
      <motion.aside
        animate={{ width }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="hidden md:flex fixed left-0 top-0 h-dvh z-40 bg-background border-r border-border flex-col"
      >
        <SidebarContent
          isCollapsed={isCollapsed}
          onToggle={onToggle}
          profile={profile}
          logout={logout}
          isManager={isManager}
          isAdmin={isAdmin}
          isOwner={isOwner}
        />
      </motion.aside>

      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {isMobileOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-40 bg-black/50 md:hidden"
              onClick={onCloseMobile}
            />

            {/* Mobile sidebar panel */}
            <motion.aside
              id="mobile-sidebar"
              role="dialog"
              aria-modal="true"
              aria-label="Menu de navegacion"
              initial={{ x: -SIDEBAR_WIDTH_EXPANDED }}
              animate={{ x: 0 }}
              exit={{ x: -SIDEBAR_WIDTH_EXPANDED }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="fixed left-0 top-0 h-dvh z-50 bg-background border-r border-border md:hidden"
              style={{ width: SIDEBAR_WIDTH_EXPANDED }}
            >
              <SidebarContent
                isCollapsed={false}
                onToggle={onToggle}
                profile={profile}
                logout={logout}
                isManager={isManager}
                isAdmin={isAdmin}
                isOwner={isOwner}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
