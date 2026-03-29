-- =================================================================================================
-- FIX MIGRATION: 20260130000002_fix_organizations_fk.sql
-- Description: Fixes the foreign key constraint on organizations.created_by_user_id
-- The constraint should reference auth.users, not public.users
-- =================================================================================================

-- 1. Drop the existing foreign key constraint (it may have wrong name or reference)
ALTER TABLE public.organizations
    DROP CONSTRAINT IF EXISTS organizations_created_by_user_id_fkey;

-- 2. Drop any other potential FK constraint names
ALTER TABLE public.organizations
    DROP CONSTRAINT IF EXISTS fk_organizations_created_by_user_id;

-- 3. Make the column nullable (it should allow NULL for cases where user is deleted)
ALTER TABLE public.organizations
    ALTER COLUMN created_by_user_id DROP NOT NULL;

-- 4. Re-add the correct foreign key constraint referencing auth.users
ALTER TABLE public.organizations
    ADD CONSTRAINT organizations_created_by_user_id_fkey
    FOREIGN KEY (created_by_user_id)
    REFERENCES auth.users(id)
    ON DELETE SET NULL;

-- 5. Add comment
COMMENT ON COLUMN public.organizations.created_by_user_id IS 'Auth user ID who created the organization. References auth.users.';
