import React from 'react';
import { MenuIcon, BrandIcon } from './icons';

interface TopBarProps {
  isMobileOpen: boolean;
  onOpenMobileSidebar: () => void;
}

export function TopBar({ isMobileOpen, onOpenMobileSidebar }: TopBarProps) {
  return (
    <header className="fixed top-0 left-0 right-0 z-30 flex items-center h-12 px-3 bg-background/95 backdrop-blur border-b border-border md:hidden">
      <button
        onClick={onOpenMobileSidebar}
        className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        aria-label="Abrir menu"
        aria-expanded={isMobileOpen}
        aria-controls="mobile-sidebar"
      >
        <MenuIcon className="w-5 h-5" />
      </button>
      <div className="flex-1 flex justify-center">
        <BrandIcon className="w-6 h-6 text-foreground" />
      </div>
      {/* Spacer to balance hamburger button width (p-2 + w-5 = 36px = w-9) */}
      <div className="w-9" />
    </header>
  );
}
