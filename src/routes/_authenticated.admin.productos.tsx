import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Plus, Edit, Trash2, Search, X, Tag, Layers, Power, Percent, Package, AlertTriangle, BadgePercent, Upload, Download, ArrowUpDown, ArrowUp, ArrowDown, ChevronDown, ImageOff, ExternalLink, ScanBarcode, Link2, Unlink } from "lucide-react";
import {
  adminListProductos, adminUpsertProducto, adminDeleteProducto, adminToggleProductoActivo,
  adminListCategorias, adminListGrupos, adminListMarcas, adminBulkProductos,
  adminExportProductos, adminUpsertGroupWeight, adminFindProductoByBarcode,
  adminSearchProductImages, adminAssignProductImage, adminListProductImages
} from "@/lib/admin.functions";
import { getGroupWeights } from "@/lib/shipping.functions";
import { formatARS } from "@/lib/format";
import { ProductImage } from "@/components/ProductImage";
import { ProductGalleryAdmin } from "@/components/ProductGalleryAdmin";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";

export const Route = createFileRoute("/_authenticated/admin/productos")({ component: AdminProductos });

type ProductoForm = {
  id?: number; nombre: string; descripcion: string; categoria: string; grupo: string; marca: string;
  sku: string; precio: number; stock: number;
  codigo_fabricante: string; precio_vta_sin_iva: number | null;
  image_url: string; image_webp: string;
  activo: boolean; precio_oferta: number | null; oferta_hasta: string | null;
  peso_kg: number | null;
};
type ProductSortBy = "id" | "nombre" | "precio" | "stock" | "erp_updated_at";
type SortDir = "asc" | "desc";

const empty: ProductoForm = {
  nombre: "", descripcion: "", categoria: "", grupo: "", marca: "", sku: "", precio: 0, stock: 0,
  codigo_fabricante: "", precio_vta_sin_iva: null,
  image_url: "", image_webp: "", activo: false, precio_oferta: null, oferta_hasta: null,
  peso_kg: null,
};

