-- =================================================================================================
-- DEPARTMENT CANVAS POSITIONS MIGRATION: 20260130000001_department_canvas_positions.sql
-- Description: Adds canvas X/Y position columns for manual department positioning on org chart.
-- =================================================================================================

-- 1. ADD CANVAS POSITION COLUMNS
-- NULL means "use auto-calculated position" (default layout algorithm)
ALTER TABLE public.departments
    ADD COLUMN IF NOT EXISTS canvas_x REAL DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS canvas_y REAL DEFAULT NULL;

COMMENT ON COLUMN public.departments.canvas_x IS 'Manual X position on canvas. NULL = auto-calculate.';
COMMENT ON COLUMN public.departments.canvas_y IS 'Manual Y position on canvas. NULL = auto-calculate.';

-- =================================================================================================
-- POSITION UPDATE FUNCTIONS
-- =================================================================================================

-- 2. UPDATE CANVAS POSITION
CREATE OR REPLACE FUNCTION public.update_department_position(
    p_department_id UUID,
    p_canvas_x REAL,
    p_canvas_y REAL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
BEGIN
    -- Check permissions (only admin can reposition)
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only owners and admins can update department positions';
    END IF;

    -- Validate department exists in org
    IF NOT EXISTS (
        SELECT 1 FROM public.departments
        WHERE id = p_department_id
        AND organization_id = v_org_id
    ) THEN
        RAISE EXCEPTION 'Department not found in your organization';
    END IF;

    -- Update position
    UPDATE public.departments
    SET
        canvas_x = p_canvas_x,
        canvas_y = p_canvas_y,
        updated_at = NOW()
    WHERE id = p_department_id
    AND organization_id = v_org_id;

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_department_position(UUID, REAL, REAL) TO authenticated;

-- 3. RESET SINGLE DEPARTMENT POSITION (return to auto-layout)
CREATE OR REPLACE FUNCTION public.reset_department_position(p_department_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
BEGIN
    -- Check permissions
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only owners and admins can reset department positions';
    END IF;

    -- Reset position to NULL (auto-calculate)
    UPDATE public.departments
    SET
        canvas_x = NULL,
        canvas_y = NULL,
        updated_at = NOW()
    WHERE id = p_department_id
    AND organization_id = v_org_id;

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_department_position(UUID) TO authenticated;

-- 4. RESET ALL POSITIONS (bulk reset for organization)
CREATE OR REPLACE FUNCTION public.reset_all_department_positions()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
    v_count INT;
BEGIN
    -- Check permissions
    IF NOT public.jwt_is_admin() THEN
        RAISE EXCEPTION 'Only owners and admins can reset department positions';
    END IF;

    -- Reset all positions in org
    UPDATE public.departments
    SET
        canvas_x = NULL,
        canvas_y = NULL,
        updated_at = NOW()
    WHERE organization_id = v_org_id
    AND (canvas_x IS NOT NULL OR canvas_y IS NOT NULL);

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_all_department_positions() TO authenticated;

-- =================================================================================================
-- UPDATE EXISTING GET_DEPARTMENT_TREE TO INCLUDE POSITIONS
-- =================================================================================================

-- 5. DROP AND RECREATE get_department_tree with canvas positions
DROP FUNCTION IF EXISTS public.get_department_tree();

CREATE FUNCTION public.get_department_tree()
RETURNS TABLE (
    id UUID,
    name TEXT,
    description TEXT,
    parent_id UUID,
    path ltree,
    level INT,
    sort_order INT,
    employee_count BIGINT,
    active_employee_count BIGINT,
    has_children BOOLEAN,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    canvas_x REAL,
    canvas_y REAL
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org_id UUID := public.jwt_org_id();
BEGIN
    IF v_org_id IS NULL THEN
        RAISE EXCEPTION 'Organization not found for current user';
    END IF;

    RETURN QUERY
    SELECT
        d.id,
        d.name,
        d.description,
        d.parent_id,
        d.path,
        d.level,
        d.sort_order,
        COUNT(e.id) AS employee_count,
        COUNT(e.id) FILTER (WHERE e.is_active = true) AS active_employee_count,
        EXISTS (
            SELECT 1 FROM public.departments child
            WHERE child.parent_id = d.id
        ) AS has_children,
        d.created_at,
        d.updated_at,
        d.canvas_x,
        d.canvas_y
    FROM public.departments d
    LEFT JOIN public.employees e ON e.department_id = d.id
    WHERE d.organization_id = v_org_id
    GROUP BY d.id, d.name, d.description, d.parent_id, d.path, d.level,
             d.sort_order, d.created_at, d.updated_at, d.canvas_x, d.canvas_y
    ORDER BY d.path, d.sort_order, d.name;
END;
$$;
