import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { normalizeCategoryName, uniqueSortedCategories } from "@/lib/categories";
import { ensureProductClassified, needsClassification } from "@/lib/product-classifier";
import { scoreProductSearch, tokenizeSearch } from "@/lib/search-ranking";
import type { Transportista } from "@/lib/shipping.functions";

async function ensureAdmin(supabase: any, userId: string) {
  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden: admin requerido");
}

export const adminListPedidos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("pedidos")
      .select("id, estado, total, email, nombre, telefono, direccion, envio_total, costo_envio, envio_metodo, transportista, carrier, tracking_number, andreani_tracking_number, notas, created_at, mp_payment_id, payment_method, pedido_items(id, nombre, cantidad, subtotal)")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminUpdatePedidoEstado = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    id: z.string().uuid(),
    estado: z.enum(["pendiente", "pagado", "enviado", "entregado", "cancelado"]),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { error } = await (supabaseAdmin as any)
      .from("pedidos")
      .update({ estado: data.estado })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

import { getZipnovaLabelBase64, listZipnovaShipments, getZipnovaShipment, getZipnovaShipmentTracking } from "@/lib/zipnova";

export const adminGetShippingLabel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ trackingNumber: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const base64 = await getZipnovaLabelBase64(data.trackingNumber);
    return base64;
  });

// Retrocompatibilidad mientras se migra
export const adminGetAndreaniLabel = adminGetShippingLabel;

// --- Dashboard Zipnova (listado, detalle y seguimiento de envíos) ---

export const adminListZipnovaShipments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    page: z.number().int().min(1).optional(),
    perPage: z.number().int().min(1).max(100).optional(),
  }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    return listZipnovaShipments(data.page ?? 1, data.perPage ?? 20);
  });

export const adminGetZipnovaShipmentDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.union([z.string(), z.number()]) }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    return getZipnovaShipment(data.id);
  });

export const adminGetZipnovaShipmentTracking = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.union([z.string(), z.number()]) }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    return getZipnovaShipmentTracking(data.id);
  });

export type AdminShippingRow = {
  id: string;
  transportista: Transportista;
  provincia: string | null;
  costo: number;
  label: string;
  activo: boolean;
  dias_estimados_min: number | null;
  dias_estimados_max: number | null;
};

export const adminListShippingOptions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminShippingRow[]> => {
    await ensureAdmin(context.supabase, context.userId);
    const selectShippingOptions = (client: any) => client
      .from("shipping_options")
      .select("id, transportista, provincia, costo, label, activo, dias_estimados_min, dias_estimados_max")
      .order("transportista")
      .order("provincia", { nullsFirst: true });

    const primary = await selectShippingOptions(context.supabase);
    const result = primary.error ? await selectShippingOptions(supabaseAdmin) : primary;
    if (result.error) {
      console.error("[admin] shipping options load failed", {
        userClientError: primary.error?.message,
        adminClientError: result.error.message,
      });
      throw new Error(result.error.message);
    }
    const data = result.data;
    return (data ?? []).map((row: any) => ({ ...row, costo: Number(row.costo) }));
  });

export const adminUpdateShippingOption = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    id: z.string().uuid(),
    costo: z.number().nonnegative().optional(),
    activo: z.boolean().optional(),
    dias_estimados_min: z.number().int().min(0).nullable().optional(),
    dias_estimados_max: z.number().int().min(0).nullable().optional(),
  }).refine((value) => (
    value.dias_estimados_min == null
    || value.dias_estimados_max == null
    || value.dias_estimados_min <= value.dias_estimados_max
  ), "El minimo de dias no puede ser mayor al maximo.").parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { id, ...patch } = data;
    const { error } = await supabaseAdmin.from("shipping_options").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

let isAutoHealing = false;
let lastAutoHealAt = 0;

async function autoHealUnclassifiedProducts(client: any) {
  const now = Date.now();
  if (isAutoHealing || now - lastAutoHealAt < 30_000) return;
  isAutoHealing = true;
  lastAutoHealAt = now;

  try {
    const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseAdmin : client;
    const { data: pending, error } = await db
      .from("productos")
      .select("id, nombre, categoria, grupo")
      .or("categoria.is.null,categoria.eq.,grupo.is.null,grupo.eq.,categoria.match.[0-9],grupo.match.[0-9]")
      .limit(200);

    if (error || !pending?.length) return;

    const updates = pending
      .filter((p: any) => needsClassification(p.categoria) || needsClassification(p.grupo))
      .map((p: any) => {
        const classified = ensureProductClassified(p);
        return {
          id: p.id,
          categoria: classified.categoria,
          grupo: classified.grupo,
        };
      });

    const chunkSize = 20;
    for (let i = 0; i < updates.length; i += chunkSize) {
      const chunk = updates.slice(i, i + chunkSize);
      await Promise.all(
        chunk.map((u: any) =>
          db
            .from("productos")
            .update({ categoria: u.categoria, grupo: u.grupo })
            .eq("id", u.id),
        ),
      );
    }
  } catch (err) {
    console.warn("[admin] autoHealUnclassifiedProducts error:", err);
  } finally {
    isAutoHealing = false;
  }
}

function healAndPersistPageRows(client: any, rows: any[]): any[] {
  const toPersist: Array<{ id: number; categoria: string; grupo: string }> = [];
  const healed = rows.map((p) => {
    if (!needsClassification(p.categoria) && !needsClassification(p.grupo)) {
      return p;
    }
    const classified = ensureProductClassified(p);
    toPersist.push({
      id: p.id,
      categoria: classified.categoria,
      grupo: classified.grupo,
    });
    return {
      ...p,
      categoria: classified.categoria,
      grupo: classified.grupo,
    };
  });

  if (toPersist.length > 0) {
    const db = process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseAdmin : client;
    void Promise.all(
      toPersist.map((u) =>
        db
          .from("productos")
          .update({ categoria: u.categoria, grupo: u.grupo })
          .eq("id", u.id),
      ),
    ).catch((err) => console.warn("[admin] healAndPersistPageRows error:", err));
  }

  return healed;
}

