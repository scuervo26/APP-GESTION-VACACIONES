import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { Modal } from './ui/modal';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { cn } from '../lib/utils';
import { createInvitation, getInvitations, revokeInvitation } from '../lib/api/employees';
import type { Invitation, Role } from '../types';
import { logger } from '../logger';

interface DepartmentOption {
  id: string;
  name: string;
}

interface InviteEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  departments: DepartmentOption[];
  defaultDepartmentId?: string | null;
}

const invitationFormSchema = z.object({
  role: z.enum(['employee', 'manager', 'admin'], {
    error: () => ({ message: 'Selecciona un rol valido' }),
  }),
  department_id: z.string().optional(),
  email: z
    .string()
    .email('Introduce un email valido')
    .optional()
    .or(z.literal('')),
  expires_in_days: z
    .number()
    .int('Debe ser un numero entero')
    .min(1, 'Minimo 1 dia')
    .max(30, 'Maximo 30 dias'),
  can_invite: z.boolean(),
});

type InvitationFormData = z.infer<typeof invitationFormSchema>;
type FormErrors = Partial<Record<keyof InvitationFormData, string>>;

export function InviteEmployeeModal({
  isOpen,
  onClose,
  departments,
  defaultDepartmentId = null,
}: InviteEmployeeModalProps) {
  const [formState, setFormState] = useState({
    role: 'employee' as Role,
    department_id: '',
    email: '',
    expires_in_days: 7,
    can_invite: false,
  });
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingInvites, setIsLoadingInvites] = useState(false);
  const [isRevokingId, setIsRevokingId] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [invitations, setInvitations] = useState<Invitation[]>([]);

  const pendingInvitations = useMemo(
    () => invitations.filter((invite) => invite.status === 'pending'),
    [invitations]
  );

  const fetchInvitations = useCallback(async () => {
    setIsLoadingInvites(true);
    setListError(null);

    const { data, error } = await getInvitations();
    if (error) {
      setListError(error);
      setIsLoadingInvites(false);
      return;
    }

    setInvitations(data || []);
    setIsLoadingInvites(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    setFormState((prev) => ({
      ...prev,
      department_id: defaultDepartmentId || '',
      email: '',
    }));
    setFieldErrors({});
    setSubmitError(null);
    setInviteLink(null);
    setInviteToken(null);
    setShowAdvanced(false);
    fetchInvitations();
  }, [isOpen, defaultDepartmentId, fetchInvitations]);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const normalizedEmail = formState.email.trim();
    const result = invitationFormSchema.safeParse({
      role: formState.role,
      department_id: formState.department_id || undefined,
      email: normalizedEmail || undefined,
      expires_in_days: formState.expires_in_days,
      can_invite: formState.role === 'manager' ? formState.can_invite : false,
    });

    if (!result.success) {
      const errors: FormErrors = {};
      result.error.issues.forEach((issue) => {
        const field = issue.path[0] as keyof InvitationFormData;
        if (!errors[field]) {
          errors[field] = issue.message;
        }
      });
      setFieldErrors(errors);
      return;
    }

    setIsSubmitting(true);
    const { data, error: apiError } = await createInvitation({
      role: result.data.role,
      department_id: result.data.department_id || null,
      email: result.data.email || null,
      can_invite: result.data.can_invite,
      expires_in_days: result.data.expires_in_days,
    });

    if (apiError || !data) {
      setSubmitError(apiError || 'No se pudo crear la invitacion');
      setIsSubmitting(false);
      return;
    }

    const link = `${window.location.origin}/#/onboarding?invite=${data.invite_token}`;
    setInviteToken(data.invite_token);
    setInviteLink(link);
    setFormState((prev) => ({ ...prev, email: '' }));
    await fetchInvitations();
    setIsSubmitting(false);
  };

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch (err) {
      logger.warn('invites.copy_failed', { error: err });
    }
  };

  const handleRevoke = async (invitationId: string) => {
    setIsRevokingId(invitationId);
    const { error } = await revokeInvitation(invitationId);
    if (error) {
      setListError(error);
      setIsRevokingId(null);
      return;
    }

    await fetchInvitations();
    setIsRevokingId(null);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Invitar empleado"
      className="max-w-3xl max-h-[85vh] overflow-y-auto"
    >
      <div className="space-y-6">
        <form onSubmit={handleCreateInvite} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="inviteRole">Rol</Label>
              <select
                id="inviteRole"
                value={formState.role}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, role: e.target.value as Role }))
                }
                className={cn(
                  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
                  fieldErrors.role && 'border-destructive'
                )}
              >
                <option value="employee">Empleado</option>
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
              </select>
              {fieldErrors.role && (
                <p className="text-xs text-destructive">{fieldErrors.role}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="inviteDepartment">Departamento</Label>
              <select
                id="inviteDepartment"
                value={formState.department_id}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, department_id: e.target.value }))
                }
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              >
                <option value="">Sin departamento</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="inviteEmail">Email</Label>
              <Input
                id="inviteEmail"
                type="email"
                value={formState.email}
                onChange={(e) => {
                  setFormState((prev) => ({ ...prev, email: e.target.value }));
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }}
                className={cn(fieldErrors.email && 'border-destructive')}
                placeholder="persona@empresa.com"
              />
              {fieldErrors.email && (
                <p className="text-xs text-destructive">{fieldErrors.email}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAdvanced((prev) => !prev)}
            >
              {showAdvanced ? 'Ocultar opciones avanzadas' : 'Opciones avanzadas'}
            </Button>
            <div className="text-xs text-muted-foreground">
              El codigo se genera al crear la invitacion.
            </div>
          </div>

          {showAdvanced && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-md border border-border/60 p-4">
              <div className="space-y-2">
                <Label htmlFor="inviteExpires">Expira en (dias)</Label>
                <Input
                  id="inviteExpires"
                  type="number"
                  value={formState.expires_in_days}
                  min={1}
                  max={30}
                  onChange={(e) => {
                    const value = Number(e.target.value);
                    setFormState((prev) => ({ ...prev, expires_in_days: value }));
                    setFieldErrors((prev) => ({ ...prev, expires_in_days: undefined }));
                  }}
                  className={cn(fieldErrors.expires_in_days && 'border-destructive')}
                />
                {fieldErrors.expires_in_days && (
                  <p className="text-xs text-destructive">{fieldErrors.expires_in_days}</p>
                )}
              </div>

              {formState.role === 'manager' && (
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="inviteCanInvite"
                    checked={formState.can_invite}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, can_invite: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-border"
                  />
                  <Label htmlFor="inviteCanInvite" className="cursor-pointer">
                    Permitir enviar invitaciones
                  </Label>
                </div>
              )}
            </div>
          )}

          {submitError && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {submitError}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              {isSubmitting ? 'Creando...' : 'Crear invitacion'}
            </Button>
          </div>
        </form>

        {inviteLink && inviteToken && (
          <div className="rounded-md border border-border bg-muted/40 p-4 space-y-3">
            <div>
              <p className="text-sm font-medium">Codigo de invitacion</p>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-2">
                <code
                  data-testid="invite-token"
                  className="text-xs bg-background p-2 rounded border border-border flex-1 break-all"
                >
                  {inviteToken}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(inviteToken)}
                >
                  Copiar
                </Button>
              </div>
            </div>
            <div>
              <p className="text-sm font-medium">Enlace generado</p>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-2">
                <code
                  data-testid="invite-link"
                  className="text-xs bg-background p-2 rounded border border-border flex-1 break-all"
                >
                  {inviteLink}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(inviteLink)}
                >
                  Copiar
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="border-t border-border pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Invitaciones pendientes</h3>
            <Button type="button" variant="ghost" size="sm" onClick={fetchInvitations}>
              Actualizar
            </Button>
          </div>

          {listError && (
            <div className="rounded-md bg-destructive/10 p-3 text-xs text-destructive">
              {listError}
            </div>
          )}

          {isLoadingInvites ? (
            <p className="text-xs text-muted-foreground">Cargando invitaciones...</p>
          ) : pendingInvitations.length === 0 ? (
            <p className="text-xs text-muted-foreground">No hay invitaciones pendientes.</p>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-2">
              {pendingInvitations.map((invite) => (
                <div
                  key={invite.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-md border border-border/60 p-3"
                >
                  <div className="text-xs text-muted-foreground">
                    <div className="text-sm font-medium text-foreground">
                      {invite.email || 'Sin email'}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="capitalize">{invite.role}</span>
                      <span>•</span>
                      <span>{invite.department?.name || 'Sin departamento'}</span>
                      <span>•</span>
                      <span>
                        Expira {new Date(invite.expires_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleRevoke(invite.id)}
                    disabled={isRevokingId === invite.id}
                  >
                    {isRevokingId === invite.id ? 'Revocando...' : 'Revocar'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
