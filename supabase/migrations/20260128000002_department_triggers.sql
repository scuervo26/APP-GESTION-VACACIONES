-- =================================================================================================
-- DEPARTMENT TRIGGERS MIGRATION: 20260128000002_department_triggers.sql
-- Description: Triggers and functions for maintaining department hierarchy paths.
-- =================================================================================================

-- 1. HELPER: Convert UUID to ltree-safe label (replace hyphens with underscores)
CREATE OR REPLACE FUNCTION public.uuid_to_ltree_label(p_uuid UUID)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
    SELECT replace(p_uuid::text, '-', '_');
$$;

-- 2. HELPER: Convert ltree label back to UUID
CREATE OR REPLACE FUNCTION public.ltree_label_to_uuid(p_label TEXT)
RETURNS UUID
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
    SELECT replace(p_label, '_', '-')::uuid;
$$;

-- 3. TRIGGER FUNCTION: Maintain path and level on INSERT/UPDATE
CREATE OR REPLACE FUNCTION public.maintain_department_path()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_parent_path ltree;
    v_new_label TEXT;
BEGIN
    -- Convert UUID to ltree-safe label
    v_new_label := public.uuid_to_ltree_label(NEW.id);

    IF NEW.parent_id IS NULL THEN
        -- Root department: path is just its own ID
        NEW.path := v_new_label::ltree;
        NEW.level := 0;
    ELSE
        -- Validate parent exists and is in the same organization
        SELECT path INTO v_parent_path
        FROM public.departments
        WHERE id = NEW.parent_id
        AND organization_id = NEW.organization_id;

        IF v_parent_path IS NULL THEN
            RAISE EXCEPTION 'Parent department not found or not in the same organization';
        END IF;

        -- Prevent circular reference on UPDATE
        IF TG_OP = 'UPDATE' AND NEW.parent_id IS NOT NULL THEN
            -- Check if the new parent is a descendant of this department
            IF EXISTS (
                SELECT 1 FROM public.departments
                WHERE id = NEW.parent_id
                AND path <@ OLD.path
            ) THEN
                RAISE EXCEPTION 'Circular reference detected: cannot set a descendant as parent';
            END IF;
        END IF;

        -- Calculate new path from parent
        NEW.path := v_parent_path || v_new_label::ltree;
        NEW.level := nlevel(NEW.path) - 1;

        -- Enforce maximum hierarchy depth of 10 levels
        IF NEW.level > 9 THEN
            RAISE EXCEPTION 'Department hierarchy cannot exceed 10 levels';
        END IF;
    END IF;

    -- On UPDATE with path change, update all descendants
    IF TG_OP = 'UPDATE' AND OLD.path IS DISTINCT FROM NEW.path THEN
        UPDATE public.departments
        SET path = NEW.path || subpath(path, nlevel(OLD.path)),
            level = nlevel(NEW.path || subpath(path, nlevel(OLD.path))) - 1
        WHERE path <@ OLD.path
        AND id != NEW.id;
    END IF;

    RETURN NEW;
END;
$$;

-- 4. CREATE TRIGGER for path maintenance
DROP TRIGGER IF EXISTS departments_path_trigger ON public.departments;
CREATE TRIGGER departments_path_trigger
    BEFORE INSERT OR UPDATE OF parent_id ON public.departments
    FOR EACH ROW EXECUTE FUNCTION public.maintain_department_path();

-- 5. TRIGGER FUNCTION: Prevent deletion if department has employees
CREATE OR REPLACE FUNCTION public.prevent_department_deletion_with_employees()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Check for active employees in this department
    IF EXISTS (
        SELECT 1 FROM public.employees
        WHERE department_id = OLD.id
        AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Cannot delete department with active employees. Transfer or deactivate employees first.';
    END IF;

    -- Check for child departments
    IF EXISTS (
        SELECT 1 FROM public.departments
        WHERE parent_id = OLD.id
    ) THEN
        RAISE EXCEPTION 'Cannot delete department with child departments. Delete or move child departments first.';
    END IF;

    RETURN OLD;
END;
$$;

-- 6. CREATE TRIGGER for deletion protection
DROP TRIGGER IF EXISTS departments_prevent_deletion ON public.departments;
CREATE TRIGGER departments_prevent_deletion
    BEFORE DELETE ON public.departments
    FOR EACH ROW EXECUTE FUNCTION public.prevent_department_deletion_with_employees();
