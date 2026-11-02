-- Migración: Agregar columna marca a la tabla productos
-- Permite asignar marcas (ej: Hamilton, Total, Bremen, Lusqtoff, etc.) a productos individuales o masivamente.

ALTER TABLE public.productos
  ADD COLUMN IF NOT EXISTS marca text;

-- Índice para acelerar filtros y búsquedas por marca
CREATE INDEX IF NOT EXISTS idx_productos_marca ON public.productos(marca);
CREATE INDEX IF NOT EXISTS idx_productos_activo_marca ON public.productos(activo, marca);

COMMENT ON COLUMN public.productos.marca IS 'Marca comercial del producto (ej: Hamilton, Total, Bremen, Lusqtoff, Stihl, etc.).';
