-- LilKangooMedia / 2026-11-26
-- Removes ONLY an unused PHOTO record from the Master Media Library.
-- It never touches physical source files, Supabase Storage objects, gallery photos,
-- services or portfolio projects. No data migration and no automatic deletion.
-- Requires a signed-in admin, checked again server-side.

CREATE OR REPLACE FUNCTION public.lkm_studio_remove_unused_photo(
  p_asset_id uuid,
  p_confirm boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_image public.lkm_studio_assets%ROWTYPE;
  v_placements integer;
  v_legacy_images integer;
  v_services integer;
  v_allowed boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT public.lkm_is_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  IF p_asset_id IS NULL THEN
    RAISE EXCEPTION 'Photo ID is required' USING ERRCODE = '22023';
  END IF;

  -- Lock source until all checks and the optional delete finish. A concurrent
  -- FK insert into placements cannot slip in after our final check.
  SELECT * INTO v_image
    FROM public.lkm_studio_assets
    WHERE id = p_asset_id AND media_type = 'image'
    FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('removed',false,'can_remove',false,
      'reason','Photo not found in the Master Media Library.');
  END IF;

  SELECT count(*) INTO v_placements
    FROM public.lkm_studio_placements WHERE asset_id = v_image.id;
  SELECT count(*) INTO v_legacy_images
    FROM public.portfolio_images WHERE image_url = v_image.image_url;
  SELECT count(*) INTO v_services
    FROM public.services s
    WHERE s.cover_url = v_image.image_url
      OR coalesce(s.gallery_urls,'[]'::jsonb) ? v_image.image_url;

  v_allowed := (v_placements=0 AND v_legacy_images=0 AND v_services=0);
  IF NOT v_allowed THEN
    RETURN jsonb_build_object(
      'removed',false,'can_remove',false,
      'reason','This photo is still used by a project, gallery or service.',
      'placements',v_placements,'legacy_images',v_legacy_images,'services',v_services,
      'title',v_image.title);
  END IF;
  IF NOT coalesce(p_confirm,false) THEN
    RETURN jsonb_build_object('removed',false,'can_remove',true,
      'reason','This photo has no live gallery, project or service references.',
      'placements',0,'legacy_images',0,'services',0,'title',v_image.title);
  END IF;

  DELETE FROM public.lkm_studio_assets WHERE id = v_image.id;
  -- Audit deliberately keeps the former ID and source URL in context; it does
  -- not re-insert an FK to an already removed source asset.
  INSERT INTO public.lkm_studio_audit(actor_id,action,asset_id,context)
  VALUES (auth.uid(),'media.library_remove',NULL,
    jsonb_build_object('removed_photo_id',v_image.id,
                       'title',v_image.title,'source_url',v_image.image_url,
                       'physical_file_deleted',false));
  RETURN jsonb_build_object('removed',true,'can_remove',true,
    'reason','Photo removed from the Master Media Library only.',
    'title',v_image.title);
END;
$function$;

REVOKE ALL ON FUNCTION public.lkm_studio_remove_unused_photo(uuid,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.lkm_studio_remove_unused_photo(uuid,boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.lkm_studio_remove_unused_photo(uuid,boolean) TO authenticated;