export const adminListProductos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    q: z.string().max(100).optional().nullable(),
    page: z.number().int().min(1).max(500).optional(),
    cat: z.string().max(100).optional().nullable(),
    grupo: z.string().max(100).optional().nullable(),
    marca: z.string().max(100).optional().nullable(),
    activo: z.enum(["all", "yes", "no"]).optional(),
    conNumeros: z.boolean().optional(),
    sortBy: z.enum(["id", "nombre", "precio", "stock", "erp_updated_at"]).optional(),
    sortDir: z.enum(["asc", "desc"]).optional(),
  }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    void autoHealUnclassifiedProducts(context.supabase);

    const page = data.page ?? 1;
    const pageSize = 30;
    const sortBy = data.sortBy ?? "id";
    const sortDir = data.sortDir ?? "desc";

    const applyFilters = (query: any) => {
      if (data.cat) query = query.eq("categoria", data.cat);
      if (data.grupo) query = query.eq("grupo", data.grupo);
      if (data.marca) query = query.eq("marca", data.marca);
      if (data.activo === "yes") query = query.eq("activo", true);
      if (data.activo === "no") query = query.eq("activo", false);
      if (data.conNumeros) query = query.or("categoria.match.[0-9],grupo.match.[0-9]");
      return query;
    };

    // Búsqueda: ranking por relevancia (nombres que empiezan con el término primero)
    if (data.q) {
      const term = data.q.replace(/[%_,]/g, "\\$&");
      const tokens = tokenizeSearch(data.q);
      let searchQuery = context.supabase
        .from("productos")
        .select("*", { count: "exact" })
        .order(sortBy, { ascending: sortDir === "asc", nullsFirst: false });
      if (sortBy !== "id") searchQuery = searchQuery.order("id", { ascending: false });
      searchQuery = searchQuery.or(`nombre.ilike.%${term}%,sku.ilike.%${term}%,marca.ilike.%${term}%,codigo_fabricante.ilike.%${term}%`);
      searchQuery = applyFilters(searchQuery);
      searchQuery = searchQuery.limit(2000);
      const { data: rows, count, error } = await searchQuery;
      if (error) throw new Error(error.message);
      const all = (rows ?? []) as any[];
      const ranked = all
        .map((p) => ({ p, score: scoreProductSearch(p, tokens) }))
        .sort((a, b) => b.score - a.score);
      const start = (page - 1) * pageSize;
      const pageRows = healAndPersistPageRows(
        context.supabase,
        ranked.slice(start, start + pageSize).map((r) => r.p),
      );
      return {
        rows: pageRows,
        count: count ?? ranked.length,
        page,
        pageSize,
      };
    }

    let q = context.supabase
      .from("productos")
      .select("*", { count: "exact" })
      .order(sortBy, { ascending: sortDir === "asc", nullsFirst: false });
    if (sortBy !== "id") q = q.order("id", { ascending: false });
    q = applyFilters(q);
    q = q.range((page - 1) * pageSize, page * pageSize - 1);
    const { data: rows, count, error } = await q;
    if (error) throw new Error(error.message);
    return {
      rows: healAndPersistPageRows(context.supabase, rows ?? []),
      count: count ?? 0,
      page,
      pageSize,
    };
  });

const productoSchema = z.object({
  id: z.number().int().optional(),
  nombre: z.string().trim().min(1).max(255),
  descripcion: z.string().max(5000).optional().nullable(),
  categoria: z.string().max(100).optional().nullable().transform(normalizeCategoryName),
  grupo: z.string().max(100).optional().nullable(),
  marca: z.string().max(100).optional().nullable(),
  sku: z.string().max(80).optional().nullable(),
  codigo_fabricante: z.string().max(120).optional().nullable(),
  precio_vta_sin_iva: z.number().nonnegative().nullable().optional(),
  precio: z.number().nonnegative(),
  stock: z.number().int(),
  image_url: z.string().max(500).optional().nullable(),
  image_webp: z.string().max(500).optional().nullable(),
  activo: z.boolean().optional(),
  precio_oferta: z.number().nonnegative().nullable().optional(),
  oferta_hasta: z.string().nullable().optional(),
  peso_kg: z.number().nonnegative().nullable().optional(),
});

const NO_IMAGE_ACTIVE_ERROR = "No se puede activar un producto sin imagen cargada. Cargá al menos una foto primero.";

async function getProductIdsWithImages(sb: any, ids: number[]): Promise<Set<number>> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id))));
  if (uniqueIds.length === 0) return new Set();

  const [prodRes, galRes] = await Promise.all([
    sb.from("productos").select("id, image_url, image_webp").in("id", uniqueIds),
    sb.from("product_images").select("producto_id, url, url_webp").in("producto_id", uniqueIds),
  ]);

  if (prodRes.error) throw new Error(prodRes.error.message);
  if (galRes.error) throw new Error(galRes.error.message);

  const result = new Set<number>();
  for (const p of prodRes.data ?? []) {
    if (p.image_url?.trim() || p.image_webp?.trim()) {
      result.add(p.id);
    }
  }
  for (const g of galRes.data ?? []) {
    if (g.url?.trim() || g.url_webp?.trim()) {
      result.add(g.producto_id);
    }
  }
  return result;
}

export const adminUpsertProducto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => productoSchema.parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { id, ...rest } = data;
    const classified = ensureProductClassified({
      nombre: rest.nombre,
      categoria: rest.categoria,
      grupo: rest.grupo,
    });
    const payload = {
      ...rest,
      categoria: classified.categoria,
      grupo: classified.grupo,
    };

    const hasPayloadImg = Boolean(payload.image_url?.trim() || payload.image_webp?.trim());
    if (payload.activo === true) {
      const hasDbImg = id ? (await getProductIdsWithImages(context.supabase, [id])).has(id) : false;
      if (!hasPayloadImg && !hasDbImg) {
        throw new Error(NO_IMAGE_ACTIVE_ERROR);
      }
    } else if (!id && payload.activo == null && !hasPayloadImg) {
      payload.activo = false;
    }

    if (id) {
      const { error } = await context.supabase.from("productos").update(payload).eq("id", id);
      if (error) throw new Error(error.message);
      return { ok: true, id };
    } else {
      const { data: inserted, error } = await context.supabase.from("productos").insert(payload).select("id").single();
      if (error) throw new Error(error.message);
      return { ok: true, id: inserted?.id as number };
    }
  });

