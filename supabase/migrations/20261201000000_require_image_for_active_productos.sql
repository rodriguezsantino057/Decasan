-- Regla: un producto sin imagen cargada no puede estar en estado activo.
-- 1. Trigger BEFORE INSERT OR UPDATE en public.productos que fuerza activo = false si no tiene imagen ni en productos ni en product_images.
-- 2. Backfill inicial para desactivar productos existentes que estén activos sin imagen.

CREATE OR REPLACE FUNCTION public.trg_require_image_for_active_producto()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_has_gallery boolean;
BEGIN
  IF NEW.activo IS TRUE
     AND coalesce(btrim(NEW.image_url), '') = ''
     AND coalesce(btrim(NEW.image_webp), '') = '' THEN
    IF NEW.id IS NULL THEN
      NEW.activo := false;
    ELSE
      SELECT EXISTS (
        SELECT 1
        FROM public.product_images pi
        WHERE pi.producto_id = NEW.id
          AND (
            coalesce(btrim(pi.url), '') <> ''
            OR coalesce(btrim(pi.url_webp), '') <> ''
          )
      )
      INTO v_has_gallery;

      IF NOT v_has_gallery THEN
        NEW.activo := false;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS productos_require_image_for_active_trigger ON public.productos;

CREATE TRIGGER productos_require_image_for_active_trigger
BEFORE INSERT OR UPDATE ON public.productos
FOR EACH ROW
EXECUTE FUNCTION public.trg_require_image_for_active_producto();

-- Backfill: desactivar productos actualmente activos que no tengan imagen cargada
UPDATE public.productos p
SET activo = false
WHERE p.activo IS TRUE
  AND coalesce(btrim(p.image_url), '') = ''
  AND coalesce(btrim(p.image_webp), '') = ''
  AND NOT EXISTS (
    SELECT 1
    FROM public.product_images pi
    WHERE pi.producto_id = p.id
      AND (
        coalesce(btrim(pi.url), '') <> ''
        OR coalesce(btrim(pi.url_webp), '') <> ''
      )
  );
