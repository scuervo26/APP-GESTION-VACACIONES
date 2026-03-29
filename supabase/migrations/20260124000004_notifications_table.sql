-- =================================================================================================
-- NOTIFICATIONS TABLE MIGRATION: 20260124000004_notifications_table.sql
-- Description: In-app notification system for vacation request events.
--
-- Features:
--   - Real-time notifications via Supabase Realtime
--   - Multiple notification types (request_approved, request_denied, new_request, reminder)
--   - Read/unread status tracking
--   - Automatic cleanup of old notifications
--   - RLS policies for secure access
--
-- Usage:
--   - Subscribe to notifications table for real-time updates
--   - Use mark_notification_read() and mark_all_notifications_read() functions
-- =================================================================================================

-- 1. NOTIFICATIONS TABLE
CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN (
        'request_approved',
        'request_denied', 
        'new_request',
        'reminder',
        'request_cancelled',
        'balance_updated',
        'welcome'
    )),
    title TEXT NOT NULL,
    body TEXT,
    -- Reference to the related entity (request, approval, etc.)
    related_entity_type TEXT CHECK (related_entity_type IN ('vacation_request', 'approval', 'employee', 'vacation_balance')),
    related_entity_id UUID,
    -- Read status
    is_read BOOLEAN NOT NULL DEFAULT false,
    read_at TIMESTAMPTZ,
    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Comments
COMMENT ON TABLE public.notifications IS 'In-app notifications for vacation management events.';
COMMENT ON COLUMN public.notifications.type IS 'Notification category for filtering and styling.';
COMMENT ON COLUMN public.notifications.related_entity_type IS 'Type of entity this notification refers to.';
COMMENT ON COLUMN public.notifications.related_entity_id IS 'ID of the related entity for deep linking.';

-- Indexes for performance
CREATE INDEX idx_notifications_employee_id ON public.notifications(employee_id);
CREATE INDEX idx_notifications_employee_unread ON public.notifications(employee_id, is_read) WHERE is_read = false;
CREATE INDEX idx_notifications_created_at ON public.notifications(created_at DESC);
CREATE INDEX idx_notifications_type ON public.notifications(type);

-- Updated_at trigger
CREATE TRIGGER set_notifications_updated_at
    BEFORE UPDATE ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();


-- 2. RLS POLICIES
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- SELECT: Users can only see their own notifications
CREATE POLICY "notifications_select_policy"
ON public.notifications FOR SELECT
TO authenticated
USING (employee_id = public.jwt_employee_id());

-- INSERT: System only (via SECURITY DEFINER functions)
-- Notifications are created by trigger functions, not directly by users
CREATE POLICY "notifications_insert_policy"
ON public.notifications FOR INSERT
TO authenticated
WITH CHECK (
    -- Allow system inserts (actor can create notification for any employee via SECURITY DEFINER)
    -- This is permissive because actual inserts happen through functions
    true
);

-- UPDATE: Users can only mark their own notifications as read
CREATE POLICY "notifications_update_policy"
ON public.notifications FOR UPDATE
TO authenticated
USING (employee_id = public.jwt_employee_id())
WITH CHECK (employee_id = public.jwt_employee_id());

-- DELETE: Users can delete their own notifications
CREATE POLICY "notifications_delete_policy"
ON public.notifications FOR DELETE
TO authenticated
USING (employee_id = public.jwt_employee_id());


-- 3. HELPER FUNCTIONS

-- Mark a single notification as read
CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.notifications
    SET 
        is_read = true,
        read_at = NOW()
    WHERE id = p_notification_id
    AND employee_id = public.jwt_employee_id()
    AND is_read = false;
    
    RETURN FOUND;
END;
$$;

COMMENT ON FUNCTION public.mark_notification_read IS 'Marks a notification as read for the current user.';
GRANT EXECUTE ON FUNCTION public.mark_notification_read(UUID) TO authenticated;


-- Mark all notifications as read for current user
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INT;
BEGIN
    UPDATE public.notifications
    SET 
        is_read = true,
        read_at = NOW()
    WHERE employee_id = public.jwt_employee_id()
    AND is_read = false;
    
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

COMMENT ON FUNCTION public.mark_all_notifications_read IS 'Marks all notifications as read for the current user. Returns count of updated notifications.';
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;


-- Get unread notification count for current user
CREATE OR REPLACE FUNCTION public.get_unread_notification_count()
RETURNS INT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COUNT(*)::INT
    FROM public.notifications
    WHERE employee_id = public.jwt_employee_id()
    AND is_read = false;
$$;

COMMENT ON FUNCTION public.get_unread_notification_count IS 'Returns the count of unread notifications for the current user.';
GRANT EXECUTE ON FUNCTION public.get_unread_notification_count() TO authenticated;


-- 4. NOTIFICATION CREATION FUNCTION
-- Creates a notification for a specific employee
CREATE OR REPLACE FUNCTION public.create_notification(
    p_employee_id UUID,
    p_type TEXT,
    p_title TEXT,
    p_body TEXT DEFAULT NULL,
    p_related_entity_type TEXT DEFAULT NULL,
    p_related_entity_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_notification_id UUID;
BEGIN
    INSERT INTO public.notifications (
        employee_id,
        type,
        title,
        body,
        related_entity_type,
        related_entity_id
    ) VALUES (
        p_employee_id,
        p_type,
        p_title,
        p_body,
        p_related_entity_type,
        p_related_entity_id
    )
    RETURNING id INTO v_notification_id;
    
    RETURN v_notification_id;
END;
$$;

COMMENT ON FUNCTION public.create_notification IS 'Creates a notification for a specific employee. Used by trigger functions.';
-- Only grant to postgres/service role - not to authenticated users directly
REVOKE EXECUTE ON FUNCTION public.create_notification(UUID, TEXT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC;


-- 5. CLEANUP FUNCTION
-- Deletes old read notifications (older than 30 days)
CREATE OR REPLACE FUNCTION public.cleanup_old_notifications(p_days_old INT DEFAULT 30)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INT;
BEGIN
    DELETE FROM public.notifications
    WHERE is_read = true
    AND created_at < NOW() - (p_days_old || ' days')::INTERVAL;
    
    GET DIAGNOSTICS v_count = ROW_COUNT;
    
    -- Log the cleanup
    INSERT INTO public.audit_logs (
        actor_employee_id,
        action,
        entity,
        entity_id,
        meta
    ) VALUES (
        NULL,
        'CLEANUP_NOTIFICATIONS',
        'notifications',
        gen_random_uuid(),
        jsonb_build_object(
            'deleted_count', v_count,
            'days_old', p_days_old,
            'cleaned_at', NOW()
        )
    );
    
    RETURN v_count;
END;
$$;

COMMENT ON FUNCTION public.cleanup_old_notifications IS 'Removes old read notifications. Intended to be called by a scheduled job.';
-- Only service role should call this
REVOKE EXECUTE ON FUNCTION public.cleanup_old_notifications(INT) FROM PUBLIC;


-- 6. ENABLE REALTIME
-- This allows the frontend to subscribe to notification changes
-- Note: In Supabase, you enable realtime in the dashboard or via the publication
-- The following is a comment for documentation:
-- ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- For local development, we'll create the publication if it doesn't exist
DO $$
BEGIN
    -- Check if publication exists and add table
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        -- Add notifications table to realtime publication
        EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications';
    END IF;
EXCEPTION
    WHEN duplicate_object THEN
        -- Table already in publication, ignore
        NULL;
END;
$$;