export const adminDeleteProducto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("productos").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminToggleProductoActivo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.number().int(), activo: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    if (data.activo === true) {
      const withImages = await getProductIdsWithImages(context.supabase, [data.id]);
      if (!withImages.has(data.id)) {
        throw new Error(NO_IMAGE_ACTIVE_ERROR);
      }
    }
    const { error } = await context.supabase.from("productos").update({ activo: data.activo }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true, id: data.id, activo: data.activo };
  });

export const adminFindProductoByBarcode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ code: z.string().trim().min(1).max(120) }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const code = data.code.trim();
    const cleanCode = code.replace(/[%_,]/g, "\\$&");
    
    // 1. Coincidencia EXACTA con Código de Fabricante (máxima prioridad)
    const { data: mFab, error: errFab } = await context.supabase
      .from("productos")
      .select("id, nombre, sku, codigo_fabricante, precio, stock, activo, categoria, grupo, image_url, image_webp")
      .eq("codigo_fabricante", code)
      .limit(5);

    if (errFab) throw new Error(errFab.message);
    if (mFab && mFab.length > 0) {
      return { matches: mFab };
    }

    // 2. Coincidencia exacta con SKU o código de barras
    const { data: mSku, error: errSku } = await context.supabase
      .from("productos")
      .select("id, nombre, sku, codigo_fabricante, precio, stock, activo, categoria, grupo, image_url, image_webp")
      .eq("sku", code)
      .limit(5);

    if (errSku) throw new Error(errSku.message);
    if (mSku && mSku.length > 0) {
      return { matches: mSku };
    }

    // 3. Coincidencia parcial con código de fabricante
    const { data: partFab, error: errPartFab } = await context.supabase
      .from("productos")
      .select("id, nombre, sku, codigo_fabricante, precio, stock, activo, categoria, grupo, image_url, image_webp")
      .ilike("codigo_fabricante", `%${cleanCode}%`)
      .limit(5);

    if (errPartFab) throw new Error(errPartFab.message);
    if (partFab && partFab.length > 0) {
      return { matches: partFab };
    }

    // 4. Si no hubo coincidencia en código de fabricante, buscar parcial en SKU o Nombre
    const { data: partialMatches, error: partialErr } = await context.supabase
      .from("productos")
      .select("id, nombre, sku, codigo_fabricante, precio, stock, activo, categoria, grupo, image_url, image_webp")
      .or(`sku.ilike.%${cleanCode}%,nombre.ilike.%${cleanCode}%`)
      .limit(5);

    if (partialErr) throw new Error(partialErr.message);
    return { matches: partialMatches ?? [] };
  });

// === BULK ACTIONS ===

const bulkSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set_categoria"), ids: z.array(z.number().int()).min(1).max(500), categoria: z.string().max(100).nullable().transform(normalizeCategoryName) }),
  z.object({ action: z.literal("set_grupo"), ids: z.array(z.number().int()).min(1).max(500), grupo: z.string().max(100).nullable() }),
  z.object({ action: z.literal("set_marca"), ids: z.array(z.number().int()).min(1).max(500), marca: z.string().max(100).nullable() }),
  z.object({ action: z.literal("set_activo"), ids: z.array(z.number().int()).min(1).max(500), activo: z.boolean() }),
  z.object({ action: z.literal("adjust_precio_pct"), ids: z.array(z.number().int()).min(1).max(500), pct: z.number().min(-90).max(500) }),
  z.object({ action: z.literal("set_stock"), ids: z.array(z.number().int()).min(1).max(500), stock: z.number().int().min(0).max(1_000_000) }),
  z.object({
    action: z.literal("set_oferta"),
    ids: z.array(z.number().int()).min(1).max(500),
    precio_oferta: z.number().nonnegative().nullable(),
    oferta_hasta: z.string().nullable(),
  }),
  z.object({ action: z.literal("delete"), ids: z.array(z.number().int()).min(1).max(500) }),
  z.object({ action: z.literal("delete_photos"), ids: z.array(z.number().int()).min(1).max(500) }),
  z.object({
    action: z.literal("group_variants"),
    ids: z.array(z.number().int()).min(1).max(500),
    parentId: z.number().int(),
    parentNombre: z.string().trim().min(1).max(255).optional(),
    variantes: z.array(z.object({
      id: z.number().int(),
      variante_nombre: z.string().trim().min(1).max(100),
      es_principal: z.boolean().optional(),
    })),
  }),
  z.object({
    action: z.literal("ungroup_variants"),
    ids: z.array(z.number().int()).min(1).max(500),
  }),
]);

