import type React from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader } from '../components/ui/card';
import { useAuth } from '../hooks/useAuth';
import {
  getEmployees,
  transferOrganizationOwnership,
  updateOrganizationName,
} from '../lib/api/employees';
import type { Employee } from '../types';

const OrganizationSettingsView: React.FC = () => {
  const { profile, organization, isOwner, refreshProfile } = useAuth();
  const [name, setName] = useState(organization?.name || '');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [newOwnerId, setNewOwnerId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fetchEmployees = useCallback(async () => {
    const { data, error: apiError } = await getEmployees({ isActive: true });
    if (apiError) {
      setError(apiError);
      return;
    }
    setEmployees(data || []);
  }, []);

  useEffect(() => {
    setName(organization?.name || '');
  }, [organization?.name]);

  useEffect(() => {
    if (isOwner) {
      fetchEmployees();
    }
  }, [isOwner, fetchEmployees]);

  const handleUpdateName = async () => {
    if (!organization) return;
    setIsSaving(true);
    setError(null);

    const { error: apiError } = await updateOrganizationName(organization.id, name.trim());
    if (apiError) {
      setError(apiError);
      setIsSaving(false);
      return;
    }

    await refreshProfile();
    setIsSaving(false);
  };

  const handleTransferOwnership = async () => {
    if (!newOwnerId) return;
    setIsSaving(true);
    setError(null);

    const { error: apiError } = await transferOrganizationOwnership(newOwnerId);
    if (apiError) {
      setError(apiError);
      setIsSaving(false);
      return;
    }

    await refreshProfile();
    setIsSaving(false);
  };

  if (!isOwner) {
    return (
      <Card>
        <CardContent>
          <p className="text-[12px] font-sans text-ink/70">
            Solo el propietario puede gestionar esta seccion.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Organización</h1>
        <p className="text-muted-foreground">Gestiona la información y la propiedad.</p>
      </div>

      {error && (
        <div className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
      )}

      <Card>
        <CardHeader className="border-b pb-4">
          <h2 className="text-lg font-semibold text-foreground">Nombre de la organización</h2>
        </CardHeader>
        <CardContent className="space-y-4 pt-6">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
          />
          <Button
            onClick={handleUpdateName}
            disabled={isSaving || !name.trim()}
            variant="default"
            isLoading={isSaving}
          >
            Guardar cambios
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b pb-4">
          <h2 className="text-lg font-semibold text-foreground">Transferir propiedad</h2>
        </CardHeader>
        <CardContent className="space-y-4 pt-6">
          <p className="text-sm text-muted-foreground">
            El nuevo propietario tendrá control total.
          </p>
          <select
            value={newOwnerId}
            onChange={(e) => setNewOwnerId(e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
          >
            <option value="">Selecciona un miembro</option>
            {employees
              .filter((emp) => emp.id !== profile?.id)
              .map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.role})
                </option>
              ))}
          </select>
          <Button
            onClick={handleTransferOwnership}
            disabled={isSaving || !newOwnerId}
            variant="secondary"
            isLoading={isSaving}
          >
            Transferir propiedad
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default OrganizationSettingsView;
