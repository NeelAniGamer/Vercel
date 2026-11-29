-- Migration: 20261129_koraqr_full_platform.sql
-- Description: Full KoraQR platform parity (free forever): workspaces & collaborators,
-- folders, cloud templates, custom domains, API keys, pixels, scan city/language,
-- granular event tracking, scan counter reset, and qr-media storage bucket.

BEGIN;

-- 1. WORKSPACES & COLLABORATORS
CREATE TABLE IF NOT EXISTS public.qr_workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Team Workspace',
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.qr_workspace_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.qr_workspaces(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
  status text NOT NULL DEFAULT 'invited' CHECK (status IN ('active', 'invited')),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, email)
);

CREATE INDEX IF NOT EXISTS idx_qr_workspace_members_user_id ON public.qr_workspace_members(user_id);
CREATE INDEX IF NOT EXISTS idx_qr_workspace_members_email ON public.qr_workspace_members(LOWER(email));

CREATE OR REPLACE FUNCTION public.has_qr_workspace_role(p_workspace_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_workspace_id IS NULL THEN false
    WHEN public.is_admin() THEN true
    ELSE EXISTS (
      SELECT 1
      FROM public.qr_workspaces w
      WHERE w.id = p_workspace_id
        AND w.owner_id = (SELECT auth.uid())
        AND 'owner' = ANY(p_roles)
    ) OR EXISTS (
      SELECT 1
      FROM public.qr_workspace_members m
      WHERE m.workspace_id = p_workspace_id
        AND m.status = 'active'
        AND m.role = ANY(p_roles)
        AND (
          m.user_id = (SELECT auth.uid())
          OR LOWER(m.email) = LOWER(COALESCE((SELECT auth.jwt() ->> 'email'), ''))
        )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.accept_qr_workspace_invites()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_email text := LOWER(COALESCE((SELECT auth.jwt() ->> 'email'), ''));
  v_updated integer := 0;
BEGIN
  IF v_uid IS NULL OR v_email = '' THEN
    RETURN 0;
  END IF;

  UPDATE public.qr_workspace_members
     SET user_id = v_uid,
         status = 'active'
   WHERE LOWER(email) = v_email
     AND (user_id IS NULL OR status = 'invited');

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_qr_workspace_invites() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_qr_workspace_invites() TO authenticated, service_role;

-- 2. FOLDERS
CREATE TABLE IF NOT EXISTS public.qr_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid REFERENCES public.qr_workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#22544C',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_qr_folders_user_id ON public.qr_folders(user_id);
CREATE INDEX IF NOT EXISTS idx_qr_folders_workspace_id ON public.qr_folders(workspace_id);

-- 3. CLOUD TEMPLATES
CREATE TABLE IF NOT EXISTS public.qr_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid REFERENCES public.qr_workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  qr_type text DEFAULT 'url',
  design_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_qr_templates_user_id ON public.qr_templates(user_id);

-- 4. CUSTOM DOMAINS
CREATE TABLE IF NOT EXISTS public.qr_custom_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid REFERENCES public.qr_workspaces(id) ON DELETE CASCADE,
  domain text NOT NULL UNIQUE,
  cname_target text NOT NULL DEFAULT 'cname.vercel-dns.com',
  verification_token text NOT NULL DEFAULT encode(gen_random_bytes(12), 'hex'),
  verified boolean NOT NULL DEFAULT false,
  ssl_status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_qr_custom_domains_user_id ON public.qr_custom_domains(user_id);

-- 5. API KEYS (REST API)
CREATE TABLE IF NOT EXISTS public.qr_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid REFERENCES public.qr_workspaces(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Default API Key',
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_qr_api_keys_user_id ON public.qr_api_keys(user_id);

-- 6. ALTER QR_CODES & QR_SCANS
ALTER TABLE public.qr_codes
  ADD COLUMN IF NOT EXISTS folder_id uuid REFERENCES public.qr_folders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS workspace_id uuid REFERENCES public.qr_workspaces(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS custom_domain_id uuid REFERENCES public.qr_custom_domains(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS pixel_config jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_paused boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS unique_scans_count integer DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_qr_codes_folder_id ON public.qr_codes(folder_id);
CREATE INDEX IF NOT EXISTS idx_qr_codes_workspace_id ON public.qr_codes(workspace_id);

ALTER TABLE public.qr_scans
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS language text;

-- 7. GRANULAR INTERACTION EVENTS
CREATE TABLE IF NOT EXISTS public.qr_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_id uuid REFERENCES public.qr_codes(id) ON DELETE CASCADE,
  short_code text,
  event_name text NOT NULL,
  event_value text,
  visitor_hash text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_qr_events_qr_id ON public.qr_events(qr_id);
CREATE INDEX IF NOT EXISTS idx_qr_events_short_code ON public.qr_events(short_code);
CREATE INDEX IF NOT EXISTS idx_qr_events_created_at ON public.qr_events(created_at DESC);

-- 8. ENABLE RLS & POLICIES
ALTER TABLE public.qr_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_custom_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_events ENABLE ROW LEVEL SECURITY;

-- Workspaces
DROP POLICY IF EXISTS "Workspace members can view workspaces" ON public.qr_workspaces;
DROP POLICY IF EXISTS "Users can create workspaces" ON public.qr_workspaces;
DROP POLICY IF EXISTS "Workspace owners can update workspaces" ON public.qr_workspaces;
DROP POLICY IF EXISTS "Workspace owners can delete workspaces" ON public.qr_workspaces;

CREATE POLICY "Workspace members can view workspaces" ON public.qr_workspaces
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()) OR public.has_qr_workspace_role(id, ARRAY['owner','admin','editor','viewer']));

CREATE POLICY "Users can create workspaces" ON public.qr_workspaces
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY "Workspace owners can update workspaces" ON public.qr_workspaces
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()) OR public.has_qr_workspace_role(id, ARRAY['owner','admin']))
  WITH CHECK (owner_id = (SELECT auth.uid()) OR public.has_qr_workspace_role(id, ARRAY['owner','admin']));

CREATE POLICY "Workspace owners can delete workspaces" ON public.qr_workspaces
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()) OR public.is_admin());