function AdminProductos() {
  const qc = useQueryClient();
  const list = useServerFn(adminListProductos);
  const upsert = useServerFn(adminUpsertProducto);
  const del = useServerFn(adminDeleteProducto);
  const toggleActivo = useServerFn(adminToggleProductoActivo);
  const bulk = useServerFn(adminBulkProductos);
  const exportProductos = useServerFn(adminExportProductos);
  const listCategorias = useServerFn(adminListCategorias);
  const listGrupos = useServerFn(adminListGrupos);
  const listMarcas = useServerFn(adminListMarcas);
  const findByBarcode = useServerFn(adminFindProductoByBarcode);
  const searchImages = useServerFn(adminSearchProductImages);
  const assignImage = useServerFn(adminAssignProductImage);

  const [exporting, setExporting] = useState(false);

  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [cat, setCat] = useState("");
  const [grupo, setGrupo] = useState("");
  const [marca, setMarca] = useState("");
  const [activo, setActivo] = useState<"all" | "yes" | "no">("all");
  const [conNumeros, setConNumeros] = useState(false);
  const [sortBy, setSortBy] = useState<ProductSortBy>("id");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [editing, setEditing] = useState<ProductoForm | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  // Persistente entre paginación / búsqueda / filtros
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkOpen, setBulkOpen] = useState<null | BulkKind>(null);
  const [pesosOpen, setPesosOpen] = useState(false);

  const { data } = useQuery({
    queryKey: ["admin-productos", q, page, cat, grupo, marca, activo, conNumeros, sortBy, sortDir],
    queryFn: () => list({ data: { q: q || null, page, cat: cat || null, grupo: grupo || null, marca: marca || null, activo, conNumeros: conNumeros || undefined, sortBy, sortDir } }),
  });

  const { data: categorias } = useQuery({ queryKey: ["admin-categorias"], queryFn: () => listCategorias() });
  const { data: grupos } = useQuery({ queryKey: ["admin-grupos"], queryFn: () => listGrupos() });
  const { data: marcas } = useQuery({ queryKey: ["admin-marcas"], queryFn: () => listMarcas() });
  const { data: gruposFiltrados } = useQuery({
    queryKey: ["admin-grupos-filtrados", cat],
    queryFn: () => listGrupos({ data: { cat: cat || null } }),
  });
  const { data: marcasFiltradas } = useQuery({
    queryKey: ["admin-marcas-filtradas", cat],
    queryFn: () => listMarcas({ data: { cat: cat || null } }),
  });

  const pageIds = useMemo(() => (data?.rows ?? []).map((p: any) => p.id as number), [data]);
  const allOnPageSelected = pageIds.length > 0 && pageIds.every((id: number) => selected.has(id));
  const someOnPageSelected = pageIds.some((id: number) => selected.has(id));

  function togglePage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) pageIds.forEach((id: number) => next.delete(id));
      else pageIds.forEach((id: number) => next.add(id));
      return next;
    });
  }
  function toggleOne(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
  function clearSelection() { setSelected(new Set()); }
  function changeSort(nextSortBy: ProductSortBy) {
    setPage(1);
    if (sortBy === nextSortBy) {
      setSortDir((prev) => prev === "asc" ? "desc" : "asc");
    } else {
      setSortBy(nextSortBy);
      setSortDir(nextSortBy === "nombre" ? "asc" : "desc");
    }
  }

  async function handleExport() {
    try {
      setExporting(true);
      toast.info(selected.size > 0 ? `Exportando ${selected.size} productos seleccionados...` : "Exportando productos...");
      
      const payload: any = {};
      if (selected.size > 0) {
        payload.ids = Array.from(selected);
      } else {
        payload.q = q || null;
        payload.cat = cat || null;
        payload.grupo = grupo || null;
        payload.marca = marca || null;
        payload.activo = activo;
        payload.conNumeros = conNumeros || undefined;
      }

      const rows = await exportProductos({ data: payload });
      if (!rows || !rows.length) {
        toast.error("No hay productos para exportar");
        return;
      }

      const XLSX = await import("xlsx");
      const formatted = rows.map((r: any) => ({
        ID: r.id,
        SKU: r.sku || "",
        Nombre: r.nombre || "",
        Marca: r.marca || "",
        "Cód. Fabricante": r.codigo_fabricante || "",
        "Precio sin IVA": r.precio_vta_sin_iva || 0,
        Precio: r.precio || 0,
        Stock: r.stock || 0,
        Categoría: r.categoria || "",
        Grupo: r.grupo || "",
        Activo: r.activo !== false ? "Sí" : "No",
        Descripción: r.descripcion || "",
        "Precio Oferta": r.precio_oferta || "",
        "Oferta Vence": r.oferta_hasta ? new Date(r.oferta_hasta).toLocaleString() : "",
      }));

      const worksheet = XLSX.utils.json_to_sheet(formatted);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Productos");
      XLSX.writeFile(workbook, `productos_export_${new Date().toISOString().split("T")[0]}.xlsx`);
      toast.success("Productos exportados con éxito");
    } catch (e: any) {
      toast.error(e?.message || "Error al exportar productos");
    } finally {
      setExporting(false);
    }
  }

  async function save(v: ProductoForm) {
    try {
      const { image_url: _imageUrl, image_webp: _imageWebp, ...producto } = v;
      const res = await upsert({ data: {
        ...producto,
        descripcion: producto.descripcion || null,
        categoria: producto.categoria || null,
        grupo: producto.grupo || null,
        marca: producto.marca || null,
        sku: producto.sku || null,
        precio: Number(producto.precio),
        stock: Number(producto.stock),
        codigo_fabricante: producto.codigo_fabricante || null,
        precio_vta_sin_iva: producto.precio_vta_sin_iva != null ? Number(producto.precio_vta_sin_iva) : null,
        precio_oferta: producto.precio_oferta != null && producto.precio_oferta > 0 ? Number(producto.precio_oferta) : null,
        oferta_hasta: producto.oferta_hasta || null,
        peso_kg: producto.peso_kg != null ? Number(producto.peso_kg) : null,
      } });
      toast.success("Producto guardado");
      // Si era nuevo, dejamos abierto para subir imágenes
      if (!v.id && res?.id) {
        setEditing({ ...v, id: res.id });
      } else {
        setEditing(null);
      }
      qc.invalidateQueries({ queryKey: ["admin-productos"] });
      qc.invalidateQueries({ queryKey: ["admin-marcas"] });
    } catch (e: any) {
      toast.error(e?.message || "Error al guardar el producto");
    }
  }

  async function remove(id: number) {
    if (!confirm("¿Eliminar producto?")) return;
    await del({ data: { id } });
    toast.success("Eliminado");
    setSelected((prev) => { const n = new Set(prev); n.delete(id); return n; });
    qc.invalidateQueries({ queryKey: ["admin-productos"] });
    qc.invalidateQueries({ queryKey: ["admin-marcas"] });
  }

  async function toggleEstado(p: any): Promise<boolean> {
    const next = p.activo === false;
    try {
      await toggleActivo({ data: { id: p.id, activo: next } });
      toast.success(next ? "Producto activado" : "Producto desactivado");
      qc.invalidateQueries({ queryKey: ["admin-productos"] });
      return true;
    } catch (e: any) {
      toast.error(e?.message ?? "Error al cambiar el estado");
      return false;
    }
  }

  async function runBulk(payload: any) {
    const ids = Array.from(selected);
    if (!ids.length) return;
    try {
      const res = await bulk({ data: { ...payload, ids } });
      const updatedCount = (res as any)?.updated ?? ids.length;
      const skippedWithoutImage = Number((res as any)?.skippedWithoutImage ?? 0);
      if ((res as any)?.deactivated) {
        toast.warning("Se borraron las fotos y los productos pasaron a estado Inactivo porque no pueden estar activos sin imagen.");
      } else if (skippedWithoutImage > 0) {
        toast.success(`${updatedCount} producto(s) activado(s).`);
        toast.warning(`${skippedWithoutImage} producto(s) no se activaron porque no tienen imagen cargada.`);
      } else {
        toast.success(`${updatedCount} productos actualizados`);
      }
      setBulkOpen(null);
      qc.invalidateQueries({ queryKey: ["admin-productos"] });
      qc.invalidateQueries({ queryKey: ["admin-categorias"] });
      qc.invalidateQueries({ queryKey: ["admin-grupos"] });
      qc.invalidateQueries({ queryKey: ["admin-marcas"] });
      if (payload.action === "delete") clearSelection();
    } catch (e: any) {
      toast.error(e?.message ?? "Error en acción masiva");
    }
  }

  const hasNumber = (str: string | null | undefined) => str ? /[0-9]/.test(str) : false;

  return (
    <div className="pb-32">
      <div className={`mb-4 p-3 border text-sm rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${conNumeros ? "bg-amber-100 border-amber-400 text-amber-950" : "bg-amber-50 border-amber-200 text-amber-900"}`}>
        <div className="flex items-center gap-2">
          <AlertTriangle className="size-4 shrink-0 text-amber-600" />
          <p>
            <strong>Atención:</strong> Los productos con números en su <strong>Categoría</strong> o <strong>Grupo</strong> no se muestran en el catálogo público.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="shrink-0 px-3 py-1.5 text-xs font-semibold rounded border border-primary bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <ScanBarcode className="size-4" />
            <span>Escanear código de barras</span>
          </button>
          <button
            type="button"
            onClick={() => { setConNumeros((prev) => !prev); setPage(1); }}
            className={`shrink-0 px-3 py-1.5 text-xs font-semibold rounded border transition-colors flex items-center gap-1.5 ${
              conNumeros
                ? "bg-amber-600 text-white border-amber-700 shadow-sm hover:bg-amber-700"
                : "bg-white text-amber-900 border-amber-300 hover:bg-amber-100"
            }`}
          >
            <span>{conNumeros ? "✓ Mostrando solo con números" : "🔍 Filtrar con números"}</span>
          </button>
        </div>
      </div>

      <div className="grid gap-2 mb-4 sm:grid-cols-2 lg:grid-cols-[minmax(240px,1fr)_160px_160px_160px_150px_auto_auto_auto] lg:items-center">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            placeholder="Buscar por nombre, SKU, marca o código fabricante..."
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            className="w-full pl-9 pr-3 py-2 border border-border bg-background outline-none focus:border-primary text-sm"
          />
        </div>
        <SearchSelect
          placeholder="Buscar categoría..."
          options={(categorias as string[]) ?? []}
          value={cat}
          onChange={(c) => { setCat(c); setPage(1); }}
        />
        <SearchSelect
          placeholder="Buscar Grupos..."
          options={(gruposFiltrados as string[]) ?? []}
          value={grupo}
          onChange={(g) => { setGrupo(g); setPage(1); }}
        />
        <SearchSelect
          placeholder="Buscar Marca..."
          options={(marcasFiltradas as string[]) ?? []}
          value={marca}
          onChange={(m) => { setMarca(m); setPage(1); }}
        />
        <select value={activo} onChange={(e) => { setActivo(e.target.value as any); setPage(1); }} className="w-full border border-border bg-background px-3 py-2 text-sm">
          <option value="all">Activos e inactivos</option>
          <option value="yes">Solo activos</option>
          <option value="no">Solo inactivos</option>
        </select>
        <div className="relative w-full border border-border bg-background focus-within:border-primary">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground pointer-events-none uppercase tracking-wide">Ordenar:</span>
          <select value={`${sortBy}-${sortDir}`} onChange={(e) => { 
            const [by, dir] = e.target.value.split('-'); 
            setSortBy(by as any); 
            setSortDir(dir as any); 
            setPage(1); 
          }} className="w-full bg-transparent pl-[84px] pr-8 py-2 text-sm outline-none cursor-pointer appearance-none">
            <option value="nombre-asc">Nombre A-Z</option>
            <option value="id-desc">Últimos Agregados</option>
            <option value="erp_updated_at-desc">Últimos Modificados</option>
            <option value="precio-desc">Mayor Precio</option>
            <option value="precio-asc">Menor Precio</option>
          </select>
          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
        </div>
        <button onClick={() => setPesosOpen(true)} className="w-full justify-center border border-border px-4 py-2 text-sm font-medium flex items-center gap-2 hover:border-primary whitespace-nowrap">
          <Layers className="size-4" /> Pesos de Grupos
        </button>
        <button 
          onClick={handleExport} 
          disabled={exporting}
          className="w-full justify-center border border-border px-4 py-2 text-sm font-medium flex items-center gap-2 hover:border-primary disabled:opacity-50 whitespace-nowrap"
        >
          <Download className="size-4" /> {exporting ? "Exportando..." : "Exportar Excel"}
        </button>
      </div>

      <div className="hidden border border-border overflow-x-auto lg:block">
        <table className="w-full text-sm">
          <thead className="bg-secondary text-secondary-foreground">
            <tr>
              <th className="px-3 py-2 w-10">
                <input
                  type="checkbox"
                  checked={allOnPageSelected}
                  ref={(el) => { if (el) el.indeterminate = !allOnPageSelected && someOnPageSelected; }}
                  onChange={togglePage}
                  aria-label="Seleccionar página"
                />
              </th>
              <th className="text-left px-3 py-2 w-12"></th>
              <th className="text-left px-3 py-2 w-1/3">
                <SortHeader label="Nombre" active={sortBy === "nombre"} dir={sortDir} onClick={() => changeSort("nombre")} />
              </th>
              <th className="text-left px-3 py-2 hidden md:table-cell whitespace-nowrap">SKU</th>
              <th className="text-left px-3 py-2 hidden xl:table-cell whitespace-nowrap">Cód. fabricante</th>
              <th className="text-left px-3 py-2 hidden lg:table-cell whitespace-nowrap">Categoría</th>
              <th className="text-left px-3 py-2 hidden xl:table-cell whitespace-nowrap">Grupo</th>
              <th className="text-left px-3 py-2 hidden lg:table-cell whitespace-nowrap">Marca</th>
              <th className="text-right px-3 py-2 hidden xl:table-cell whitespace-nowrap">Sin IVA</th>
              <th className="text-right px-3 py-2 whitespace-nowrap">
                <SortHeader label="Precio" active={sortBy === "precio"} dir={sortDir} align="right" onClick={() => changeSort("precio")} />
              </th>
              <th className="text-right px-3 py-2 whitespace-nowrap">
                <SortHeader label="Stock" active={sortBy === "stock"} dir={sortDir} align="right" onClick={() => changeSort("stock")} />
              </th>
              <th className="px-3 py-2 hidden md:table-cell whitespace-nowrap">Estado</th>
              <th className="px-3 py-2 min-w-[140px]"></th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((p: any) => {
              const isSel = selected.has(p.id);
              const enOferta = p.precio_oferta && Number(p.precio_oferta) > 0 && (!p.oferta_hasta || new Date(p.oferta_hasta) > new Date());
              const catHasNum = hasNumber(p.categoria);
              const groupHasNum = hasNumber(p.grupo);
              const isHidden = catHasNum || groupHasNum;
              return (
                <tr key={p.id} className={`border-t border-border ${isSel ? "bg-accent/30" : ""} ${isHidden ? "bg-amber-50/50" : ""}`}>
                  <td className="px-3 py-2 text-center">
                    <input type="checkbox" checked={isSel} onChange={() => toggleOne(p.id)} aria-label={`Seleccionar ${p.nombre}`} />
                  </td>
                  <td className="px-3 py-2">
                    <div className="size-10 bg-muted overflow-hidden">
                      <ProductImage webp={p.image_webp} src={p.image_url} alt={p.nombre ?? ""} className="size-full" iconClassName="size-5" />
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span>{p.nombre}</span>
                      {p.marca && (
                        <span className="inline-flex items-center text-[10px] font-semibold bg-accent text-accent-foreground px-1.5 py-0.5 rounded border border-border">
                          {p.marca}
                        </span>
                      )}
                      {p.variante_nombre && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-primary/20 text-primary-foreground px-1.5 py-0.5 rounded border border-primary/30">
                          <Link2 className="size-2.5" /> {p.variante_nombre}
                        </span>
                      )}
                      {p.parent_id && (
                        <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded">
                          (Variante de #{p.parent_id})
                        </span>
                      )}
                      {enOferta && <BadgePercent className="inline-block size-3.5 text-primary" />}
                    </div>
                  </td>
                  <td className="px-3 py-2 hidden md:table-cell text-muted-foreground">{p.sku}</td>
                  <td className="px-3 py-2 hidden xl:table-cell text-muted-foreground">{p.codigo_fabricante || "-"}</td>
                  <td className="px-3 py-2 hidden lg:table-cell">
                    <div className={`text-xs ${catHasNum ? "text-amber-700 font-semibold" : "text-muted-foreground"}`}>
                      {p.categoria ?? "-"}
                      {catHasNum && " ⚠️"}
                    </div>
                  </td>
                  <td className="px-3 py-2 hidden xl:table-cell">
                    <div className={`text-xs truncate max-w-[120px] ${groupHasNum ? "text-amber-700 font-semibold" : "text-muted-foreground"}`} title={p.grupo ?? ""}>
                      {p.grupo ?? "-"}
                      {groupHasNum && " ⚠️"}
                    </div>
                  </td>
                  <td className="px-3 py-2 hidden lg:table-cell">
                    <div className="text-xs font-medium text-foreground truncate max-w-[110px]" title={p.marca ?? ""}>
                      {p.marca ?? "-"}
                    </div>
                  </td>
                  <td className="px-3 py-2 hidden xl:table-cell text-right text-muted-foreground">{p.precio_vta_sin_iva != null ? formatARS(Number(p.precio_vta_sin_iva)) : "-"}</td>
                  <td className="px-3 py-2 text-right">
                    {enOferta ? (
                      <span>
                        <span className="line-through text-muted-foreground text-xs mr-1">{formatARS(Number(p.precio ?? 0))}</span>
                        {formatARS(Number(p.precio_oferta))}
                      </span>
                    ) : formatARS(Number(p.precio ?? 0))}
                  </td>
                  <td className={`px-3 py-2 text-right ${(p.stock ?? 0) <= 5 ? "text-warning" : ""}`}>{p.stock ?? 0}</td>
                  <td className="px-3 py-2 hidden md:table-cell text-center">
                    <button
                      type="button"
                      onClick={() => toggleEstado(p)}
                      title={p.activo === false ? "Hacer clic para activar" : "Hacer clic para desactivar"}
                      className={`text-[10px] uppercase px-2 py-0.5 cursor-pointer transition-opacity hover:opacity-70 ${p.activo === false ? "bg-muted text-muted-foreground" : "bg-success/15 text-success"}`}
                    >
                      {p.activo === false ? "Inactivo" : "Activo"}
                    </button>
                  </td>
                  <td className="px-3 py-2 flex gap-1 justify-end items-center">
                    {isHidden && (
                      <span className="text-amber-600 text-[10px] uppercase font-bold flex items-center mr-1" title="Oculto en web por números">
                        Oculto
                      </span>
                    )}
                    <a href={`/productos/${p.id}`} target="_blank" rel="noopener noreferrer" className="p-1.5 hover:text-primary" title="Ver producto en la tienda"><ExternalLink className="size-4" /></a>
                    <button onClick={() => setEditing({
                      id: p.id, nombre: p.nombre ?? "", descripcion: p.descripcion ?? "", categoria: p.categoria ?? "",
                      grupo: p.grupo ?? "", sku: p.sku ?? "", precio: Number(p.precio ?? 0), stock: p.stock ?? 0,
                      codigo_fabricante: p.codigo_fabricante ?? "", precio_vta_sin_iva: p.precio_vta_sin_iva != null ? Number(p.precio_vta_sin_iva) : null,
                      image_url: p.image_url ?? "", image_webp: p.image_webp ?? "",
                      activo: p.activo !== false,
                      precio_oferta: p.precio_oferta != null ? Number(p.precio_oferta) : null,
                      oferta_hasta: p.oferta_hasta ?? null,
                      peso_kg: p.peso_kg != null ? Number(p.peso_kg) : null,
                    })} className="p-1.5 hover:text-primary"><Edit className="size-4" /></button>
                    <button onClick={() => remove(p.id)} className="p-1.5 hover:text-destructive"><Trash2 className="size-4" /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 lg:hidden">
        {data?.rows.map((p: any) => {
          const isSel = selected.has(p.id);
          const enOferta = p.precio_oferta && Number(p.precio_oferta) > 0 && (!p.oferta_hasta || new Date(p.oferta_hasta) > new Date());
          return (
            <ProductAdminCard
              key={p.id}
              product={p}
              selected={isSel}
              enOferta={Boolean(enOferta)}
              onToggle={() => toggleOne(p.id)}
              onEdit={() => setEditing({
                id: p.id, nombre: p.nombre ?? "", descripcion: p.descripcion ?? "", categoria: p.categoria ?? "",
                grupo: p.grupo ?? "", sku: p.sku ?? "", precio: Number(p.precio ?? 0), stock: p.stock ?? 0,
                codigo_fabricante: p.codigo_fabricante ?? "", precio_vta_sin_iva: p.precio_vta_sin_iva != null ? Number(p.precio_vta_sin_iva) : null,
                image_url: p.image_url ?? "", image_webp: p.image_webp ?? "",
                activo: p.activo !== false,
                precio_oferta: p.precio_oferta != null ? Number(p.precio_oferta) : null,
                oferta_hasta: p.oferta_hasta ?? null,
                peso_kg: p.peso_kg != null ? Number(p.peso_kg) : null,
              })}
              onDelete={() => remove(p.id)}
              onToggleEstado={() => toggleEstado(p)}
            />
          );
        })}
      </div>

      {data && data.count > data.pageSize && (
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center mt-4 text-sm">
          <span className="text-muted-foreground">{data.count} productos · {selected.size} seleccionados</span>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <button disabled={page === 1} onClick={() => setPage(page - 1)} className="px-3 py-1 border border-border disabled:opacity-30">Anterior</button>
            <span className="px-3 py-1">Pág {page}</span>
            <button disabled={page * data.pageSize >= data.count} onClick={() => setPage(page + 1)} className="px-3 py-1 border border-border disabled:opacity-30">Siguiente</button>
          </div>
        </div>
      )}

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="fixed inset-x-2 bottom-3 z-40 bg-foreground text-background border border-foreground shadow-lg flex items-center gap-1 px-3 py-2 overflow-x-auto sm:inset-x-auto sm:left-1/2 sm:max-w-[95vw] sm:-translate-x-1/2">
          <span className="text-xs font-semibold pr-2 border-r border-background/30 mr-1 whitespace-nowrap">
            {selected.size} seleccionado{selected.size === 1 ? "" : "s"}
          </span>
          <BulkBtn icon={<Link2 className="size-3.5 text-primary" />} label="Agrupar variantes" onClick={() => setBulkOpen("group_variants")} />
          <BulkBtn icon={<Unlink className="size-3.5" />} label="Desagrupar" onClick={() => setBulkOpen("ungroup_variants")} />
          <BulkBtn icon={<Tag className="size-3.5" />} label="Categoría" onClick={() => setBulkOpen("categoria")} />
          <BulkBtn icon={<Layers className="size-3.5" />} label="Grupo" onClick={() => setBulkOpen("grupo")} />
          <BulkBtn icon={<Tag className="size-3.5" />} label="Marca" onClick={() => setBulkOpen("marca")} />
          <BulkBtn icon={<Power className="size-3.5" />} label="Estado" onClick={() => setBulkOpen("activo")} />
          <BulkBtn icon={<Percent className="size-3.5" />} label="Precio %" onClick={() => setBulkOpen("precio")} />
          <BulkBtn icon={<Package className="size-3.5" />} label="Stock" onClick={() => setBulkOpen("stock")} />
          <BulkBtn icon={<BadgePercent className="size-3.5" />} label="Oferta" onClick={() => setBulkOpen("oferta")} />
          <BulkBtn icon={<ImageOff className="size-3.5" />} label="Borrar fotos" danger onClick={() => setBulkOpen("delete_photos")} />
          <BulkBtn icon={<Trash2 className="size-3.5" />} label="Eliminar" danger onClick={() => setBulkOpen("delete")} />
          <button onClick={clearSelection} className="ml-2 p-1 hover:text-primary" aria-label="Limpiar selección">
            <X className="size-4" />
          </button>
        </div>
      )}

      {bulkOpen && (
        <BulkDialog
          kind={bulkOpen}
          count={selected.size}
          selectedProducts={(data?.rows ?? []).filter((p: any) => selected.has(p.id))}
          categorias={(categorias as string[]) ?? []}
          grupos={(grupos as string[]) ?? []}
          marcas={(marcas as string[]) ?? []}
          onClose={() => setBulkOpen(null)}
          onConfirm={runBulk}
        />
      )}

      {editing && <ProductoModal value={editing} categorias={(categorias as string[]) ?? []} grupos={(grupos as string[]) ?? []} marcas={(marcas as string[]) ?? []} onClose={() => setEditing(null)} onSave={save} />}
      {pesosOpen && <PesosGruposModal grupos={(grupos as string[]) ?? []} onClose={() => setPesosOpen(false)} />}
      {scannerOpen && (
        <BarcodeScannerModal
          onClose={() => setScannerOpen(false)}
          onFindProduct={async (code) => {
            const res = await findByBarcode({ data: { code } });
            return res;
          }}
          onToggleActivo={async (p) => toggleEstado(p)}
          onSearchImages={async (productoId, customQuery) => {
            const res = await searchImages({ data: { productoId, customQuery } });
            return res;
          }}
          onAssignImage={async (productoId, selectedImageUrl, additionalImages) => {
            const res = await assignImage({ data: { productoId, selectedImageUrl, additionalImages } });
            if (res.ok) {
              qc.invalidateQueries({ queryKey: ["admin-productos"] });
              qc.invalidateQueries({ queryKey: ["admin", "productos"] });
            }
            return res;
          }}
          onEditProduct={(p) => {
            setEditing({
              id: p.id,
              nombre: p.nombre ?? "",
              descripcion: p.descripcion ?? "",
              categoria: p.categoria ?? "",
              grupo: p.grupo ?? "",
              marca: p.marca ?? "",
              sku: p.sku ?? "",
              precio: Number(p.precio ?? 0),
              stock: p.stock ?? 0,
              codigo_fabricante: p.codigo_fabricante ?? "",
              precio_vta_sin_iva: p.precio_vta_sin_iva != null ? Number(p.precio_vta_sin_iva) : null,
              image_url: p.image_url ?? "",
              image_webp: p.image_webp ?? "",
              activo: p.activo !== false,
              precio_oferta: p.precio_oferta != null ? Number(p.precio_oferta) : null,
              oferta_hasta: p.oferta_hasta ?? null,
              peso_kg: p.peso_kg != null ? Number(p.peso_kg) : null,
            });
          }}
        />
      )}
    </div>
  );
}

function BulkBtn({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap hover:bg-background/10 ${danger ? "text-destructive" : ""}`}
    >
      {icon} {label}
    </button>
  );
}

function SortHeader({ label, active, dir, onClick, align = "left" }: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  align?: "left" | "right";
}) {
  const Icon = active ? (dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide hover:text-primary ${align === "right" ? "justify-end" : "justify-start"} w-full`}
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <span>{label}</span>
      <Icon className="size-3.5" />
    </button>
  );
}

