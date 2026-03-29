/**
 * Login Page
 *
 * Professional, clean login page.
 *
 * @module views/LoginPage
 */

import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../hooks/useAuth';
import { usePublicOnlyGuard } from '../hooks/useAuthGuard';
import { OAuthProvider, OAUTH_PROVIDERS } from '../lib/supabase/auth';
import { BrandLogo } from '../components/icons';
import { Button } from '../components/ui/button';

// ============================================================================
// ANIMATION VARIANTS
// ============================================================================

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      ease: "easeOut" as const,
    },
  },
};

// ============================================================================
// TYPES
// ============================================================================

interface ProviderButtonProps {
  provider: OAuthProvider;
  onClick: () => void;
  isLoading: boolean;
  disabled: boolean;
}

// ============================================================================
// COMPONENTS
// ============================================================================

const FeatureBadge: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/50 px-3 py-1 text-xs font-medium text-foreground/80">
    <span className="h-1.5 w-1.5 rounded-full bg-primary" />
    {children}
  </span>
);

const ProviderButton: React.FC<ProviderButtonProps> = ({
  provider,
  onClick,
  isLoading,
  disabled,
}) => {
  const config = OAUTH_PROVIDERS[provider];

  return (
    <Button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full h-11 relative"
      variant="outline"
    >
      {isLoading ? (
        <LoadingSpinner size="small" />
      ) : (
        <span className="flex items-center gap-2">
          <img
            src={config.icon}
            alt=""
            className="w-5 h-5"
            aria-hidden="true"
          />
          <span>Continuar con {config.name}</span>
        </span>
      )}
    </Button>
  );
};

const LoadingSpinner: React.FC<{ size?: 'small' | 'medium' | 'large' }> = ({
  size = 'medium'
}) => {
  const sizeClasses = {
    small: 'h-4 w-4',
    medium: 'h-6 w-6',
    large: 'h-8 w-8',
  };

  return (
    <div
      className={`animate-spin rounded-full border-2 border-primary/20 border-t-primary ${sizeClasses[size]}`}
      role="status"
      aria-label="Cargando..."
    />
  );
};

const FullScreenLoader: React.FC = () => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="flex flex-col items-center gap-4">
      <LoadingSpinner />
      <p className="text-sm text-muted-foreground">Verificando sesión...</p>
    </div>
  </div>
);

const ErrorAlert: React.FC<{
  message: string;
  onDismiss?: () => void;
}> = ({ message, onDismiss }) => (
  <motion.div
    initial={{ opacity: 0, y: -5 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -5 }}
    className="p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-md text-sm mb-4 flex justify-between items-start"
    role="alert"
  >
    <span>{message}</span>
    {onDismiss && (
      <button onClick={onDismiss} className="text-destructive hover:opacity-80">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    )}
  </motion.div>
);

const InfoAlert: React.FC<{ message: string }> = ({ message }) => (
  <div className="p-3 bg-secondary border border-border text-foreground rounded-md text-sm mb-4 flex items-center gap-2">
    <LoadingSpinner size="small" />
    <span>{message}</span>
  </div>
);

// ============================================================================
// MAIN COMPONENT
// ============================================================================

const LoginPage: React.FC = () => {
  const { login, loadingState, error, clearError, isLoading } = useAuth();
  const { shouldRender, isLoading: guardLoading } = usePublicOnlyGuard('/dashboard');
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null);

  useEffect(() => {
    const getInviteToken = () => {
      if (typeof window === 'undefined') return null;
      const searchParams = new URLSearchParams(window.location.search);
      let token = searchParams.get('invite');

      if (!token && window.location.hash) {
        const hash = window.location.hash.startsWith('#')
          ? window.location.hash.slice(1)
          : window.location.hash;
        const queryIndex = hash.indexOf('?');
        if (queryIndex >= 0) {
          const hashParams = new URLSearchParams(hash.slice(queryIndex + 1));
          token = hashParams.get('invite');
        }
      }

      return token;
    };

    const inviteToken = getInviteToken();
    if (inviteToken) {
      sessionStorage.setItem('pending_invite_token', inviteToken);
    }
  }, []);

  const handleLogin = useCallback(async (provider: OAuthProvider) => {
    setLoadingProvider(provider);
    clearError();

    try {
      await login(provider);
    } catch {
      setLoadingProvider(null);
    }
  }, [login, clearError]);

  if (guardLoading) {
    return <FullScreenLoader />;
  }

  if (!shouldRender) {
    return null;
  }

  const isAnyLoading = isLoading || loadingState.login || loadingProvider !== null;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="w-full px-6 py-6 lg:px-12 flex items-center">
        <BrandLogo
          className="text-foreground h-8 w-auto"
        />
      </header>

      {/* Main content */}
      <main className="flex-1 flex items-center justify-center px-4">
        <div className="w-full max-w-5xl grid lg:grid-cols-2 gap-12 lg:gap-24 items-center">

          {/* Left side - Hero content */}
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-6 text-center lg:text-left order-2 lg:order-1"
          >
            <motion.div variants={itemVariants}>
              <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-foreground mb-4">
                Gestiona las vacaciones <br className="hidden lg:block" /> de tu equipo
              </h1>
              <p className="text-xl text-muted-foreground leading-relaxed">
                Solicita, aprueba y visualiza ausencias de forma centralizada.
              </p>
            </motion.div>

            <motion.div
              variants={itemVariants}
              className="flex flex-wrap gap-2 justify-center lg:justify-start"
            >
              <FeatureBadge>Panel intuitivo</FeatureBadge>
              <FeatureBadge>Aprobaciones rápidas</FeatureBadge>
              <FeatureBadge>Calendario compartido</FeatureBadge>
            </motion.div>
          </motion.div>

          {/* Right side - Login card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4 }}
            className="w-full max-w-sm mx-auto order-1 lg:order-2"
          >
            <div className="bg-card border border-border rounded-xl shadow-sm p-8">
              <div className="text-center mb-8">
                <h2 className="text-2xl font-bold tracking-tight mb-2">Bienvenido</h2>
                <p className="text-sm text-muted-foreground">
                  Inicia sesión con tu cuenta corporativa
                </p>
              </div>

              <div className="space-y-4">
                <AnimatePresence mode="wait">
                  {error && (
                    <ErrorAlert
                      message={error.userMessage}
                      onDismiss={clearError}
                    />
                  )}

                  {loadingState.fetchProfile && !error && (
                    <InfoAlert message="Configurando tu perfil..." />
                  )}
                </AnimatePresence>

                <ProviderButton
                  provider="google"
                  onClick={() => handleLogin('google')}
                  isLoading={loadingProvider === 'google'}
                  disabled={isAnyLoading}
                />

                <div className="relative py-2">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card px-2 text-muted-foreground">
                      Acceso Seguro
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <p className="text-center text-xs text-muted-foreground mt-8">
              ¿Necesitas ayuda? <a href="mailto:soporte@leaveboard.com" className="underline hover:text-foreground">Contactar soporte</a>
            </p>
          </motion.div>

        </div>
      </main>

      <footer className="py-6 text-center text-xs text-muted-foreground">
        &copy; {new Date().getFullYear()} Leaveboard. Todos los derechos reservados.
      </footer>
    </div>
  );
};

export default LoginPage;