-- Workspace members
DROP POLICY IF EXISTS "Members can view workspace roster" ON public.qr_workspace_members;
DROP POLICY IF EXISTS "Admins can invite workspace members" ON public.qr_workspace_members;
DROP POLICY IF EXISTS "Admins can update workspace members" ON public.qr_workspace_members;
DROP POLICY IF EXISTS "Admins or self can remove workspace members" ON public.qr_workspace_members;

CREATE POLICY "Members can view workspace roster" ON public.qr_workspace_members
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR LOWER(email) = LOWER(COALESCE((SELECT auth.jwt() ->> 'email'), ''))
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor','viewer'])
  );

CREATE POLICY "Admins can invite workspace members" ON public.qr_workspace_members
  FOR INSERT TO authenticated
  WITH CHECK (public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin']));

CREATE POLICY "Admins can update workspace members" ON public.qr_workspace_members
  FOR UPDATE TO authenticated
  USING (public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin']))
  WITH CHECK (public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin']));

CREATE POLICY "Admins or self can remove workspace members" ON public.qr_workspace_members
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin'])
  );

-- Folders
DROP POLICY IF EXISTS "Users and collaborators can view folders" ON public.qr_folders;
DROP POLICY IF EXISTS "Users and collaborators can manage folders" ON public.qr_folders;

CREATE POLICY "Users and collaborators can view folders" ON public.qr_folders
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor','viewer'])
    OR public.is_admin()
  );

CREATE POLICY "Users and collaborators can manage folders" ON public.qr_folders
  FOR ALL TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor'])
    OR public.is_admin()
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor'])
    OR public.is_admin()
  );

-- Templates
DROP POLICY IF EXISTS "Users can view templates" ON public.qr_templates;
DROP POLICY IF EXISTS "Users can manage own templates" ON public.qr_templates;

CREATE POLICY "Users can view templates" ON public.qr_templates
  FOR SELECT TO authenticated
  USING (
    is_public = true
    OR user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor','viewer'])
    OR public.is_admin()
  );

CREATE POLICY "Users can manage own templates" ON public.qr_templates
  FOR ALL TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor'])
    OR public.is_admin()
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor'])
    OR public.is_admin()
  );

-- Custom domains
DROP POLICY IF EXISTS "Users can view own custom domains" ON public.qr_custom_domains;
DROP POLICY IF EXISTS "Users can manage own custom domains" ON public.qr_custom_domains;

CREATE POLICY "Users can view own custom domains" ON public.qr_custom_domains
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor','viewer'])
    OR public.is_admin()
  );

CREATE POLICY "Users can manage own custom domains" ON public.qr_custom_domains
  FOR ALL TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin'])
    OR public.is_admin()
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin'])
    OR public.is_admin()
  );

-- API Keys
DROP POLICY IF EXISTS "Users can manage own api keys" ON public.qr_api_keys;
CREATE POLICY "Users can manage own api keys" ON public.qr_api_keys
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin())
  WITH CHECK (user_id = (SELECT auth.uid()) OR public.is_admin());