function ProductAdminCard({ product: p, selected, enOferta, onToggle, onEdit, onDelete, onToggleEstado }: {
  product: any;
  selected: boolean;
  enOferta: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleEstado: () => void;
}) {
  return (
    <article className={`border border-border bg-surface-elevated p-3 ${selected ? "ring-1 ring-primary bg-accent/30" : ""}`}>
      <div className="flex gap-3">
        <label className="pt-1">
          <input type="checkbox" checked={selected} onChange={onToggle} aria-label={`Seleccionar ${p.nombre}`} />
        </label>
        <div className="size-16 shrink-0 bg-muted overflow-hidden">
          <ProductImage webp={p.image_webp} src={p.image_url} alt={p.nombre ?? ""} className="size-full" iconClassName="size-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-medium text-sm leading-snug line-clamp-2">
              {p.nombre}
              {enOferta && <BadgePercent className="inline-block size-3.5 ml-1.5 text-primary" />}
            </h3>
            <button
              type="button"
              onClick={onToggleEstado}
              title={p.activo === false ? "Hacer clic para activar" : "Hacer clic para desactivar"}
              className={`shrink-0 text-[10px] uppercase px-2 py-0.5 cursor-pointer transition-opacity hover:opacity-70 ${p.activo === false ? "bg-muted text-muted-foreground" : "bg-success/15 text-success"}`}
            >
              {p.activo === false ? "Inactivo" : "Activo"}
            </button>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <div>
              <dt className="text-muted-foreground">SKU</dt>
              <dd className="truncate">{p.sku || "-"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Cod. fab.</dt>
              <dd className="truncate">{p.codigo_fabricante || "-"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Precio</dt>
              <dd className="font-medium">{formatARS(Number(enOferta ? p.precio_oferta : p.precio ?? 0))}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Stock</dt>
              <dd className={(p.stock ?? 0) <= 5 ? "font-medium text-warning" : "font-medium"}>{p.stock ?? 0}</dd>
            </div>
          </dl>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2 border-t border-border pt-3">
        <a href={`/productos/${p.id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 text-xs font-medium hover:border-primary hover:text-primary">
          <ExternalLink className="size-3.5" /> Ver
        </a>
        <button onClick={onEdit} className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 text-xs font-medium hover:border-primary hover:text-primary">
          <Edit className="size-3.5" /> Editar
        </button>
        <button onClick={onDelete} className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 text-xs font-medium hover:border-destructive hover:text-destructive">
          <Trash2 className="size-3.5" /> Eliminar
        </button>
      </div>
    </article>
  );
}



// === BULK DIALOG ===

type BulkKind = "categoria" | "grupo" | "marca" | "activo" | "precio" | "stock" | "oferta" | "delete" | "delete_photos" | "group_variants" | "ungroup_variants";

function BulkDialog({ kind, count, selectedProducts, categorias, grupos, marcas, onClose, onConfirm }: {
  kind: BulkKind; count: number;
  selectedProducts: any[];
  categorias: string[]; grupos: string[]; marcas: string[];
  onClose: () => void;
  onConfirm: (payload: any) => Promise<void>;
}) {
  const [categoria, setCategoria] = useState("");
  const [grupo, setGrupo] = useState("");
  const [marca, setMarca] = useState("");
  const [activo, setActivo] = useState(true);
  const [pct, setPct] = useState(0);
  const [stock, setStock] = useState(0);
  const [precioOferta, setPrecioOferta] = useState<number | "">("");
  const [ofertaHasta, setOfertaHasta] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(kind === "delete" || kind === "precio" || kind === "delete_photos");
  const [acked, setAcked] = useState(false);

  const [parentId, setParentId] = useState<number>(() => selectedProducts[0]?.id ?? 0);
  const [parentNombre, setParentNombre] = useState<string>(() => {
    // Sugerir nombre común limpio eliminando medidas típicas al final
    const first = selectedProducts[0]?.nombre || "";
    return first.replace(/\b\d+(\.\d+)?\s*(mm|cm|m|v|w|a|pzs|pz|''|")\b/gi, "").trim();
  });

  // Estado de cada variante con su etiqueta sugerida
  const [variantList, setVariantList] = useState<{ id: number; nombre: string; sku: string; variante_nombre: string; es_principal: boolean }[]>(() => {
    return selectedProducts.map((p, idx) => {
      // Auto-extraer medida (ej: "10MM", "12MM", "1/2")
      const match = p.nombre?.match(/(\d+[\/.]?\d*\s*(?:mm|cm|m|v|w|a|pzs|pz|''|"|pulg))|(?:\b(?:sae|enc\.)?\s*\(?\d+[\/.]?\d*\)?)/i);
      const suggestedLabel = match ? match[0].trim() : (p.sku || `Variante ${idx + 1}`);
      return {
        id: p.id,
        nombre: p.nombre,
        sku: p.sku || "",
        variante_nombre: suggestedLabel,
        es_principal: idx === 0,
      };
    });
  });

  const titles: Record<BulkKind, string> = {
    categoria: "Cambiar categoría", grupo: "Cambiar grupo", marca: "Cambiar marca comercial", activo: "Activar / desactivar",
    precio: "Ajuste de precio por porcentaje", stock: "Establecer stock",
    oferta: "Crear / quitar oferta", delete: "Eliminar productos",
    delete_photos: "Borrar fotos",
    group_variants: "🔗 Agrupar como variantes de un solo producto",
    ungroup_variants: "Desvincular variantes (separar productos)",
  };

  async function go() {
    setBusy(true);
    try {
      let payload: any = null;
      switch (kind) {
        case "categoria": payload = { action: "set_categoria", categoria: categoria || null }; break;
        case "grupo": payload = { action: "set_grupo", grupo: grupo || null }; break;
        case "marca": payload = { action: "set_marca", marca: marca || null }; break;
        case "activo": payload = { action: "set_activo", activo }; break;
        case "precio":
          if (!isFinite(pct) || pct === 0) { toast.error("Ingresá un porcentaje distinto de 0"); setBusy(false); return; }
          payload = { action: "adjust_precio_pct", pct }; break;
        case "stock": payload = { action: "set_stock", stock }; break;
        case "oferta":
          payload = {
            action: "set_oferta",
            precio_oferta: precioOferta === "" ? null : Number(precioOferta),
            oferta_hasta: ofertaHasta ? new Date(ofertaHasta).toISOString() : null,
          };
          break;
        case "delete": payload = { action: "delete" }; break;
        case "delete_photos": payload = { action: "delete_photos" }; break;
        case "group_variants": {
          if (!parentId) {
            toast.error("Seleccioná el producto principal");
            setBusy(false);
            return;
          }
          payload = {
            action: "group_variants",
            parentId,
            parentNombre: parentNombre.trim() || undefined,
            variantes: variantList.map((v) => ({
              id: v.id,
              variante_nombre: v.variante_nombre.trim() || `Variante ${v.id}`,
              es_principal: v.id === parentId,
            })),
          };
          break;
        }
        case "ungroup_variants": {
          payload = { action: "ungroup_variants" };
          break;
        }
      }
      await onConfirm(payload);
    } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-end sm:place-items-center p-2 sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`bg-background border border-border ${kind === "group_variants" ? "max-w-2xl" : "max-w-md"} w-full max-h-[92vh] overflow-auto p-4 sm:p-6`}>
        <h3 className="font-display text-lg mb-1">{titles[kind]}</h3>
        <p className="text-xs text-muted-foreground mb-4">Se aplicará a <strong>{count}</strong> producto{count === 1 ? "" : "s"} seleccionado{count === 1 ? "" : "s"}.</p>

        {kind === "group_variants" && (
          <div className="space-y-4 mb-4">
            <div className="p-3 bg-primary/10 border border-primary/20 text-xs text-foreground space-y-1">
              <p className="font-semibold">¿Cómo funciona?</p>
              <p>El producto principal será el único visible en el catálogo de la tienda. Al hacer click, el comprador podrá elegir entre estas <strong>{count}</strong> medidas/variantes sin saturar el listado.</p>
            </div>

            <div>
              <span className="text-xs uppercase font-medium text-muted-foreground">Nombre público del Producto Principal (opcional)</span>
              <input
                type="text"
                value={parentNombre}
                onChange={(e) => setParentNombre(e.target.value)}
                className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm"
                placeholder="Ej: LLAVE COMBINADA PROFESIONAL"
              />
              <span className="text-[11px] text-muted-foreground">Si lo dejás en blanco, mantendrá el nombre actual del producto principal.</span>
            </div>

            <div>
              <span className="text-xs uppercase font-medium text-muted-foreground block mb-2">Asignar etiqueta / medida a cada producto:</span>
              <div className="border border-border divide-y divide-border max-h-60 overflow-y-auto">
                {variantList.map((item, idx) => {
                  const isParent = item.id === parentId;
                  return (
                    <div key={item.id} className={`p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${isParent ? "bg-accent/40" : ""}`}>
                      <div className="min-w-0 flex-1">
                        <label className="flex items-center gap-2 cursor-pointer font-medium">
                          <input
                            type="radio"
                            name="principal-parent"
                            checked={isParent}
                            onChange={() => setParentId(item.id)}
                          />
                          <span className="truncate">{item.nombre}</span>
                        </label>
                        <span className="text-[10px] text-muted-foreground pl-5">SKU: {item.sku} {isParent && "· (Producto Padre)"}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-muted-foreground">Etiqueta:</span>
                        <input
                          type="text"
                          value={item.variante_nombre}
                          onChange={(e) => {
                            const val = e.target.value;
                            setVariantList((prev) => prev.map((v) => v.id === item.id ? { ...v, variante_nombre: val } : v));
                          }}
                          className="border border-border bg-background px-2 py-1 text-xs w-28 text-center font-bold"
                          placeholder="Ej: 10mm"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {kind === "ungroup_variants" && (
          <div className="mb-4 p-3 border border-border bg-muted/40 text-sm">
            Se desvincularán estos <strong>{count}</strong> productos. Cada uno volverá a ser un producto independiente e individual en la tienda.
          </div>
        )}

        {kind === "categoria" && (
          <label className="block mb-4">
            <span className="text-xs uppercase font-medium text-muted-foreground">Nueva categoría</span>
            <input list="cats-bulk" value={categoria} onChange={(e) => setCategoria(e.target.value)} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm" placeholder="Dejar vacío para limpiar" />
            <datalist id="cats-bulk">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
        )}
        {kind === "grupo" && (
          <label className="block mb-4">
            <span className="text-xs uppercase font-medium text-muted-foreground">Nuevo grupo / familia</span>
            <input list="grupos-bulk" value={grupo} onChange={(e) => setGrupo(e.target.value)} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm" placeholder="Dejar vacío para limpiar" />
            <datalist id="grupos-bulk">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
          </label>
        )}
        {kind === "marca" && (
          <label className="block mb-4">
            <span className="text-xs uppercase font-medium text-muted-foreground">Nueva marca comercial</span>
            <input list="marcas-bulk" value={marca} onChange={(e) => setMarca(e.target.value)} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm" placeholder="Ej: Hamilton, Total, Bremen (o vacío para limpiar)" />
            <datalist id="marcas-bulk">{marcas.map((m) => <option key={m} value={m} />)}</datalist>
          </label>
        )}
        {kind === "activo" && (
          <div className="mb-4 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setActivo(true)} className={`border px-3 py-2 text-sm ${activo ? "border-success bg-success/10 text-success" : "border-border"}`}>Activar</button>
              <button type="button" onClick={() => setActivo(false)} className={`border px-3 py-2 text-sm ${!activo ? "border-foreground bg-muted" : "border-border"}`}>Desactivar</button>
            </div>
            {activo && selectedProducts.some((p) => !p.image_url?.trim() && !p.image_webp?.trim()) && (
              <div className="p-2.5 border border-amber-300 bg-amber-50 text-amber-900 text-xs flex items-start gap-2">
                <AlertTriangle className="size-4 shrink-0 text-amber-600 mt-0.5" />
                <span>Los productos sin imagen cargada no serán activados.</span>
              </div>
            )}
          </div>
        )}
        {kind === "precio" && (
          <>
            <label className="block mb-2">
              <span className="text-xs uppercase font-medium text-muted-foreground">Porcentaje (+ o −)</span>
              <input type="number" step="0.1" min={-90} max={500} value={pct} onChange={(e) => setPct(Number(e.target.value))} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm" />
            </label>
            <p className="text-xs text-muted-foreground mb-4">Ej: <code>10</code> aumenta 10%, <code>-15</code> rebaja 15%. Productos con precio 0 se omiten.</p>
          </>
        )}
        {kind === "stock" && (
          <label className="block mb-4">
            <span className="text-xs uppercase font-medium text-muted-foreground">Stock (absoluto)</span>
            <input type="number" min={0} value={stock} onChange={(e) => setStock(Number(e.target.value))} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm" />
          </label>
        )}
        {kind === "oferta" && (
          <>
            <label className="block mb-3">
              <span className="text-xs uppercase font-medium text-muted-foreground">Precio de oferta (vacío = quitar oferta)</span>
              <input type="number" min={0} step="0.01" value={precioOferta} onChange={(e) => setPrecioOferta(e.target.value === "" ? "" : Number(e.target.value))} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm" />
            </label>
            <label className="block mb-4">
              <span className="text-xs uppercase font-medium text-muted-foreground">Vence el (opcional)</span>
              <input type="datetime-local" value={ofertaHasta} onChange={(e) => setOfertaHasta(e.target.value)} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm" />
            </label>
          </>
        )}
        {kind === "delete" && (
          <div className="mb-4 p-3 border border-destructive/50 bg-destructive/10 text-sm">
            Esta acción <strong>elimina</strong> {count} productos y no se puede deshacer.
          </div>
        )}
        {kind === "delete_photos" && (
          <div className="mb-4 p-3 border border-destructive/50 bg-destructive/10 text-sm">
            Esta acción <strong>elimina todas las fotos</strong> de {count} productos y no se puede deshacer.
          </div>
        )}

        {(kind === "delete" || kind === "precio" || kind === "delete_photos") && (
          <label className="flex items-start gap-2 mb-4 text-xs">
            <input type="checkbox" checked={acked} onChange={(e) => { setAcked(e.target.checked); setConfirm(e.target.checked); }} className="mt-0.5" />
            <span>Confirmo aplicar este cambio a {count} producto{count === 1 ? "" : "s"}.</span>
          </label>
        )}

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm">Cancelar</button>
          <button
            onClick={go}
            disabled={busy || ((kind === "delete" || kind === "precio" || kind === "delete_photos") && !confirm)}
            className={`px-4 py-2 text-sm font-medium ${kind === "delete" || kind === "delete_photos" ? "bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground"} disabled:opacity-50`}
          >
            {busy ? "Aplicando..." : "Aplicar"}
          </button>
        </div>
      </div>
    </div>
  );
}

// === EDIT MODAL ===

function ProductoModal({ value, categorias, grupos, marcas, onClose, onSave }: {
  value: ProductoForm; categorias: string[]; grupos: string[]; marcas: string[];
  onClose: () => void; onSave: (v: ProductoForm) => Promise<void>;
}) {
  const listImages = useServerFn(adminListProductImages);
  const [v, setV] = useState(value);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"info" | "galeria" | "oferta">("info");
  const [showNoImageAlert, setShowNoImageAlert] = useState(false);

  const { data: galleryImages } = useQuery({
    queryKey: ["product-images", v.id],
    queryFn: () => listImages({ data: { producto_id: v.id! } }),
    enabled: Boolean(v.id),
  });

  const hasImage = Boolean(
    v.image_url?.trim() ||
    v.image_webp?.trim() ||
    (galleryImages && galleryImages.some((img: any) => img.url?.trim() || img.url_webp?.trim())),
  );

  useEffect(() => {
    if (hasImage && showNoImageAlert) {
      setShowNoImageAlert(false);
    }
  }, [hasImage, showNoImageAlert]);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-end sm:place-items-center p-2 sm:p-4 overflow-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (v.activo && !hasImage) {
            setShowNoImageAlert(true);
            toast.error("No se puede activar un producto sin imagen cargada. Cargá al menos una foto primero.");
            return;
          }
          setBusy(true);
          try { await onSave(v); } finally { setBusy(false); }
        }}
        className="bg-background border border-border max-w-3xl w-full max-h-[92vh] overflow-auto p-4 sm:p-6 sm:my-8"
      >
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-display text-xl">{v.id ? "Editar producto" : "Nuevo producto"}</h2>
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={v.activo}
              onChange={(e) => {
                const nextActivo = e.target.checked;
                if (nextActivo && !hasImage) {
                  setShowNoImageAlert(true);
                  toast.warning("No se puede activar un producto sin imagen cargada. Cargá al menos una foto en la pestaña Galería.");
                  return;
                }
                setShowNoImageAlert(false);
                setV({ ...v, activo: nextActivo });
              }}
            />
            {v.activo ? "Activo (visible en catálogo)" : "Inactivo (oculto al público)"}
          </label>
        </div>

        {showNoImageAlert && !hasImage && (
          <div className="mt-3 p-3 border border-amber-300 bg-amber-50 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-amber-600" />
              <span>
                <strong>Falta imagen:</strong> Un producto sin imagen cargada no puede estar en estado Activo.
              </span>
            </div>
            {v.id && (
              <button
                type="button"
                onClick={() => setTab("galeria")}
                className="shrink-0 px-2.5 py-1 bg-amber-600 text-white font-semibold rounded hover:bg-amber-700"
              >
                Ir a Galería
              </button>
            )}
          </div>
        )}

        <div className="flex gap-4 border-b border-border mt-3 mb-4 text-sm">
          {(["info", "galeria", "oferta"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`pb-2 -mb-px border-b-2 capitalize ${tab === t ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              {t === "info" ? "Información" : t === "galeria" ? "Galería" : "Oferta"}
            </button>
          ))}
        </div>

        {tab === "info" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre" className="sm:col-span-2" value={v.nombre} onChange={(x) => setV({ ...v, nombre: x })} required />
            <Field label="SKU" value={v.sku} onChange={(x) => setV({ ...v, sku: x })} />
            <Field label="Código fabricante" value={v.codigo_fabricante} onChange={(x) => setV({ ...v, codigo_fabricante: x })} />
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Categoría</span>
              <input list="cats-edit" value={v.categoria} onChange={(e) => setV({ ...v, categoria: e.target.value })} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
              <datalist id="cats-edit">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
            </label>
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Grupo / Familia</span>
              <input list="grupos-edit" value={v.grupo} onChange={(e) => setV({ ...v, grupo: e.target.value })} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
              <datalist id="grupos-edit">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Marca comercial</span>
              <input list="marcas-edit" value={v.marca} onChange={(e) => setV({ ...v, marca: e.target.value })} placeholder="Ej: Hamilton, Total, Bremen, Lusqtoff..." className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
              <datalist id="marcas-edit">{marcas.map((m) => <option key={m} value={m} />)}</datalist>
            </label>
            <Field label="Precio (ARS)" type="number" value={String(v.precio)} onChange={(x) => setV({ ...v, precio: Number(x) })} required />
            <Field label="Precio sin IVA" type="number" value={v.precio_vta_sin_iva != null ? String(v.precio_vta_sin_iva) : ""} onChange={(x) => setV({ ...v, precio_vta_sin_iva: x === "" ? null : Number(x) })} />
            <Field label="Stock" type="number" value={String(v.stock)} onChange={(x) => setV({ ...v, stock: Number(x) })} required />
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Peso (kg) (Opcional)</span>
              <input
                type="number" step="0.01" min={0}
                value={v.peso_kg != null ? String(v.peso_kg) : ""}
                onChange={(e) => setV({ ...v, peso_kg: e.target.value === "" ? null : Number(e.target.value) })}
                className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              />
              <p className="text-[10px] text-muted-foreground mt-0.5">Dejar vacío para usar peso de la categoría</p>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Descripción</span>
              <textarea value={v.descripcion} onChange={(e) => setV({ ...v, descripcion: e.target.value })} rows={4} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
            </label>
          </div>
        )}

        {tab === "galeria" && (
          v.id
            ? <ProductGalleryAdmin
                productoId={v.id}
                onDeactivated={() => setV((prev) => ({ ...prev, image_url: "", image_webp: "", activo: false }))}
              />
            : <div className="text-sm text-muted-foreground p-6 border border-dashed border-border text-center">
                Guardá primero el producto y volvé a esta pestaña para subir imágenes.
              </div>
        )}

        {tab === "oferta" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Precio de oferta"
              type="number"
              value={v.precio_oferta != null ? String(v.precio_oferta) : ""}
              onChange={(x) => setV({ ...v, precio_oferta: x === "" ? null : Number(x) })}
            />
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Vence el</span>
              <input
                type="datetime-local"
                value={v.oferta_hasta ? new Date(v.oferta_hasta).toISOString().slice(0, 16) : ""}
                onChange={(e) => setV({ ...v, oferta_hasta: e.target.value ? new Date(e.target.value).toISOString() : null })}
                className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
              />
            </label>
            <p className="sm:col-span-2 text-xs text-muted-foreground">Dejá ambos vacíos para quitar la oferta. Si no ponés fecha, la oferta queda activa indefinidamente.</p>
          </div>
        )}

        <div className="flex gap-2 mt-6 justify-end">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm">Cerrar</button>
          <button disabled={busy} type="submit" className="bg-primary text-primary-foreground px-5 py-2 text-sm font-medium">{busy ? "..." : "Guardar"}</button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, value, onChange, required, type, className }: { label: string; value: string; onChange: (v: string) => void; required?: boolean; type?: string; className?: string }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      <input type={type ?? "text"} value={value} onChange={(e) => onChange(e.target.value)} required={required} className="w-full mt-1 border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
    </label>
  );
}

