/**
 * Onboarding View
 *
 * Modern onboarding experience with:
 * - Animated step transitions
 * - Glass morphism cards
 * - Smooth form interactions
 * - Light, airy design
 *
 * @module views/OnboardingView
 */

import { AnimatePresence, motion } from 'framer-motion';
import type React from 'react';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { BrandLogo } from '../components/icons';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { useAuth } from '../hooks/useAuth';
import { acceptInvitation, createOrganization } from '../lib/api/employees';

// ============================================================================
// HOOKS
// ============================================================================

/**
 * Hook to detect reduced motion preference
 */

// ============================================================================
// VALIDATION SCHEMAS
// ============================================================================

const organizationSchema = z.object({
  name: z
    .string()
    .min(1, 'El nombre es obligatorio')
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(100, 'El nombre no puede superar 100 caracteres')
    .regex(/^[a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s\-_.]+$/, 'El nombre contiene caracteres no permitidos'),
});

const inviteTokenSchema = z.object({
  token: z
    .string()
    .min(1, 'El codigo de invitacion es obligatorio')
    .refine((val) => {
      if (val.includes('invite=')) return true;
      return /^[a-fA-F0-9]{64}$/.test(val);
    }, 'Introduce un enlace valido o el codigo de invitacion completo'),
});

type FormErrors = { orgName?: string; inviteToken?: string };
type ActiveCard = 'none' | 'create' | 'join';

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
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.5,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
};

const cardVariants = {
  idle: {
    scale: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] as const },
  },
  hover: {
    scale: 1.02,
    y: -4,
    transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const },
  },
  active: {
    scale: 1,
    y: 0,
    boxShadow: '0 0 0 2px hsl(var(--primary))',
    transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const },
  },
};

// ============================================================================
// COMPONENTS
// ============================================================================

/**
 * Animated Background
 */

/**
 * Step indicator dots
 */
const StepIndicator: React.FC<{ currentStep: number; totalSteps: number }> = ({
  currentStep,
  totalSteps,
}) => (
  <div className="flex items-center gap-2">
    {Array.from({ length: totalSteps }, (_, index) => index).map((stepIndex) => (
      <motion.div
        key={`step-${stepIndex + 1}`}
        initial={false}
        animate={{
          width: stepIndex === currentStep ? 24 : 8,
          backgroundColor: stepIndex <= currentStep ? 'hsl(var(--primary))' : 'hsl(var(--border))',
        }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="h-2 rounded-full"
      />
    ))}
  </div>
);

/**
 * Option Card Component
 */
const OptionCard: React.FC<{
  title: string;
  description: string;
  icon: React.ReactNode;
  isActive: boolean;
  onClick: () => void;
  children: React.ReactNode;
  accentColor: 'primary' | 'accent';
}> = ({ title, description, icon, isActive, onClick, children, accentColor }) => (
  <motion.div
    variants={cardVariants}
    initial="idle"
    whileHover={!isActive ? 'hover' : undefined}
    animate={isActive ? 'active' : 'idle'}
    onClick={onClick}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onClick();
      }
    }}
    role="button"
    tabIndex={0}
    aria-expanded={isActive}
    aria-label={`${title}: ${description}`}
    className={`
      relative cursor-pointer rounded-2xl border transition-colors duration-300
      focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2
      ${
        isActive
          ? 'bg-white border-primary/30 shadow-card'
          : 'bg-white/60 border-border hover:border-border-subtle hover:bg-white/80'
      }
    `}
  >
    {/* Glow effect when active */}
    <AnimatePresence>
      {isActive && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={`absolute -inset-1 rounded-2xl blur-xl ${
            accentColor === 'primary' ? 'bg-primary/10' : 'bg-accent/10'
          }`}
        />
      )}
    </AnimatePresence>

    <div className="relative p-6 lg:p-8">
      {/* Header */}
      <div className="flex items-start gap-4 mb-6">
        <div
          className={`
          flex-shrink-0 h-12 w-12 rounded-xl flex items-center justify-center
          ${
            accentColor === 'primary'
              ? 'bg-gradient-to-br from-primary to-primary/80 text-white shadow-lg shadow-primary/20'
              : 'bg-gradient-to-br from-accent to-accent/80 text-white shadow-lg shadow-accent/20'
          }
        `}
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-semibold text-foreground">{title}</h3>
          <p className="text-sm text-foreground/60 mt-0.5">{description}</p>
        </div>
      </div>

      {/* Content */}
      <AnimatePresence mode="wait">
        {isActive && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            {/* Stop propagation to prevent clicks on form elements from toggling the card */}
            <div
              className="pt-4 border-t border-border"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  </motion.div>
);

/**
 * Error message component
 */