export const adminBulkProductos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => bulkSchema.parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const sb = context.supabase;

    switch (data.action) {
      case "set_categoria": {
        const { error } = await sb.from("productos").update({ categoria: data.categoria }).in("id", data.ids);
        if (error) throw new Error(error.message);
        return { ok: true, updated: data.ids.length };
      }
      case "set_grupo": {
        const { error } = await sb.from("productos").update({ grupo: data.grupo }).in("id", data.ids);
        if (error) throw new Error(error.message);
        return { ok: true, updated: data.ids.length };
      }
      case "set_marca": {
        const { error } = await sb.from("productos").update({ marca: data.marca }).in("id", data.ids);
        if (error) throw new Error(error.message);
        return { ok: true, updated: data.ids.length };
      }
      case "set_activo": {
        if (data.activo === true) {
          const withImages = await getProductIdsWithImages(sb, data.ids);
          const eligibleIds = data.ids.filter((id) => withImages.has(id));
          const skippedWithoutImage = data.ids.length - eligibleIds.length;
          if (eligibleIds.length === 0) {
            throw new Error("Ninguno de los productos seleccionados tiene imagen cargada. No se pueden activar productos sin foto.");
          }
          const { error } = await sb.from("productos").update({ activo: true }).in("id", eligibleIds);
          if (error) throw new Error(error.message);
          return { ok: true, updated: eligibleIds.length, skippedWithoutImage };
        }
        const { error } = await sb.from("productos").update({ activo: false }).in("id", data.ids);
        if (error) throw new Error(error.message);
        return { ok: true, updated: data.ids.length, skippedWithoutImage: 0 };
      }
      case "set_stock": {
        const { error } = await sb.from("productos").update({ stock: data.stock }).in("id", data.ids);
        if (error) throw new Error(error.message);
        return { ok: true, updated: data.ids.length };
      }
      case "set_oferta": {
        if (data.precio_oferta != null && data.precio_oferta < 0) {
          throw new Error("Precio de oferta inválido");
        }
        const { error } = await sb.from("productos").update({
          precio_oferta: data.precio_oferta,
          oferta_hasta: data.oferta_hasta,
        }).in("id", data.ids);
        if (error) throw new Error(error.message);
        return { ok: true, updated: data.ids.length };
      }
      case "adjust_precio_pct": {
        // Read current prices, compute new, update one by one.
        const { data: rows, error: e1 } = await sb.from("productos").select("id, precio").in("id", data.ids);
        if (e1) throw new Error(e1.message);
        const factor = 1 + data.pct / 100;
        let count = 0;
        for (const r of rows ?? []) {
          const current = Number(r.precio ?? 0);
          if (current <= 0) continue;
          const next = Math.max(0, Math.round(current * factor * 100) / 100);
          const { error } = await sb.from("productos").update({ precio: next }).eq("id", r.id);
          if (error) throw new Error(error.message);
          count++;
        }
        return { ok: true, updated: count };
      }
      case "delete": {
        const { error } = await sb.from("productos").delete().in("id", data.ids);
        if (error) throw new Error(error.message);
        return { ok: true, updated: data.ids.length };
      }
      case "delete_photos": {
        const { error: e1 } = await sb.from("productos").update({ image_url: null, image_webp: null, activo: false }).in("id", data.ids);
        if (e1) throw new Error(e1.message);
        const { error: e2 } = await sb.from("product_images").delete().in("producto_id", data.ids);
        if (e2) throw new Error(e2.message);
        return { ok: true, updated: data.ids.length, deactivated: true };
      }
      case "group_variants": {
        // 1. Si se especificó un nuevo nombre genérico para el producto padre, actualizarlo
        if (data.parentNombre) {
          const { error: pErr } = await sb.from("productos").update({
            nombre: data.parentNombre,
            parent_id: null,
            variante_nombre: null,
            es_variante_principal: false,
          }).eq("id", data.parentId);
          if (pErr) throw new Error(pErr.message);
        } else {
          // Asegurar que el padre tenga parent_id = null
          await sb.from("productos").update({ parent_id: null }).eq("id", data.parentId);
        }

        // 2. Para cada variante asignarle su parent_id y su variante_nombre
        for (const v of data.variantes) {
          const isParent = v.id === data.parentId;
          const { error: vErr } = await sb.from("productos").update({
            parent_id: isParent ? null : data.parentId,
            variante_nombre: v.variante_nombre,
            es_variante_principal: !!v.es_principal,
          }).eq("id", v.id);
          if (vErr) throw new Error(vErr.message);
        }

        return { ok: true, updated: data.variantes.length };
      }
      case "ungroup_variants": {
        const { error: ugErr } = await sb.from("productos").update({
          parent_id: null,
          variante_nombre: null,
          es_variante_principal: false,
        }).in("id", data.ids);
        if (ugErr) throw new Error(ugErr.message);
        return { ok: true, updated: data.ids.length };
      }
    }
  });

const erpImportRowSchema = z.object({
  sku: z.string().trim().min(1).max(80),
  nombre: z.string().trim().min(1).max(255),
  codigo_fabricante: z.string().max(120).optional().nullable(),
  precio_vta_sin_iva: z.number().nonnegative().nullable().optional(),
  precio: z.number().nonnegative(),
  categoria: z.string().max(100).optional().nullable(),
  grupo: z.string().max(100).optional().nullable(),
  stock: z.number().int().optional().nullable(),
  descripcion: z.string().max(5000).optional().nullable(),
  activo: z.boolean().optional().nullable(),
  precio_oferta: z.number().nonnegative().optional().nullable(),
  oferta_hasta: z.string().optional().nullable(),
});

