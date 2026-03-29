-- =================================================================================================
-- DEPARTMENT HIERARCHY MIGRATION: 20260128000001_department_hierarchy.sql
-- Description: Adds hierarchical structure to departments using materialized path pattern (ltree).
-- =================================================================================================

-- 1. ENABLE LTREE EXTENSION (built into PostgreSQL)
CREATE EXTENSION IF NOT EXISTS ltree;

-- 2. ADD HIERARCHY COLUMNS TO DEPARTMENTS (only if they don't exist)
-- Note: organization_id may already exist from a previous migration
ALTER TABLE public.departments
    ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.departments(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS path ltree,
    ADD COLUMN IF NOT EXISTS level INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.departments.parent_id IS 'Parent department ID for hierarchy. NULL means root department.';
COMMENT ON COLUMN public.departments.path IS 'Materialized path using ltree for efficient tree queries.';
COMMENT ON COLUMN public.departments.level IS 'Depth level in hierarchy (0 = root).';
COMMENT ON COLUMN public.departments.sort_order IS 'Display order among siblings.';

-- 3. INDEXES FOR TREE TRAVERSAL (use IF NOT EXISTS)
CREATE INDEX IF NOT EXISTS idx_departments_parent_id ON public.departments(parent_id);
CREATE INDEX IF NOT EXISTS idx_departments_path ON public.departments USING gist(path);
CREATE INDEX IF NOT EXISTS idx_departments_org_level ON public.departments(organization_id, level);
CREATE INDEX IF NOT EXISTS idx_departments_org_parent ON public.departments(organization_id, parent_id);

-- 4. DROP OLD UNIQUE CONSTRAINT AND ADD NEW ONE
-- Department names must be unique within the same parent (or among roots) in an organization
ALTER TABLE public.departments DROP CONSTRAINT IF EXISTS departments_name_key;
ALTER TABLE public.departments DROP CONSTRAINT IF EXISTS departments_org_parent_name_key;
ALTER TABLE public.departments
    ADD CONSTRAINT departments_org_parent_name_key
    UNIQUE NULLS NOT DISTINCT (organization_id, parent_id, name);

-- 5. MIGRATE EXISTING DATA: Set path for existing departments (root level)
-- This sets path for any departments that already exist
UPDATE public.departments
SET path = replace(id::text, '-', '_')::ltree,
    level = 0
WHERE path IS NULL;

-- 6. CONSTRAINT: path cannot be NULL after migration
ALTER TABLE public.departments ALTER COLUMN path SET NOT NULL;