-- Update QR_CODES, QR_SCANS, QR_EVENTS policies for workspace collaboration
DROP POLICY IF EXISTS "Users can view their own QR codes" ON public.qr_codes;
DROP POLICY IF EXISTS "Users can create their own QR codes" ON public.qr_codes;
DROP POLICY IF EXISTS "Users can update their own QR codes" ON public.qr_codes;
DROP POLICY IF EXISTS "Users can delete their own QR codes" ON public.qr_codes;

CREATE POLICY "Users can view their own QR codes" ON public.qr_codes
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor','viewer'])
    OR public.is_admin()
  );

CREATE POLICY "Users can create their own QR codes" ON public.qr_codes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor'])
    OR public.is_admin()
  );

CREATE POLICY "Users can update their own QR codes" ON public.qr_codes
  FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor'])
    OR public.is_admin()
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin','editor'])
    OR public.is_admin()
  );

CREATE POLICY "Users can delete their own QR codes" ON public.qr_codes
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(workspace_id, ARRAY['owner','admin'])
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "QR owners and admins can view scans" ON public.qr_scans;
CREATE POLICY "QR owners and admins can view scans" ON public.qr_scans
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.qr_codes q
      WHERE (q.id = qr_scans.qr_id OR q.short_code = qr_scans.short_code)
        AND (
          q.user_id = (SELECT auth.uid())
          OR public.has_qr_workspace_role(q.workspace_id, ARRAY['owner','admin','editor','viewer'])
        )
    )
  );

DROP POLICY IF EXISTS "QR owners and admins can view events" ON public.qr_events;
CREATE POLICY "QR owners and admins can view events" ON public.qr_events
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.qr_codes q
      WHERE (q.id = qr_events.qr_id OR q.short_code = qr_events.short_code)
        AND (
          q.user_id = (SELECT auth.uid())
          OR public.has_qr_workspace_role(q.workspace_id, ARRAY['owner','admin','editor','viewer'])
        )
    )
  );

-- 9. UPDATED & NEW RPCs
CREATE OR REPLACE FUNCTION public.lookup_dynamic_qr(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_rec record;
  v_count integer;
BEGIN
  IF p_code IS NULL OR btrim(p_code) = '' OR length(p_code) > 128 THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT id, short_code, title, qr_type, destination_url, is_dynamic, is_paused,
         pixel_config,
         (password_hash IS NOT NULL AND password_hash <> '') AS is_password_protected,
         (expires_at IS NOT NULL AND expires_at <= now()) AS is_expired,
         COALESCE(scans_count, 0) AS scans_count,
         COALESCE(unique_scans_count, 0) AS unique_scans_count
    INTO v_rec
    FROM public.qr_codes
   WHERE short_code = p_code OR id::text = p_code
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF NOT v_rec.is_expired AND NOT COALESCE(v_rec.is_paused, false) THEN
    UPDATE public.qr_codes
       SET scans_count = COALESCE(scans_count, 0) + 1
     WHERE id = v_rec.id
    RETURNING scans_count INTO v_count;
  ELSE
    v_count := v_rec.scans_count;
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'id', v_rec.id,
    'short_code', v_rec.short_code,
    'title', v_rec.title,
    'type', v_rec.qr_type,
    'destination_url', v_rec.destination_url,
    'is_dynamic', v_rec.is_dynamic,
    'is_paused', COALESCE(v_rec.is_paused, false),
    'pixel_config', COALESCE(v_rec.pixel_config, '{}'::jsonb),
    'is_password_protected', v_rec.is_password_protected,
    'is_expired', v_rec.is_expired,
    'scans_count', v_count,
    'unique_scans_count', v_rec.unique_scans_count
  );
END;
$function$;

DROP FUNCTION IF EXISTS public.record_qr_scan(text, text, text, text, text, text, text, text);