export const adminImportProductosErp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    rows: z.array(erpImportRowSchema).min(1).max(5000),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const sb = context.supabase;
    const importId = crypto.randomUUID();
    const now = new Date().toISOString();
    const skus = data.rows.map((row) => row.sku);
    
    // Fetch all necessary fields to compare
    const { data: existing, error: readError } = await sb
      .from("productos")
      .select("id, sku, nombre, codigo_fabricante, precio_vta_sin_iva, precio, categoria, grupo, stock, descripcion, activo, precio_oferta, oferta_hasta, image_url, image_webp")
      .in("sku", skus);
    if (readError) throw new Error(readError.message);

    const bySku = new Map((existing ?? []).map((row: any) => [row.sku, row]));
    const idsNeedingImageCheck = data.rows
      .filter((row) => row.activo === true)
      .map((row) => bySku.get(row.sku))
      .filter((curr) => curr && !(curr.image_url?.trim() || curr.image_webp?.trim()))
      .map((curr) => curr.id as number);
    const existingIdsWithGallery = await getProductIdsWithImages(sb, idsNeedingImageCheck);

    let created = 0;
    let updated = 0;
    let unchanged = 0;

    function sameNumber(a: unknown, b: unknown) {
      if (a == null && b == null) return true;
      const na = Number(a);
      const nb = Number(b);
      return Number.isFinite(na) && Number.isFinite(nb) && Math.abs(na - nb) < 0.001;
    }

    const inserts: any[] = [];
    const updates: any[] = [];

    for (const row of data.rows) {
      const current = bySku.get(row.sku);

      const payload: any = {
        sku: row.sku,
        nombre: row.nombre,
        codigo_fabricante: row.codigo_fabricante ?? null,
        precio_vta_sin_iva: row.precio_vta_sin_iva ?? null,
        precio: row.precio,
        erp_updated_at: now,
        last_import_id: importId,
      };

      const rawCategoria = row.categoria !== undefined ? row.categoria : current?.categoria;
      const rawGrupo = row.grupo !== undefined ? row.grupo : current?.grupo;
      const shouldClassifyCat = !current || row.categoria !== undefined || needsClassification(current?.categoria);
      const shouldClassifyGrupo = !current || row.grupo !== undefined || needsClassification(current?.grupo);
      const classified = ensureProductClassified({
        nombre: row.nombre,
        categoria: rawCategoria,
        grupo: rawGrupo,
      });

      if (shouldClassifyCat) payload.categoria = classified.categoria;
      if (shouldClassifyGrupo) payload.grupo = classified.grupo;
      if (row.stock !== undefined && row.stock !== null) payload.stock = row.stock;
      if (row.descripcion !== undefined) payload.descripcion = row.descripcion;
      if (row.activo !== undefined && row.activo !== null) payload.activo = row.activo;
      if (row.precio_oferta !== undefined) payload.precio_oferta = row.precio_oferta;
      if (row.oferta_hasta !== undefined) payload.oferta_hasta = row.oferta_hasta;

      if (!current) {
        // Insert: productos nuevos sin imagen no pueden nacer activos
        inserts.push({
          ...payload,
          stock: row.stock ?? 0,
          activo: false,
        });
        created++;
      } else {
        if (payload.activo === true) {
          const hasImage = Boolean(
            current.image_url?.trim() ||
            current.image_webp?.trim() ||
            existingIdsWithGallery.has(current.id),
          );
          if (!hasImage) {
            payload.activo = false;
          }
        }

        // Check if anything changed
        let hasChanges = false;
        if (String(current.nombre ?? "") !== row.nombre) hasChanges = true;
        if (String(current.codigo_fabricante ?? "") !== String(row.codigo_fabricante ?? "")) hasChanges = true;
        if (!sameNumber(current.precio_vta_sin_iva, row.precio_vta_sin_iva)) hasChanges = true;
        if (!sameNumber(current.precio, row.precio)) hasChanges = true;

        if (payload.categoria !== undefined && String(current.categoria ?? "") !== String(payload.categoria ?? "")) hasChanges = true;
        if (payload.grupo !== undefined && String(current.grupo ?? "") !== String(payload.grupo ?? "")) hasChanges = true;
        if (row.stock !== undefined && row.stock !== null && Number(current.stock ?? 0) !== Number(row.stock ?? 0)) hasChanges = true;
        if (row.descripcion !== undefined && String(current.descripcion ?? "") !== String(row.descripcion ?? "")) hasChanges = true;
        if (payload.activo !== undefined && payload.activo !== null && Boolean(current.activo) !== Boolean(payload.activo)) hasChanges = true;
        if (row.precio_oferta !== undefined && !sameNumber(current.precio_oferta, row.precio_oferta)) hasChanges = true;
        if (row.oferta_hasta !== undefined && String(current.oferta_hasta ?? "") !== String(row.oferta_hasta ?? "")) hasChanges = true;

        if (hasChanges) {
          payload.id = current.id;
          // to use upsert safely without nulling other fields, we need to merge the payload with the current state
          // However, since we might miss some required fields for an insert-on-conflict, doing bulk update via upsert can be tricky.
          // Since we know the id, doing multiple updates in parallel chunks is safer and doesn't overwrite unrelated fields.
          updates.push(payload);
          updated++;
        } else {
          unchanged++;
        }
      }
    }

    // Process inserts in chunks of 500
    for (let i = 0; i < inserts.length; i += 500) {
      const chunk = inserts.slice(i, i + 500);
      const { error } = await sb.from("productos").insert(chunk);
      if (error) throw new Error(`Error en insert masivo: ${error.message}`);
    }

    // Process updates
    // Supabase JS doesn't have a bulk update by ID without upsert.
    // We will run updates in parallel with a concurrency limit.
    const chunkSize = 20;
    for (let i = 0; i < updates.length; i += chunkSize) {
      const chunk = updates.slice(i, i + chunkSize);
      await Promise.all(chunk.map(async (u) => {
        const { id, ...updatePayload } = u;
        const { error } = await sb.from("productos").update(updatePayload).eq("id", id);
        if (error) throw new Error(`Error actualizando SKU ${u.sku}: ${error.message}`);
      }));
    }

    return { ok: true, importId, processed: data.rows.length, created, updated, unchanged };
  });

export const adminPreviewImportProductosErp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    rows: z.array(erpImportRowSchema).min(1).max(5000),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const skus = data.rows.map((row) => row.sku);
    const { data: existing, error } = await context.supabase
      .from("productos")
      .select("id, sku, nombre, codigo_fabricante, precio_vta_sin_iva, precio, categoria, grupo, stock, descripcion, activo, precio_oferta, oferta_hasta")
      .in("sku", skus);
    if (error) throw new Error(error.message);

    const bySku = new Map((existing ?? []).map((row: any) => [row.sku, row]));
    const created: typeof data.rows = [];
    const updated: Array<{ row: typeof data.rows[number]; current: any; changes: Array<{ field: string; before: any; after: any }> }> = [];
    let unchanged = 0;

    function sameNumber(a: unknown, b: unknown) {
      if (a == null && b == null) return true;
      const na = Number(a);
      const nb = Number(b);
      return Number.isFinite(na) && Number.isFinite(nb) && Math.abs(na - nb) < 0.001;
    }

    for (const row of data.rows) {
      const current = bySku.get(row.sku);
      const rawCategoria = row.categoria !== undefined ? row.categoria : current?.categoria;
      const rawGrupo = row.grupo !== undefined ? row.grupo : current?.grupo;
      const classified = ensureProductClassified({
        nombre: row.nombre,
        categoria: rawCategoria,
        grupo: rawGrupo,
      });

      if (!current) {
        created.push({
          ...row,
          categoria: classified.categoria,
          grupo: classified.grupo,
        });
        continue;
      }
      const changes = [
        { field: "nombre", before: current.nombre, after: row.nombre, same: String(current.nombre ?? "") === row.nombre },
        { field: "codigo_fabricante", before: current.codigo_fabricante, after: row.codigo_fabricante, same: String(current.codigo_fabricante ?? "") === String(row.codigo_fabricante ?? "") },
        { field: "precio_vta_sin_iva", before: current.precio_vta_sin_iva, after: row.precio_vta_sin_iva, same: sameNumber(current.precio_vta_sin_iva, row.precio_vta_sin_iva) },
        { field: "precio", before: current.precio, after: row.precio, same: sameNumber(current.precio, row.precio) },
      ];

      if (row.categoria !== undefined || needsClassification(current.categoria)) {
        changes.push({ field: "categoria", before: current.categoria, after: classified.categoria, same: String(current.categoria ?? "") === String(classified.categoria ?? "") });
      }
      if (row.grupo !== undefined || needsClassification(current.grupo)) {
        changes.push({ field: "grupo", before: current.grupo, after: classified.grupo, same: String(current.grupo ?? "") === String(classified.grupo ?? "") });
      }
      if (row.stock !== undefined && row.stock !== null) {
        changes.push({ field: "stock", before: current.stock, after: row.stock, same: Number(current.stock ?? 0) === Number(row.stock ?? 0) });
      }
      if (row.descripcion !== undefined) {
        changes.push({ field: "descripcion", before: current.descripcion, after: row.descripcion, same: String(current.descripcion ?? "") === String(row.descripcion ?? "") });
      }
      if (row.activo !== undefined && row.activo !== null) {
        changes.push({ field: "activo", before: current.activo, after: row.activo as any, same: Boolean(current.activo) === Boolean(row.activo) });
      }
      if (row.precio_oferta !== undefined) {
        changes.push({ field: "precio_oferta", before: current.precio_oferta, after: row.precio_oferta, same: sameNumber(current.precio_oferta, row.precio_oferta) });
      }
      if (row.oferta_hasta !== undefined) {
        changes.push({ field: "oferta_hasta", before: current.oferta_hasta, after: row.oferta_hasta, same: String(current.oferta_hasta ?? "") === String(row.oferta_hasta ?? "") });
      }

      const filteredChanges = changes.filter((change) => !change.same).map(({ same, ...change }) => change);

      if (filteredChanges.length) updated.push({ row, current, changes: filteredChanges });
      else unchanged++;
    }

    return { created, updated, unchanged };
  });