const FieldError: React.FC<{ message?: string; id?: string }> = ({ message, id }) => (
  <AnimatePresence>
    {message && (
      <motion.p
        id={id}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        className="text-sm text-destructive mt-1.5 flex items-center gap-1.5"
        role="alert"
      >
        <svg
          className="h-3.5 w-3.5 flex-shrink-0"
          fill="currentColor"
          viewBox="0 0 20 20"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
            clipRule="evenodd"
          />
        </svg>
        {message}
      </motion.p>
    )}
  </AnimatePresence>
);

/**
 * Global error alert
 */
const ErrorAlert: React.FC<{ message: string; onDismiss: () => void }> = ({
  message,
  onDismiss,
}) => (
  <motion.div
    initial={{ opacity: 0, y: -10, scale: 0.98 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={{ opacity: 0, y: -10, scale: 0.98 }}
    className="p-4 bg-destructive/10 border border-destructive/20 text-foreground rounded-xl backdrop-blur-sm"
    role="alert"
  >
    <div className="flex items-start gap-3">
      <div className="flex-shrink-0 mt-0.5 h-5 w-5 rounded-full bg-destructive/20 flex items-center justify-center">
        <svg className="w-3 h-3 text-destructive" fill="currentColor" viewBox="0 0 20 20">
          <path
            fillRule="evenodd"
            d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
            clipRule="evenodd"
          />
        </svg>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-foreground/80">{message}</p>
      </div>
      <motion.button
        type="button"
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.95 }}
        onClick={onDismiss}
        className="flex-shrink-0 p-1 rounded-lg text-foreground/40 hover:text-foreground/60 hover:bg-foreground/5 transition-colors"
        aria-label="Cerrar alerta"
      >
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
          <path
            fillRule="evenodd"
            d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
            clipRule="evenodd"
          />
        </svg>
      </motion.button>
    </div>
  </motion.div>
);

// ============================================================================
// MAIN COMPONENT
// ============================================================================

