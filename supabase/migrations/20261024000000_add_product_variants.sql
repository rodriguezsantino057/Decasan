-- Migración: Soporte para productos con variantes (medidas, tamaños, etc.)
-- Un producto con parent_id IS NOT NULL es una variante de otro producto.
-- En el catálogo principal se muestra solo el producto padre.

ALTER TABLE public.productos
  ADD COLUMN IF NOT EXISTS parent_id bigint REFERENCES public.productos(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS variante_nombre text,
  ADD COLUMN IF NOT EXISTS es_variante_principal boolean DEFAULT false;

-- Índices para búsqueda rápida de variantes y filtros del catálogo
CREATE INDEX IF NOT EXISTS idx_productos_parent_id ON public.productos(parent_id);
CREATE INDEX IF NOT EXISTS idx_productos_activo_parent ON public.productos(activo, parent_id);

COMMENT ON COLUMN public.productos.parent_id IS 'ID del producto principal al que pertenece esta variante. NULL si es producto individual o padre.';
COMMENT ON COLUMN public.productos.variante_nombre IS 'Etiqueta visible de la variante (ej: "10mm", "12mm", "1/2 Pulg").';
COMMENT ON COLUMN public.productos.es_variante_principal IS 'True si esta variante es la que se muestra por defecto al abrir el producto padre.';
