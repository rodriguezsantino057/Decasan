import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, useRef } from "react";
import {
  Package,
  ShoppingCart,
  Truck,
  Store,
  ShieldCheck,
  ArrowLeft,
  Minus,
  Plus,
  Check,
  ChevronRight,
  ChevronLeft,
  Wrench,
  CreditCard,
  MessageCircle,
} from "lucide-react";
import { Layout } from "@/components/Layout";
import { ProductCard } from "@/components/ProductCard";
import { ProductGallery } from "@/components/ProductGallery";
import { fetchProducto, fetchProductoImagenes, fetchProductoVariantes, fetchProductos, getPrecioEfectivo, tieneOferta, type Producto } from "@/lib/products";
import { formatARS, slugify } from "@/lib/format";
import { useCart } from "@/lib/cart";
import { useSession, useIsAdmin } from "@/lib/auth";
import { toast } from "sonner";

export const Route = createFileRoute("/productos/$id")({
  component: ProductDetail,
  loader: async ({ params }) => {
    const productId = parseInt(params.id, 10);
    if (isNaN(productId)) return { product: null, images: [] };
    
    const [product, images] = await Promise.all([
      fetchProducto(productId).catch(() => null),
      fetchProductoImagenes(productId).catch(() => [])
    ]);
    
    return { product, images };
  },
  head: ({ loaderData, params }) => {
    const product = loaderData?.product;
    const images = loaderData?.images;
    
    // Si no tenemos el producto cargado aún (ej. pre-render), sacamos el nombre del slug de la URL
    const slugParts = params.id.split('-');
    const probableId = slugParts[0];
    const rawSlugName = slugParts.length > 1 ? slugParts.slice(1).join(' ').replace(/-/g, ' ') : `Producto #${probableId}`;
    const fallbackName = rawSlugName.charAt(0).toUpperCase() + rawSlugName.slice(1);
    
    const title = product?.nombre ? `${product.nombre} — Decasan Home Center` : `${fallbackName} — Decasan Home Center`;
    const defaultDesc = "Comprá herramientas, maquinaria y productos industriales con asesoramiento profesional y envíos a todo el país.";
    
    // We remove HTML tags if any, and truncate to ~155 chars for SEO description
    let desc = defaultDesc;
    if (product?.descripcion) {
      const cleanDesc = product.descripcion.replace(/<[^>]*>?/gm, '').trim();
      desc = cleanDesc.length > 155 ? cleanDesc.slice(0, 155) + "..." : cleanDesc;
    }
      
    // Find the best image
    const imageUrl = images?.[0]?.url_webp || images?.[0]?.url || product?.image_webp || product?.image_url;

    const meta = [
      { key: "title", title },
      { key: "description", name: "description", content: desc },
      { key: "og:title", property: "og:title", content: title },
      { key: "og:description", property: "og:description", content: desc },
      { key: "og:type", property: "og:type", content: "product" },
    ];
    
    if (imageUrl) {
      meta.push({ key: "og:image", property: "og:image", content: imageUrl });
      meta.push({ key: "twitter:card", name: "twitter:card", content: "summary_large_image" });
      meta.push({ key: "twitter:image", name: "twitter:image", content: imageUrl });
    }

    return { meta };
  },
});