function SearchSelect({ placeholder, options, value, onChange }: { placeholder: string; options: string[]; value: string; onChange: (v: string) => void }) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Close on outside click — same reliable pattern as HeaderSearch
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  const filtered = options.filter((o) =>
    o.toLowerCase().includes(search.toLowerCase())
  );

  const handleSelect = (option: string) => {
    onChange(option === value ? "" : option);
    setSearch("");
    setOpen(false);
  };

  return (
    <div className="relative" ref={wrapRef}>
      <div className="relative">
        <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        <input
          type="text"
          placeholder={value ? `✓ ${value}` : placeholder}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          className="w-full pl-9 pr-8 py-2 border border-border bg-background text-sm outline-none focus:border-primary"
        />
        {value ? (
          <button
            type="button"
            onClick={() => { onChange(""); setSearch(""); setOpen(false); }}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-foreground"
            aria-label="Limpiar filtro"
          >
            <X className="size-3.5" />
          </button>
        ) : (
          <ChevronDown className={`size-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none transition-transform ${open ? "rotate-180" : ""}`} />
        )}
      </div>
      {open && options && options.length > 0 && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 border border-border bg-popover shadow-lg max-h-48 overflow-y-auto">
          {!search && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onChange(""); setSearch(""); setOpen(false); }}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-accent ${!value ? "bg-primary/10 text-primary font-medium" : ""}`}
            >
              {!value && <span className="mr-2">✓</span>}
              Todas
            </button>
          )}
          {filtered.length > 0 ? (
            filtered.map((option) => (
              <button
                key={option}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelect(option)}
                className={`w-full text-left px-3 py-2 text-sm hover:bg-accent ${value === option ? "bg-primary/10 text-primary font-medium" : ""}`}
              >
                {value === option && <span className="mr-2">✓</span>}
                {option}
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-xs text-muted-foreground">No encontradas</div>
          )}
        </div>
      )}
    </div>
  );
}

function PesosGruposModal({ grupos, onClose }: { grupos: string[]; onClose: () => void }) {
  const qc = useQueryClient();
  const upsert = useServerFn(adminUpsertGroupWeight);
  const getWeights = useServerFn(getGroupWeights);

  const { data: currentWeights, isLoading } = useQuery({
    queryKey: ["group-weights"],
    queryFn: () => getWeights()
  });

  const [search, setSearch] = useState("");
  const [editingGrupo, setEditingGrupo] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered = grupos.filter(g => g.toLowerCase().includes(search.toLowerCase()));

  async function handleSave(g: string) {
    if (!editVal || isNaN(Number(editVal))) return;
    setBusy(true);
    try {
      await upsert({ data: { grupo: g, peso_kg: Number(editVal) } });
      toast.success("Peso actualizado");
      setEditingGrupo(null);
      qc.invalidateQueries({ queryKey: ["group-weights"] });
    } catch (e: any) {
      toast.error(e.message || "Error al actualizar peso");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-end sm:place-items-center p-2 sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="bg-background border border-border max-w-lg w-full max-h-[92vh] flex flex-col p-4 sm:p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-display text-xl">Pesos por Grupo</h2>
          <button onClick={onClose} className="p-1 hover:text-muted-foreground"><X className="size-5" /></button>
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          Definí el peso promedio (en Kg) que se asignará automáticamente a todos los productos de cada marca o grupo, a menos que un producto tenga un peso específico asignado.
        </p>

        <div className="relative mb-4 shrink-0">
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Buscar grupo..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-border bg-background text-sm outline-none focus:border-primary"
          />
        </div>

        <div className="flex-1 overflow-y-auto border border-border">
          {isLoading ? (
            <div className="p-4 text-center text-sm text-muted-foreground">Cargando pesos...</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-secondary text-secondary-foreground sticky top-0">
                <tr>
                  <th className="px-3 py-2 text-left">Grupo</th>
                  <th className="px-3 py-2 text-right">Peso (Kg)</th>
                  <th className="px-3 py-2 w-16"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(g => {
                  const currentKg = currentWeights?.[g.toLowerCase()] ?? 1.0;
                  const isEditing = editingGrupo === g;
                  return (
                    <tr key={g} className="border-t border-border group hover:bg-accent/30">
                      <td className="px-3 py-2">{g}</td>
                      <td className="px-3 py-2 text-right">
                        {isEditing ? (
                          <input
                            type="number" step="0.1" min="0"
                            autoFocus
                            value={editVal}
                            onChange={(e) => setEditVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleSave(g);
                              if (e.key === "Escape") setEditingGrupo(null);
                            }}
                            className="w-20 text-right border border-border px-2 py-1 text-xs outline-none focus:border-primary"
                          />
                        ) : (
                          <span className={currentWeights?.[g.toLowerCase()] == null ? "text-muted-foreground italic" : ""}>
                            {currentKg}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {isEditing ? (
                          <button disabled={busy} onClick={() => handleSave(g)} className="text-xs text-primary font-medium hover:underline">
                            Guardar
                          </button>
                        ) : (
                          <button onClick={() => { setEditingGrupo(g); setEditVal(String(currentKg)); }} className="text-xs text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground">
                            Editar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-3 py-4 text-center text-muted-foreground text-sm">No se encontraron grupos</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
