import React, { useContext } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { RequestContext } from '../context/RequestContext';
import { Sidebar, SIDEBAR_WIDTH_EXPANDED, SIDEBAR_WIDTH_COLLAPSED } from '../components/Sidebar';
import { TopBar } from '../components/TopBar';
import { ConnectionStatus } from '../components/ConnectionStatus';
import { useSidebar } from '../hooks/useSidebar';

const Layout: React.FC = () => {
    const authContext = useContext(AuthContext);
    const requestContext = useContext(RequestContext);
    const { isCollapsed, isMobileOpen, toggle, openMobile, closeMobile } = useSidebar();
    const location = useLocation();
    const isFullBleedRoute = location.pathname === '/departments';

    if (!authContext?.profile) return null;

    const { profile, logout, isManager, isAdmin, isOwner } = authContext;
    const sidebarWidth = isCollapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED;

    return (
        <div className="min-h-dvh bg-background text-foreground">
            <Sidebar
                isCollapsed={isCollapsed}
                isMobileOpen={isMobileOpen}
                onToggle={toggle}
                onCloseMobile={closeMobile}
                profile={profile}
                logout={logout}
                isManager={isManager}
                isAdmin={isAdmin}
                isOwner={isOwner}
            />

            <TopBar isMobileOpen={isMobileOpen} onOpenMobileSidebar={openMobile} />

            <div
                className="transition-[margin-left] duration-200 ease-out max-md:ml-0 max-md:pt-12"
                style={{ marginLeft: sidebarWidth }}
            >
                <ConnectionStatus isConnected={requestContext?.isConnected ?? true} />
            </div>

            <main
                className="transition-[margin-left] duration-200 ease-out max-md:ml-0 max-md:pt-12"
                style={{ marginLeft: sidebarWidth }}
            >
                {isFullBleedRoute ? (
                    <Outlet />
                ) : (
                    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
                        <Outlet />
                    </div>
                )}
            </main>
        </div>
    );
};

export default Layout;