export const adminFetchErpCompareData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const allRows: Array<{ sku: string; nombre: string | null; codigo_fabricante: string | null; precio_vta_sin_iva: number | null; precio: number | null; categoria: string | null; grupo: string | null; stock: number | null; descripcion: string | null; activo: boolean | null; precio_oferta: number | null; oferta_hasta: string | null }> = [];
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data, error } = await context.supabase
        .from("productos")
        .select("sku, nombre, codigo_fabricante, precio_vta_sin_iva, precio, categoria, grupo, stock, descripcion, activo, precio_oferta, oferta_hasta")
        .not("sku", "is", null)
        .range(from, from + pageSize - 1);
      if (error) throw new Error(error.message);
      allRows.push(...(data ?? []));
      if (!data || data.length < pageSize) break;
      from += pageSize;
    }
    return allRows;
  });

export const adminExportProductos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    q: z.string().max(100).optional().nullable(),
    cat: z.string().max(100).optional().nullable(),
    grupo: z.string().max(100).optional().nullable(),
    marca: z.string().max(100).optional().nullable(),
    activo: z.enum(["all", "yes", "no"]).optional(),
    conNumeros: z.boolean().optional(),
    ids: z.array(z.number().int()).optional().nullable(),
  }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    let q = context.supabase
      .from("productos")
      .select("id, sku, nombre, codigo_fabricante, precio_vta_sin_iva, precio, stock, categoria, grupo, marca, activo, descripcion, precio_oferta, oferta_hasta, image_url, image_webp")
      .order("id", { ascending: false });

    if (data.ids && data.ids.length > 0) {
      q = q.in("id", data.ids);
    } else {
      if (data.q) {
        const term = data.q.replace(/[%_,]/g, "\\$&");
        q = q.or(`nombre.ilike.%${term}%,sku.ilike.%${term}%,marca.ilike.%${term}%,codigo_fabricante.ilike.%${term}%`);
      }
      if (data.cat) q = q.eq("categoria", data.cat);
      if (data.grupo) q = q.eq("grupo", data.grupo);
      if (data.marca) q = q.eq("marca", data.marca);
      if (data.activo === "yes") q = q.eq("activo", true);
      if (data.activo === "no") q = q.eq("activo", false);
      if (data.conNumeros) q = q.or("categoria.match.[0-9],grupo.match.[0-9]");
    }

    const allRows: any[] = [];
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data: rows, error } = await q.range(from, from + pageSize - 1);
      if (error) throw new Error(error.message);
      allRows.push(...(rows ?? []));
      if (!rows || rows.length < pageSize) break;
      from += pageSize;
    }
    return allRows;
  });

export const adminListMarcas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    cat: z.string().max(100).optional().nullable(),
  }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const allMarcas: string[] = [];
    let from = 0;
    const pageSize = 1000;
    while (true) {
      let q = context.supabase
        .from("productos")
        .select("marca")
        .not("marca", "is", null)
        .not("marca", "eq", "");
      if (data.cat) q = q.eq("categoria", data.cat);
      const { data: rows, error } = await q
        .order("marca")
        .range(from, from + pageSize - 1);
      if (error) {
        console.warn("adminListMarcas error:", error.message);
        return [];
      }
      allMarcas.push(...(rows ?? []).map((p: any) => p.marca));
      if (!rows || rows.length < pageSize) break;
      from += pageSize;
    }
    return [...new Set(allMarcas.filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "es", { sensitivity: "base" })
    );
  });

// === PRODUCT IMAGES (galería) ===

