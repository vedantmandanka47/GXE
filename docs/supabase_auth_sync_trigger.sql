-- ==============================================================================
-- Supabase Auth -> PostgreSQL app_users Automated Sync Trigger
-- ==============================================================================
-- This trigger automatically synchronizes new signups from auth.users (Supabase Auth)
-- into public.app_users (Prisma application table) with default role 'USER'.
--
-- How to apply: Run this script directly in the Supabase SQL Editor.
-- ==============================================================================

-- 1. Create the synchronization function with SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_email text;
  assigned_role public."AppRole";
BEGIN
  user_email := LOWER(TRIM(COALESCE(NEW.email, '')));
  
  -- Determine initial role: Check user metadata if specified by backend admin API
  IF NEW.raw_user_meta_data->>'role' = 'ADMIN' THEN
    assigned_role := 'ADMIN'::public."AppRole";
  ELSE
    assigned_role := 'USER'::public."AppRole";
  END IF;

  -- Insert or update application user profile
  INSERT INTO public.app_users (
    id,
    "supabaseUserId",
    email,
    role,
    status,
    "emailVerifiedAt",
    "createdAt",
    "updatedAt"
  )
  VALUES (
    gen_random_uuid()::text,
    NEW.id::text,
    user_email,
    assigned_role,
    'ACTIVE'::public."UserStatus",
    NEW.email_confirmed_at,
    NOW(),
    NOW()
  )
  ON CONFLICT ("supabaseUserId") DO UPDATE
  SET
    email = EXCLUDED.email,
    "emailVerifiedAt" = EXCLUDED."emailVerifiedAt",
    "updatedAt" = NOW();

  RETURN NEW;
END;
$$;

-- 2. Bind trigger to auth.users table
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- 3. Optional: Sync email confirmation changes
CREATE OR REPLACE FUNCTION public.handle_auth_user_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email_confirmed_at IS DISTINCT FROM OLD.email_confirmed_at THEN
    UPDATE public.app_users
    SET
      "emailVerifiedAt" = NEW.email_confirmed_at,
      "updatedAt" = NOW()
    WHERE "supabaseUserId" = NEW.id::text;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_updated ON auth.users;

CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_auth_user_updated();
