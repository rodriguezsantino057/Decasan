import { Link } from "@tanstack/react-router";
import { formatARS, slugify } from "@/lib/format";
import { getPrecioEfectivo, tieneOferta, type Producto } from "@/lib/products";
import { ProductImage } from "@/components/ProductImage";

export function ProductCard({ p }: { p: Producto }) {
  const inStock = (p.stock ?? 0) > 0;
  const efectivo = getPrecioEfectivo(p);
  const enOferta = tieneOferta(p);
  return (
    <Link
      to="/productos/$id"
      params={{ id: `${p.id}-${slugify(p.nombre ?? "")}` }}
      className="group bg-card border border-border hover:border-primary/60 transition flex flex-col"
    >
      <div className="aspect-square bg-white relative overflow-hidden">
        <ProductImage
          webp={p.image_webp}
          src={p.image_url}
          alt={p.nombre ?? "Producto"}
          className="size-full transition group-hover:scale-105"
          iconClassName="size-16"
        />
        <span
          className={`absolute top-2 left-2 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 ${
            inStock ? "bg-success text-success-foreground" : "bg-secondary text-secondary-foreground"
          }`}
        >
          {inStock ? "En stock" : "Sin stock"}
        </span>
        {enOferta && (
          <span className="absolute top-2 right-2 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-primary text-primary-foreground">
            Oferta
          </span>
        )}
      </div>
      <div className="p-3 flex-1 flex flex-col gap-1">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 flex-wrap">
          {p.marca && <span className="font-bold text-foreground bg-accent px-1 py-0.5 rounded text-[9px]">{p.marca}</span>}
          <span>{p.categoria}</span>
          {p.grupo ? <span>· {p.grupo}</span> : null}
        </div>
        <div className="font-medium text-sm leading-snug line-clamp-2 group-hover:text-primary">
          {p.nombre}
        </div>
        <div className="mt-auto pt-2">
          {enOferta && (
            <div className="text-[11px] text-muted-foreground line-through leading-none">{formatARS(p.precio)}</div>
          )}
          <div className="font-display text-lg text-foreground leading-tight">{formatARS(efectivo)}</div>
        </div>
      </div>
    </Link>
  );
}