function ProductDetail() {
  const { id } = Route.useParams();
  const productId = parseInt(id, 10);
  const add = useCart((s) => s.add);
  const [qty, setQty] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (dir: "left" | "right") => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: dir === "left" ? -200 : 200, behavior: "smooth" });
    }
  };

  const { user, loading: userLoading } = useSession();
  const { data: isAdmin, isLoading: isAdminLoading } = useIsAdmin(user);

  const product = useQuery({
    queryKey: ["product", productId, isAdmin],
    queryFn: () => fetchProducto(productId, isAdmin),
  });

  const gallery = useQuery({
    queryKey: ["product-images-public", productId],
    queryFn: () => fetchProductoImagenes(productId),
    enabled: !!product.data,
  });

  const related = useQuery({
    queryKey: ["related", product.data?.grupo, product.data?.categoria, isAdmin],
    enabled: !!product.data,
    queryFn: () =>
      fetchProductos({
        grupo: product.data?.grupo ?? undefined,
        cat: product.data?.grupo ? undefined : product.data?.categoria ?? undefined,
        limit: 12,
        isAdmin,
      }),
  });

  const variantsQuery = useQuery({
    queryKey: ["product-variants", productId],
    queryFn: () => (product.data ? fetchProductoVariantes(product.data) : []),
    enabled: !!product.data,
  });

  // Variante actualmente seleccionada por el usuario (o el producto principal por defecto)
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);

  if (product.isLoading || userLoading || isAdminLoading) {
    return (
      <Layout>
        <div className="container-x py-16 grid md:grid-cols-2 gap-10">
          <div className="aspect-square bg-muted animate-pulse" />
          <div className="space-y-4">
            <div className="h-4 w-1/3 bg-muted animate-pulse" />
            <div className="h-10 w-3/4 bg-muted animate-pulse" />
            <div className="h-12 w-1/2 bg-muted animate-pulse" />
            <div className="h-32 bg-muted animate-pulse" />
          </div>
        </div>
      </Layout>
    );
  }

  if (!product.data) throw notFound();
  
  // Lista de todas las variantes vinculadas
  const allVariants = variantsQuery.data ?? [];
  const activeProduct = (selectedVariantId ? allVariants.find((v) => v.id === selectedVariantId) : null) ?? product.data;
  const p = activeProduct;
  
  // Si no es admin y el producto es inactivo, forzamos 404
  if (!isAdmin && p.activo === false) {
    throw notFound();
  }
  const inStock = (p.stock ?? 0) > 0;
  const lowStock = inStock && (p.stock ?? 0) <= 3;

  const variantes: Producto[] = (related.data?.items ?? []).filter(
    (r) => r.id !== p.id && p.grupo && r.grupo === p.grupo,
  );
  const recomendados: Producto[] = (related.data?.items ?? [])
    .filter((r) => r.id !== p.id && (!p.grupo || r.grupo !== p.grupo))
    .slice(0, 4);

  // Parse description into bullet points if it has bullet markers
  const descLines = (p.descripcion ?? "")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const specs = descLines.filter((l) => /^[•\-·]/.test(l)).map((l) => l.replace(/^[•\-·]\s*/, ""));
  const intro = descLines.filter((l) => !/^[•\-·]/.test(l)).join("\n");

  const precioEfectivo = getPrecioEfectivo(p);
  const enOferta = tieneOferta(p);
  const cuota3 = precioEfectivo / 3;

  const addToCart = () => {
    add(
      {
        id: p.id,
        nombre: p.nombre ?? "",
        precio: precioEfectivo,
        sku: p.sku,
        image_url: p.image_url,
        image_webp: p.image_webp,
        categoria: p.categoria,
        grupo: p.grupo,
        peso_kg: p.peso_kg != null ? Number(p.peso_kg) : null,
      },
      qty,
    );
    toast.success(`${qty} × agregado al carrito`, { description: p.nombre ?? "" });
  };

  return (
    <Layout>
      {/* breadcrumb */}
      <div className="border-b border-border bg-surface">
        <div className="container-x py-3 flex items-center gap-1.5 text-xs text-muted-foreground overflow-x-auto whitespace-nowrap">
          <Link to="/" className="hover:text-primary">Inicio</Link>
          <ChevronRight className="size-3" />
          <Link to="/productos" className="hover:text-primary">Catálogo</Link>
          {p.categoria && (
            <>
              <ChevronRight className="size-3" />
              <Link to="/productos" search={{ cat: p.categoria } as never} className="hover:text-primary">{p.categoria}</Link>
            </>
          )}
          {p.grupo && (
            <>
              <ChevronRight className="size-3" />
              <Link to="/productos" search={{ cat: p.categoria, grupo: p.grupo } as never} className="hover:text-primary">{p.grupo}</Link>
            </>
          )}
          {p.marca && (
            <>
              <ChevronRight className="size-3" />
              <Link to="/productos" search={{ marca: p.marca } as never} className="hover:text-primary font-medium">{p.marca}</Link>
            </>
          )}
          <ChevronRight className="size-3" />
          <span className="text-foreground font-medium truncate">{p.nombre}</span>
        </div>
      </div>

      <div className="container-x py-8 lg:py-12">
        <Link
          to="/productos"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary mb-6"
        >
          <ArrowLeft className="size-3.5" /> Volver al catálogo
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] gap-8 lg:gap-14">
          {/* Gallery */}
          <div className="space-y-3 relative min-w-0">
            <ProductGallery
              imagenes={gallery.data ?? []}
              fallbackWebp={p.image_webp}
              fallbackSrc={p.image_url}
              alt={p.nombre ?? "Producto"}
            />
            <div className="absolute top-4 left-4 z-10 flex flex-col gap-2 pointer-events-none">
              {enOferta && (
                <span className="bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-[0.15em] px-2.5 py-1">
                  Oferta
                </span>
              )}
              {inStock ? (
                <span className="bg-success text-success-foreground text-[10px] font-bold uppercase tracking-[0.15em] px-2.5 py-1 inline-flex items-center gap-1.5">
                  <Check className="size-3" /> Disponible
                </span>
              ) : (
                <span className="bg-secondary text-secondary-foreground text-[10px] font-bold uppercase tracking-[0.15em] px-2.5 py-1">
                  Sin stock
                </span>
              )}
              {lowStock && (
                <span className="bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-[0.15em] px-2.5 py-1">
                  Últimas {p.stock} unidades
                </span>
              )}
            </div>
          </div>

          {/* Info */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="text-[11px] uppercase tracking-[0.3em] text-primary mb-3 font-semibold flex items-center gap-2 flex-wrap">
              <span>{p.categoria ?? "Producto"}</span>
              {p.grupo && <span>· {p.grupo}</span>}
              {p.marca && (
                <span className="bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider">
                  {p.marca}
                </span>
              )}
            </div>
            <h1 className="font-display text-3xl md:text-4xl leading-[1.05]">{p.nombre}</h1>

            <div className="flex items-center gap-3 mt-4 text-xs text-muted-foreground">
              <span>SKU: {p.sku ?? "—"}</span>
              {p.marca && (
                <>
                  <span className="size-1 rounded-full bg-border" />
                  <span>Marca: <strong className="text-foreground">{p.marca}</strong></span>
                </>
              )}
              <span className="size-1 rounded-full bg-border" />
              <span>50 años de experiencia</span>
            </div>

            {/* Price block */}
            <div className="mt-6 border-t border-b border-border py-6">
              {enOferta && (
                <div className="text-base text-muted-foreground line-through leading-none mb-1">{formatARS(p.precio)}</div>
              )}
              <div className="font-display text-4xl md:text-5xl text-foreground">
                {formatARS(precioEfectivo)}
              </div>
              <div className="mt-2 text-sm text-muted-foreground">
                o 3 cuotas sin interés de{" "}
                <span className="text-foreground font-semibold">
                  {new Intl.NumberFormat("es-AR", {
                    style: "currency",
                    currency: "ARS",
                    maximumFractionDigits: 0,
                  }).format(cuota3)}
                </span>
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-success font-medium">
                <Truck className="size-3.5" /> Envío gratis a todo el país en compras superiores a $200.000
              </div>
            </div>

            {/* Selector de Medidas / Variantes interactivas */}
            {allVariants.length > 0 && (
              <div className="mt-6 pt-5 border-t border-border">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Seleccionar Medida / Opción:
                  </span>
                  {p.variante_nombre && (
                    <span className="text-xs font-semibold text-primary">
                      {p.variante_nombre}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {allVariants.map((v) => {
                    const isSelected = v.id === p.id;
                    const hasStock = (v.stock ?? 0) > 0;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariantId(v.id)}
                        className={`px-3.5 py-2 text-xs font-bold border transition-all rounded-sm flex items-center gap-1.5 ${
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground shadow-sm scale-105"
                            : hasStock
                            ? "border-border bg-surface hover:border-primary/60 text-foreground"
                            : "border-border/50 bg-muted/30 text-muted-foreground line-through opacity-60"
                        }`}
                      >
                        <span>{v.variante_nombre || v.nombre}</span>
                        {isSelected && <Check className="size-3" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity + CTA */}
            <div className="mt-8 flex items-stretch gap-3">
              <div className="inline-flex items-stretch border border-border">
                <button
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-3 hover:bg-muted disabled:opacity-40"
                  disabled={qty <= 1}
                  aria-label="Disminuir"
                >
                  <Minus className="size-4" />
                </button>
                <div className="w-10 grid place-items-center font-display text-lg select-none">
                  {qty}
                </div>
                <button
                  onClick={() => setQty((q) => q + 1)}
                  className="px-3 hover:bg-muted"
                  aria-label="Aumentar"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              <button
                disabled={!inStock}
                onClick={addToCart}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-display tracking-wider px-6 py-3.5 hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <ShoppingCart className="size-4" /> Agregar al carrito
              </button>
            </div>

            <a
              href={`https://wa.me/5493548592127?text=${encodeURIComponent(`Hola Decasan, consulto por: ${p.nombre} (SKU ${p.sku ?? p.id})`)}`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 w-full inline-flex items-center justify-center gap-2 border border-border px-6 py-3 font-medium text-sm hover:border-primary hover:text-primary transition"
            >
              <MessageCircle className="size-4" /> Consultar disponibilidad o stock mayorista
            </a>

            {/* Variants -> Mini horizontal gallery (Moved below CTA to avoid 'required choice' confusion) */}
            {variantes.length >= 3 && (
              <div className="mt-8 pt-6 border-t border-border">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-sm font-bold uppercase tracking-wider text-foreground">
                    Otras opciones de esta línea
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => scroll("left")} className="p-1 hover:bg-muted text-muted-foreground hover:text-primary rounded-full transition-colors" aria-label="Anterior">
                      <ChevronLeft className="size-4" />
                    </button>
                    <button onClick={() => scroll("right")} className="p-1 hover:bg-muted text-muted-foreground hover:text-primary rounded-full transition-colors" aria-label="Siguiente">
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                </div>
                <div ref={scrollRef} className="flex overflow-x-auto gap-4 pb-4 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {variantes.map((v) => (
                    <Link
                      key={v.id}
                      to="/productos/$id"
                      params={{ id: `${v.id}-${slugify(v.nombre ?? "")}` }}
                      className="group w-48 shrink-0 snap-start flex flex-col gap-3"
                    >
                      <div className="aspect-square bg-white border border-border flex items-center justify-center overflow-hidden p-3 group-hover:border-primary transition-colors">
                        <img 
                          src={v.image_webp || v.image_url || "/placeholder.png"} 
                          alt={v.nombre ?? ""}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500" 
                        />
                      </div>
                      <div>
                        <div className="text-sm leading-tight text-muted-foreground group-hover:text-primary transition-colors line-clamp-2" title={v.nombre ?? ""}>
                          {v.nombre}
                        </div>
                        <div className="font-display text-base text-foreground mt-1.5">
                          {formatARS(getPrecioEfectivo(v))}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Trust strip */}
            <div className="mt-8 grid grid-cols-2 gap-px bg-border border border-border">
              {[
                { i: Truck, t: "Envíos al país", s: "Despacho en 24-48hs" },
                { i: Store, t: "Retiro en local", s: "La Falda, Córdoba" },
                { i: CreditCard, t: "Pago seguro", s: "Mercado Pago" },
                { i: ShieldCheck, t: "Garantía oficial", s: "Productos originales" },
              ].map(({ i: Icon, t, s }) => (
                <div key={t} className="bg-surface-elevated p-4 md:p-5 flex flex-col items-center text-center gap-2">
                  <Icon className="size-6 text-primary shrink-0" />
                  <div>
                    <div className="text-sm font-semibold leading-tight">{t}</div>
                    <div className="text-xs text-muted-foreground leading-tight mt-1">{s}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Description + Specs */}
        {(intro || specs.length > 0) && (
          <section className="mt-16 grid lg:grid-cols-3 gap-8 lg:gap-12 border-t border-border pt-12">
            <div className="lg:col-span-1">
              <div className="inline-flex items-center gap-2 text-primary mb-3">
                <Wrench className="size-4" />
                <span className="text-[11px] font-bold uppercase tracking-[0.25em]">
                  Ficha técnica
                </span>
              </div>
              <h2 className="font-display text-2xl md:text-3xl leading-tight">
                Información del producto
              </h2>
              <p className="text-sm text-muted-foreground mt-3 max-w-xs">
                Toda la información que necesitás para tomar la mejor decisión.
              </p>
            </div>

            <div className="lg:col-span-2 space-y-8">
              {intro && (
                <div>
                  <h3 className="font-display text-sm mb-3 text-muted-foreground">Descripción</h3>
                  <p className="text-[15px] leading-relaxed text-foreground/90 whitespace-pre-line">
                    {intro}
                  </p>
                </div>
              )}

              {specs.length > 0 && (
                <div>
                  <h3 className="font-display text-sm mb-3 text-muted-foreground">
                    Especificaciones
                  </h3>
                  <ul className="grid sm:grid-cols-2 gap-px bg-border border border-border">
                    {specs.map((s, i) => (
                      <li
                        key={i}
                        className="bg-surface-elevated p-3.5 text-sm flex items-start gap-2"
                      >
                        <Check className="size-4 text-primary mt-0.5 shrink-0" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Related */}
      {recomendados.length > 0 && (
        <section className="border-t border-border bg-surface">
          <div className="container-x py-12">
            <div className="flex items-end justify-between mb-6">
              <div>
                <div className="text-[11px] uppercase tracking-[0.3em] text-primary font-semibold mb-2">
                  También te puede interesar
                </div>
                <h3 className="font-display text-2xl md:text-3xl">Productos relacionados</h3>
              </div>
              <Link
                to="/productos"
                className="hidden sm:inline-flex items-center gap-1 text-sm hover:text-primary"
              >
                Ver catálogo <ChevronRight className="size-4" />
              </Link>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
              {recomendados.map((r) => (
                <ProductCard key={r.id} p={r} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Sticky mobile bar */}
      <div className="lg:hidden sticky bottom-0 z-30 bg-surface-elevated border-t border-border p-3 flex items-center gap-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Total</div>
          <div className="font-display text-lg leading-none">
            {formatARS((p.precio ?? 0) * qty)}
          </div>
        </div>
        <button
          disabled={!inStock}
          onClick={addToCart}
          className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground font-display tracking-wider px-5 py-3 hover:bg-primary/90 disabled:opacity-50"
        >
          <ShoppingCart className="size-4" /> Agregar
        </button>
      </div>
    </Layout>
  );
}