export const adminListProductImages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ producto_id: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { data: rows, error } = await context.supabase
      .from("product_images")
      .select("*")
      .eq("producto_id", data.producto_id)
      .order("orden", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const adminAddProductImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    producto_id: z.number().int(),
    url: z.string().max(500).nullable().optional(),
    url_webp: z.string().max(500).nullable().optional(),
    alt: z.string().max(255).nullable().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { data: max } = await context.supabase
      .from("product_images")
      .select("orden")
      .eq("producto_id", data.producto_id)
      .order("orden", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextOrden = (max?.orden ?? -1) + 1;
    const { data: inserted, error } = await context.supabase
      .from("product_images")
      .insert({
        producto_id: data.producto_id,
        url: data.url ?? null,
        url_webp: data.url_webp ?? null,
        alt: data.alt ?? null,
        orden: nextOrden,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return inserted;
  });

export const adminReorderProductImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    producto_id: z.number().int(),
    items: z.array(z.object({ id: z.string().uuid(), orden: z.number().int().min(0).max(1000) })).max(100),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    for (const it of data.items) {
      const { error } = await context.supabase
        .from("product_images")
        .update({ orden: it.orden })
        .eq("id", it.id)
        .eq("producto_id", data.producto_id);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

function extractStorageKey(url: string | null | undefined, bucket = "product-images"): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const i = url.indexOf(marker);
  if (i < 0) return null;
  return decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
}

export const adminDeleteProductImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    // Leer la fila para conocer el producto y los archivos del bucket asociados.
    const { data: row } = await context.supabase
      .from("product_images")
      .select("producto_id, url, url_webp")
      .eq("id", data.id)
      .maybeSingle();
    const keys = [extractStorageKey(row?.url), extractStorageKey(row?.url_webp)].filter(Boolean) as string[];
    if (keys.length) {
      // Best-effort: si falla la limpieza del storage, igual borramos el registro.
      await context.supabase.storage.from("product-images").remove(keys).catch(() => {});
    }
    const { error } = await context.supabase.from("product_images").delete().eq("id", data.id);
    if (error) throw new Error(error.message);

    let deactivated = false;
    if (row?.producto_id) {
      const { data: remaining, error: remErr } = await context.supabase
        .from("product_images")
        .select("id, url, url_webp")
        .eq("producto_id", row.producto_id);
      if (remErr) throw new Error(remErr.message);

      const hasAnyImage = (remaining ?? []).some(
        (img: any) => Boolean(img.url?.trim() || img.url_webp?.trim()),
      );
      if (!hasAnyImage) {
        const { error: deactErr } = await context.supabase
          .from("productos")
          .update({ image_url: null, image_webp: null, activo: false })
          .eq("id", row.producto_id);
        if (deactErr) throw new Error(deactErr.message);
        deactivated = true;
      }
    }

    return { ok: true, deactivated };
  });

export const adminUpdateProductImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    id: z.string().uuid(),
    url: z.string().max(500).nullable().optional(),
    url_webp: z.string().max(500).nullable().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    // Leer la fila vieja para limpiar archivos del bucket
    const { data: old } = await context.supabase
      .from("product_images")
      .select("url, url_webp, producto_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!old) throw new Error("Imagen no encontrada");
    // Limpiar archivos viejos del storage (best-effort)
    const oldKeys = [extractStorageKey(old.url), extractStorageKey(old.url_webp)].filter(Boolean) as string[];
    if (oldKeys.length) {
      await context.supabase.storage.from("product-images").remove(oldKeys).catch(() => {});
    }
    // Actualizar la fila con las nuevas URLs
    const { error } = await context.supabase
      .from("product_images")
      .update({ url: data.url ?? null, url_webp: data.url_webp ?? null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListCategorias = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("categorias")
      .select("nombre")
      .eq("activo", true)
      .order("orden", { ascending: true, nullsFirst: false })
      .order("nombre", { ascending: true });

    if (!error) return uniqueSortedCategories((data ?? []).map((c: any) => c.nombre));

    console.warn("[admin] categorias table unavailable, falling back to productos", error.message);
    const fallback = await context.supabase
      .from("productos")
      .select("categoria")
      .not("categoria", "is", null)
      .order("categoria")
      .limit(10000);
    if (fallback.error) throw new Error(fallback.error.message);
    return uniqueSortedCategories(fallback.data?.map((p: any) => p.categoria) ?? []);
  });

export const adminListGrupos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    cat: z.string().max(100).optional().nullable(),
  }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const allGrupos: string[] = [];
    let from = 0;
    const pageSize = 1000;
    while (true) {
      let q = context.supabase
        .from("productos")
        .select("grupo")
        .not("grupo", "is", null)
        .not("grupo", "eq", "");
      if (data.cat) q = q.eq("categoria", data.cat);
      const { data: rows, error } = await q
        .order("grupo")
        .range(from, from + pageSize - 1);
      if (error) throw new Error(error.message);
      allGrupos.push(...(rows ?? []).map((p: any) => p.grupo));
      if (!rows || rows.length < pageSize) break;
      from += pageSize;
    }
    return [...new Set(allGrupos.filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "es", { sensitivity: "base" })
    );
  });