CREATE OR REPLACE FUNCTION public.record_qr_scan(
  p_code text,
  p_user_agent text DEFAULT NULL,
  p_ip_hash text DEFAULT NULL,
  p_device_type text DEFAULT NULL,
  p_browser text DEFAULT NULL,
  p_os text DEFAULT NULL,
  p_referer text DEFAULT NULL,
  p_country text DEFAULT NULL,
  p_city text DEFAULT NULL,
  p_language text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_qr_id uuid;
  v_expires_at timestamptz;
  v_paused boolean;
  v_ip text := left(coalesce(p_ip_hash, ''), 128);
  v_seen boolean := false;
BEGIN
  IF p_code IS NULL OR btrim(p_code) = '' OR length(p_code) > 128 THEN
    RETURN false;
  END IF;

  SELECT id, expires_at, COALESCE(is_paused, false)
    INTO v_qr_id, v_expires_at, v_paused
    FROM public.qr_codes
   WHERE short_code = p_code OR id::text = p_code;

  IF NOT FOUND OR v_paused OR (v_expires_at IS NOT NULL AND v_expires_at <= now()) THEN
    RETURN false;
  END IF;

  IF v_ip <> '' THEN
    SELECT EXISTS(
      SELECT 1 FROM public.qr_scans
      WHERE qr_id = v_qr_id AND ip_hash = v_ip
    ) INTO v_seen;
  END IF;

  INSERT INTO public.qr_scans (
    qr_id, short_code, user_agent, ip_hash, device_type, browser, os,
    referer, country, city, language, scanned_at
  ) VALUES (
    v_qr_id,
    left(btrim(p_code), 128),
    left(coalesce(p_user_agent, ''), 512),
    v_ip,
    left(coalesce(p_device_type, ''), 64),
    left(coalesce(p_browser, ''), 64),
    left(coalesce(p_os, ''), 64),
    left(coalesce(p_referer, ''), 512),
    left(coalesce(p_country, ''), 64),
    left(coalesce(p_city, ''), 96),
    left(coalesce(p_language, ''), 32),
    now()
  );

  IF v_ip <> '' AND NOT v_seen THEN
    UPDATE public.qr_codes
       SET unique_scans_count = COALESCE(unique_scans_count, 0) + 1
     WHERE id = v_qr_id;
  END IF;

  RETURN true;
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.record_qr_scan(text, text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_qr_scan(text, text, text, text, text, text, text, text, text, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.record_qr_event(
  p_code text,
  p_event_name text,
  p_event_value text DEFAULT NULL,
  p_visitor_hash text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_qr_id uuid;
BEGIN
  IF p_code IS NULL OR btrim(p_code) = '' OR length(p_code) > 128 THEN
    RETURN false;
  END IF;
  IF p_event_name IS NULL OR btrim(p_event_name) = '' OR length(p_event_name) > 80 THEN
    RETURN false;
  END IF;

  SELECT id INTO v_qr_id
    FROM public.qr_codes
   WHERE short_code = p_code OR id::text = p_code;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO public.qr_events (
    qr_id, short_code, event_name, event_value, visitor_hash, metadata, created_at
  ) VALUES (
    v_qr_id,
    left(btrim(p_code), 128),
    left(btrim(p_event_name), 80),
    left(coalesce(p_event_value, ''), 256),
    left(coalesce(p_visitor_hash, ''), 128),
    coalesce(p_metadata, '{}'::jsonb),
    now()
  );

  RETURN true;
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.record_qr_event(text, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_qr_event(text, text, text, text, jsonb) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reset_qr_scans(p_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_rec record;
BEGIN
  IF p_code IS NULL OR btrim(p_code) = '' THEN
    RETURN false;
  END IF;

  SELECT id, user_id, workspace_id, short_code
    INTO v_rec
    FROM public.qr_codes
   WHERE short_code = p_code OR id::text = p_code;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF NOT (
    v_rec.user_id = (SELECT auth.uid())
    OR public.has_qr_workspace_role(v_rec.workspace_id, ARRAY['owner','admin','editor'])
    OR public.is_admin()
  ) THEN
    RETURN false;
  END IF;

  DELETE FROM public.qr_scans WHERE qr_id = v_rec.id OR short_code = v_rec.short_code;
  DELETE FROM public.qr_events WHERE qr_id = v_rec.id OR short_code = v_rec.short_code;

  UPDATE public.qr_codes
     SET scans_count = 0,
         unique_scans_count = 0,
         updated_at = now()
   WHERE id = v_rec.id;

  RETURN true;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.reset_qr_scans(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_qr_scans(text) TO authenticated, service_role;

-- 10. QR-MEDIA STORAGE BUCKET (for PDFs, Images, MP3, Videos)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'qr-media',
  'qr-media',
  true,
  52428800,
  ARRAY[
    'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml',
    'application/pdf',
    'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/aac',
    'video/mp4', 'video/webm', 'video/quicktime'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read qr-media" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload own qr-media" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated delete own qr-media" ON storage.objects;

CREATE POLICY "Public read qr-media" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'qr-media');

CREATE POLICY "Authenticated upload own qr-media" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'qr-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Authenticated delete own qr-media" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'qr-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

COMMIT;