const OnboardingView: React.FC = () => {
  const { session, refreshProfile, logout, loadingState } = useAuth();

  const [activeCard, setActiveCard] = useState<ActiveCard>('none');
  const [orgName, setOrgName] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});

  useEffect(() => {
    const stored = sessionStorage.getItem('pending_invite_token');
    if (stored) {
      setInviteToken(stored);
      setActiveCard('join');
    }
  }, []);

  const extractToken = (value: string) => {
    if (!value) return '';
    if (value.includes('invite=')) {
      try {
        const url = new URL(value);
        const tokenFromQuery = url.searchParams.get('invite');
        if (tokenFromQuery) return tokenFromQuery;
        if (url.hash.includes('invite=')) {
          const hashParts = url.hash.split('invite=');
          const token = hashParts[1]?.split('&')[0];
          if (token) return token;
        }
      } catch {
        // Not a valid URL
      }
      const parts = value.split('invite=');
      const token = parts[1]?.split('&')[0];
      if (token) return token;
    }
    return value;
  };

  const handleCreateOrganization = async () => {
    setFieldErrors({});
    setError(null);

    const result = organizationSchema.safeParse({ name: orgName.trim() });
    if (!result.success) {
      setFieldErrors({ orgName: result.error.issues[0]?.message });
      return;
    }

    setIsCreating(true);

    const { error: apiError } = await createOrganization({
      name: result.data.name,
    });

    if (apiError) {
      setError(apiError);
      setIsCreating(false);
      return;
    }

    await refreshProfile();
    setIsCreating(false);
  };

  const handleLogout = async () => {
    setFieldErrors({});
    setError(null);
    try {
      await logout();
    } catch {
      setError('No se pudo cerrar sesión. Inténtalo de nuevo.');
    }
  };

  const handleAcceptInvitation = async () => {
    setFieldErrors({});
    setError(null);

    const result = inviteTokenSchema.safeParse({ token: inviteToken.trim() });
    if (!result.success) {
      setFieldErrors({ inviteToken: result.error.issues[0]?.message });
      return;
    }

    const token = extractToken(result.data.token);
    if (!token) {
      setFieldErrors({ inviteToken: 'No se pudo extraer el codigo de invitacion' });
      return;
    }

    setIsAccepting(true);

    const { error: apiError } = await acceptInvitation(token);

    if (apiError) {
      setError(apiError);
      setIsAccepting(false);
      return;
    }

    sessionStorage.removeItem('pending_invite_token');
    await refreshProfile();
    setIsAccepting(false);
  };

  return (
    <div className="relative min-h-screen bg-background">
      <div className="relative z-10 min-h-screen flex flex-col">
        {/* Header */}
        <motion.header
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full px-6 py-6 lg:px-12 border-b"
        >
          <div className="flex items-center justify-between max-w-5xl mx-auto">
            <BrandLogo
              className="text-foreground"
              wordmarkClassName="text-foreground"
              markClassName="bg-primary text-primary-foreground"
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              disabled={loadingState.logout}
              isLoading={loadingState.logout}
              className="text-muted-foreground hover:text-foreground"
            >
              Cerrar sesión
            </Button>
          </div>
        </motion.header>

        {/* Main content */}
        <main className="flex-1 flex items-center justify-center px-4 py-8">
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="w-full max-w-3xl mx-auto"
          >
            {/* Welcome section */}
            <motion.div variants={itemVariants} className="text-center mb-10">
              <StepIndicator currentStep={0} totalSteps={2} />
              <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-foreground mt-6 mb-3">
                Configuración inicial
              </h1>
              <p className="text-muted-foreground max-w-md mx-auto">
                Bienvenido,{' '}
                <span className="font-medium text-foreground">{session?.user?.email}</span>. Elige
                cómo quieres comenzar.
              </p>
            </motion.div>

            {/* Error alert */}
            <AnimatePresence>
              {error && (
                <motion.div variants={itemVariants} className="mb-6">
                  <ErrorAlert message={error} onDismiss={() => setError(null)} />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Option cards */}
            <motion.div variants={itemVariants} className="grid gap-6 md:grid-cols-2">
              {/* Create Organization Card */}
              <OptionCard
                title="Crear organización"
                description="Inicia un nuevo espacio de trabajo"
                icon={
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                    />
                  </svg>
                }
                isActive={activeCard === 'create'}
                onClick={() => setActiveCard(activeCard === 'create' ? 'none' : 'create')}
                accentColor="primary"
              >
                <div className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Label htmlFor="orgName" className="text-sm font-medium">
                      Nombre de la empresa
                    </Label>
                    <Input
                      id="orgName"
                      value={orgName}
                      onChange={(e) => {
                        setOrgName(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, orgName: undefined }));
                      }}
                      placeholder="Ej. Acme Corporation"
                      className="bg-background"
                      aria-invalid={!!fieldErrors.orgName}
                      aria-describedby={fieldErrors.orgName ? 'orgName-error' : undefined}
                    />
                    <FieldError message={fieldErrors.orgName} id="orgName-error" />
                  </div>
                  <Button
                    onClick={handleCreateOrganization}
                    disabled={isCreating || loadingState.logout || !orgName.trim()}
                    isLoading={isCreating}
                    className="w-full"
                  >
                    Crear y continuar
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    Serás el administrador de esta organización
                  </p>
                </div>
              </OptionCard>

              {/* Join Organization Card */}
              <OptionCard
                title="Unirse a organización"
                description="Usa un enlace o código de invitación"
                icon={
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
                    />
                  </svg>
                }
                isActive={activeCard === 'join'}
                onClick={() => setActiveCard(activeCard === 'join' ? 'none' : 'join')}
                accentColor="accent"
              >
                <div className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Label htmlFor="inviteToken" className="text-sm font-medium">
                      Enlace o código de invitación
                    </Label>
                    <Input
                      id="inviteToken"
                      value={inviteToken}
                      onChange={(e) => {
                        setInviteToken(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, inviteToken: undefined }));
                      }}
                      placeholder="Pega el enlace o código aquí"
                      className="bg-background"
                      aria-invalid={!!fieldErrors.inviteToken}
                      aria-describedby={fieldErrors.inviteToken ? 'inviteToken-error' : undefined}
                    />
                    <FieldError message={fieldErrors.inviteToken} id="inviteToken-error" />
                  </div>
                  <Button
                    onClick={handleAcceptInvitation}
                    disabled={isAccepting || loadingState.logout || !inviteToken.trim()}
                    isLoading={isAccepting}
                    variant="outline"
                    className="w-full"
                  >
                    Unirse al equipo
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    Solicita el enlace a un administrador
                  </p>
                </div>
              </OptionCard>
            </motion.div>

            {/* Help section */}
            <motion.div variants={itemVariants} className="mt-10 text-center">
              <p className="text-sm text-muted-foreground">
                ¿Necesitas ayuda?{' '}
                <button
                  type="button"
                  onClick={() => window.open('mailto:soporte@leaveboard.com', '_blank')}
                  className="text-primary hover:underline underline-offset-4"
                >
                  Contacta con soporte
                </button>
              </p>
            </motion.div>
          </motion.div>
        </main>

        {/* Footer */}
        <motion.footer
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="w-full px-6 py-6 lg:px-12"
        >
          <p className="text-center text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} Leaveboard. Todos los derechos reservados.
          </p>
        </motion.footer>
      </div>
    </div>
  );
};

export default OnboardingView;