export const adminUpsertGroupWeight = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    grupo: z.string().trim().min(1),
    peso_kg: z.number().nonnegative(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { error } = await (supabaseAdmin as any)
      .from("grupo_pesos")
      .upsert({ grupo: data.grupo.toLowerCase(), peso_kg: data.peso_kg }, { onConflict: "grupo" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListUsuarios = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { data: profiles, error } = await context.supabase
      .from("profiles").select("id, nombre, telefono, dni, created_at")
      .order("created_at", { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    const ids = (profiles ?? []).map((p) => p.id);
    const { data: roles } = await context.supabase
      .from("user_roles").select("user_id, role").in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    const roleMap = new Map<string, string[]>();
    (roles ?? []).forEach((r) => {
      const arr = roleMap.get(r.user_id) ?? [];
      arr.push(r.role);
      roleMap.set(r.user_id, arr);
    });
    return (profiles ?? []).map((p) => ({ ...p, roles: roleMap.get(p.id) ?? ["user"] }));
  });

export const adminToggleAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    user_id: z.string().uuid(),
    make_admin: z.boolean(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    if (data.make_admin) {
      const { error } = await context.supabase.from("user_roles").insert({ user_id: data.user_id, role: "admin" });
      if (error && !error.message.includes("duplicate")) throw new Error(error.message);
    } else {
      const { error } = await context.supabase.from("user_roles").delete().eq("user_id", data.user_id).eq("role", "admin");
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const adminMetrics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    mes: z.number().int().min(1).max(12).optional().nullable(),
    anio: z.number().int().min(2000).max(2100).optional().nullable(),
  }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    
    let startDate: Date;
    let endDate: Date;
    let prevStartDate: Date;
    let prevEndDate: Date;

    const now = new Date();
    
    if (data.mes || data.anio) {
      const year = data.anio ?? now.getFullYear();
      if (data.mes) {
        startDate = new Date(year, data.mes - 1, 1);
        endDate = new Date(year, data.mes, 1);
        prevStartDate = new Date(year, data.mes - 2, 1);
        prevEndDate = startDate;
      } else {
        startDate = new Date(year, 0, 1);
        endDate = new Date(year + 1, 0, 1);
        prevStartDate = new Date(year - 1, 0, 1);
        prevEndDate = startDate;
      }
    } else {
      endDate = new Date();
      startDate = new Date();
      startDate.setDate(startDate.getDate() - 30);
      
      prevEndDate = new Date(startDate);
      prevStartDate = new Date(startDate);
      prevStartDate.setDate(prevStartDate.getDate() - 30);
    }
    
    const hoyInicio = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [
      { data: pedidosAct },
      { data: pedidosPrev },
      { data: pedidosHoy },
      { count: usuariosCount },
    ] = await Promise.all([
      context.supabase.from("pedidos").select("id, total, estado, pedido_items(nombre, cantidad)").gte("created_at", startDate.toISOString()).lt("created_at", endDate.toISOString()),
      context.supabase.from("pedidos").select("id, total, estado").gte("created_at", prevStartDate.toISOString()).lt("created_at", prevEndDate.toISOString()),
      context.supabase.from("pedidos").select("id, total, estado").gte("created_at", hoyInicio.toISOString()),
      context.supabase.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", startDate.toISOString()).lt("created_at", endDate.toISOString()),
    ]);

    const pedidosValidos = (pedidosAct ?? []).filter((p) => p.estado !== "cancelado");
    const ventas = pedidosValidos.reduce((a, b) => a + Number(b.total), 0);
    const pedidosCount = pedidosValidos.length;
    const ticketPromedio = pedidosCount > 0 ? ventas / pedidosCount : 0;

    const ventasAnterior = (pedidosPrev ?? []).filter((p) => p.estado !== "cancelado").reduce((a, b) => a + Number(b.total), 0);
    const ventasHoy = (pedidosHoy ?? []).filter((p) => p.estado !== "cancelado").reduce((a, b) => a + Number(b.total), 0);

    let crecimientoPct = 0;
    if (ventasAnterior > 0) {
      crecimientoPct = ((ventas - ventasAnterior) / ventasAnterior) * 100;
    } else if (ventas > 0) {
      crecimientoPct = 100;
    }

    const productSales: Record<string, number> = {};
    for (const pedido of pedidosValidos) {
      for (const item of (pedido.pedido_items ?? [])) {
         productSales[item.nombre] = (productSales[item.nombre] ?? 0) + Number(item.cantidad);
      }
    }
    
    const topProductos = Object.entries(productSales)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 103)
      .map(([nombre, cantidad]) => ({ nombre, cantidad }));

    return {
      ventas,
      ventasHoy,
      crecimientoPct,
      nuevosUsuarios: usuariosCount ?? 0,
      topProductos,
      pedidosCount,
      ticketPromedio,
    };
  });

export const adminSearchProductImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    productoId: z.number().int(),
    customQuery: z.string().optional()
  }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const apiKey = process.env.SERPER_API_KEY;
    if (!apiKey) {
      throw new Error("SERPER_API_KEY no está configurada en el servidor.");
    }

    const { data: producto, error: prodErr } = await context.supabase
      .from("productos")
      .select("id, nombre, sku, codigo_fabricante, categoria, grupo, image_url, image_webp")
      .eq("id", data.productoId)
      .single();

    if (prodErr || !producto) {
      throw new Error(prodErr?.message || "Producto no encontrado.");
    }

    const query = data.customQuery?.trim() || `${producto.nombre || ""} ${producto.codigo_fabricante || ""} herramientas`.trim();

    const response = await fetch("https://google.serper.dev/images", {
      method: "POST",
      headers: {
        "X-API-KEY": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ q: query }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Error en el buscador de imágenes: ${response.status} - ${errText}`);
    }

    const result = await response.json();
    const images: any[] = result.images || [];

    if (images.length === 0) {
      return { ok: false, images: [], query, message: "No se encontraron imágenes para este producto." };
    }

    // Filtrar válidas y conservar el orden natural de relevancia
    const validImages = images.filter((img: any) => img.imageUrl && img.imageUrl.startsWith("http"));

    // Retornar hasta 10 candidatos para que el usuario elija
    const candidates = validImages.slice(0, 10).map((img: any, idx: number) => ({
      id: idx,
      imageUrl: img.imageUrl,
      title: img.title || "",
      source: img.source || img.domain || "",
      link: img.link || "",
    }));

    return {
      ok: true,
      query,
      images: candidates,
    };
  });

export const adminAssignProductImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    productoId: z.number().int(),
    selectedImageUrl: z.string().url(),
    additionalImages: z.array(z.string().url()).optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);

    const { data: producto, error: prodErr } = await context.supabase
      .from("productos")
      .select("id, nombre")
      .eq("id", data.productoId)
      .single();

    if (prodErr || !producto) {
      throw new Error(prodErr?.message || "Producto no encontrado.");
    }

    // 1. Actualizar foto principal del producto
    const { error: updateErr } = await context.supabase
      .from("productos")
      .update({
        image_url: data.selectedImageUrl,
        image_webp: data.selectedImageUrl,
        erp_updated_at: new Date().toISOString(),
      })
      .eq("id", data.productoId);

    if (updateErr) throw new Error(updateErr.message);

    // 2. Si se mandaron imágenes adicionales o la principal, guardar en product_images
    const allImages = [data.selectedImageUrl, ...(data.additionalImages || [])];
    const uniqueImages = [...new Set(allImages)];

    const galleryInserts = uniqueImages.map((url, idx) => ({
      producto_id: data.productoId,
      url,
      url_webp: url,
      alt: producto.nombre,
      orden: idx,
    }));

    // Opcional: limpiar anteriores o agregar
    await context.supabase.from("product_images").insert(galleryInserts);

    return {
      ok: true,
      imageUrl: data.selectedImageUrl,
      message: "¡Foto aprobada y guardada con éxito!",
    };
  });

// Retrocompatibilidad
export const adminAutoFetchProductImage = adminSearchProductImages;


