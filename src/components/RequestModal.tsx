import React, { useState, useEffect } from 'react';
import { z } from 'zod';
import { RequestType, VacationRequest } from '../types';
import { TYPE_LABELS } from '../constants';
import { Modal } from './ui/modal';
import { Button } from './ui/button';

// ============================================================================
// VALIDATION SCHEMA
// ============================================================================

const requestFormSchema = z.object({
    startDate: z
        .string()
        .min(1, 'La fecha de inicio es obligatoria')
        .refine(val => !isNaN(Date.parse(val)), 'Fecha inválida'),
    endDate: z
        .string()
        .min(1, 'La fecha de fin es obligatoria')
        .refine(val => !isNaN(Date.parse(val)), 'Fecha inválida'),
    type: z.enum(['paid', 'unpaid', 'sick', 'personal'], {
        error: () => ({ message: 'Selecciona un tipo válido' }),
    }),
    reason: z
        .string()
        .max(500, 'El motivo no puede superar 500 caracteres')
        .optional(),
}).refine(
    data => new Date(data.endDate) >= new Date(data.startDate),
    { message: 'La fecha de fin debe ser posterior o igual a la de inicio', path: ['endDate'] }
);

type RequestFormData = z.infer<typeof requestFormSchema>;
type FormErrors = Partial<Record<keyof RequestFormData, string>>;

// ============================================================================
// COMPONENT
// ============================================================================

interface RequestModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit?: (data: { startDate: string, endDate: string, type: RequestType, reason: string }) => void;
    onSubmitEdit?: (request: VacationRequest) => void;
    requestToEdit?: VacationRequest | null;
    availableDays?: number;
}

const RequestModal: React.FC<RequestModalProps> = ({ isOpen, onClose, onSubmit, onSubmitEdit, requestToEdit, availableDays }) => {
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [type, setType] = useState<RequestType>('paid');
    const [reason, setReason] = useState('');
    const [errors, setErrors] = useState<FormErrors>({});

    const today = new Date().toISOString().split('T')[0];
    const isEditMode = !!requestToEdit;

    useEffect(() => {
        if (isEditMode && requestToEdit) {
            setStartDate(requestToEdit.start_date);
            setEndDate(requestToEdit.end_date);
            setType(requestToEdit.type);
            setReason(requestToEdit.reason || '');
        } else {
            setStartDate('');
            setEndDate('');
            setType('paid');
            setReason('');
        }
        setErrors({});
    }, [requestToEdit, isEditMode, isOpen]);


    const calculateDays = (start: string, end: string): number => {
        if (!start || !end) return 0;
        const startDateObj = new Date(start);
        const endDateObj = new Date(end);
        if (startDateObj > endDateObj) return 0;

        // Simple diff + 1 (Calendar days, not business days for now, as per DB logic)
        // If complex logic needed, use a util.
        const diffTime = Math.abs(endDateObj.getTime() - startDateObj.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
        return diffDays;
    };

    const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newStartDate = e.target.value;
        setStartDate(newStartDate);
        if (endDate && newStartDate > endDate) {
            setEndDate(newStartDate);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setErrors({});

        // Validate with Zod
        const result = requestFormSchema.safeParse({ startDate, endDate, type, reason });

        if (!result.success) {
            const fieldErrors: FormErrors = {};
            result.error.issues.forEach(err => {
                const field = err.path[0] as keyof RequestFormData;
                if (!fieldErrors[field]) {
                    fieldErrors[field] = err.message;
                }
            });
            setErrors(fieldErrors);
            return;
        }

        // Additional business rule: check available days
        const days = calculateDays(startDate, endDate);
        if (!isEditMode && availableDays !== undefined && type === 'paid' && days > availableDays) {
            setErrors({ startDate: `No puedes solicitar ${days} días. Solo tienes ${availableDays} días disponibles.` });
            return;
        }

        if (isEditMode && onSubmitEdit && requestToEdit) {
            // Not implemented in this phase
        } else if (onSubmit) {
            onSubmit({
                startDate,
                endDate,
                type,
                reason: reason || ''
            });
        }

        onClose();
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEditMode ? 'Editar Solicitud' : 'Nueva Solicitud'}
        >
            <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                        <label htmlFor="startDate" className="block mb-2 text-sm font-medium text-foreground">Fecha de Inicio</label>
                        <input
                            type="date"
                            id="startDate"
                            value={startDate}
                            onChange={handleStartDateChange}
                            required
                            min={isEditMode ? undefined : today}
                            aria-invalid={!!errors.startDate}
                            aria-describedby={errors.startDate ? 'startDate-error' : undefined}
                            className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${errors.startDate ? 'border-destructive focus-visible:ring-destructive' : ''}`}
                        />
                        {errors.startDate && (
                            <p id="startDate-error" className="mt-1 text-xs text-destructive">{errors.startDate}</p>
                        )}
                    </div>
                    <div>
                        <label htmlFor="endDate" className="block mb-2 text-sm font-medium text-foreground">Fecha de Fin</label>
                        <input
                            type="date"
                            id="endDate"
                            value={endDate}
                            onChange={e => setEndDate(e.target.value)}
                            required
                            min={startDate || today}
                            aria-invalid={!!errors.endDate}
                            aria-describedby={errors.endDate ? 'endDate-error' : undefined}
                            className={`flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${errors.endDate ? 'border-destructive focus-visible:ring-destructive' : ''}`}
                        />
                        {errors.endDate && (
                            <p id="endDate-error" className="mt-1 text-xs text-destructive">{errors.endDate}</p>
                        )}
                    </div>
                </div>

                <div className="p-4 bg-primary/10 rounded-md border border-primary/20">
                    <p className="text-sm text-foreground flex items-center">
                        <span className="font-medium mr-2">Días totales:</span>
                        <span className="text-lg font-bold text-primary">{calculateDays(startDate, endDate)}</span>
                    </p>
                </div>

                <div>
                    <label htmlFor="type" className="block mb-2 text-sm font-medium text-foreground">Tipo de Ausencia</label>
                    <select
                        id="type"
                        value={type}
                        onChange={e => setType(e.target.value as RequestType)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                        {Object.entries(TYPE_LABELS).map(([key, label]) => (
                            <option key={key} value={key}>{label}</option>
                        ))}
                    </select>
                </div>

                <div>
                    <label htmlFor="reason" className="block mb-2 text-sm font-medium text-foreground">
                        Motivo <span className="text-muted-foreground font-normal">(opcional)</span>
                    </label>
                    <textarea
                        id="reason"
                        rows={3}
                        value={reason}
                        onChange={e => setReason(e.target.value)}
                        maxLength={500}
                        aria-invalid={!!errors.reason}
                        aria-describedby={errors.reason ? 'reason-error' : 'reason-hint'}
                        className={`flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 resize-none ${errors.reason ? 'border-destructive focus-visible:ring-destructive' : ''}`}
                        placeholder="Explicación breve..."
                    ></textarea>
                    {errors.reason ? (
                        <p id="reason-error" className="mt-1 text-xs text-destructive">{errors.reason}</p>
                    ) : (
                        <p id="reason-hint" className="mt-1 text-xs text-muted-foreground">{reason.length}/500</p>
                    )}
                </div>

                <div className="flex justify-end space-x-3 pt-2">
                    <Button type="button" variant="ghost" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button type="submit" variant="default">
                        {isEditMode ? 'Guardar Cambios' : 'Enviar Solicitud'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
};

export default RequestModal;
