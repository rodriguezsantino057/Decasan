-- Clasificación automática de Categoría y Grupo para productos nuevos o sin clasificar.
-- Se ejecuta automáticamente ante cualquier INSERT o UPDATE en public.productos
-- (incluso cargas externas desde ERP) cuando categoría o grupo falten, estén vacíos o sean numéricos.

CREATE OR REPLACE FUNCTION public.classify_product_category_and_group(p_nombre text)
RETURNS TABLE(categoria text, grupo text)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_raw text;
  v_norm text;
  v_words text[];
  v_w text;
  v_first_word text;
  v_last_char text;
BEGIN
  v_raw := coalesce(p_nombre, '');
  v_norm := lower(v_raw);
  v_norm := translate(
    v_norm,
    'áàâäãåéèêëíìîïóòôöõúùûüñçÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇ',
    'aaaaaaeeeeiiiiooooouuuuncaaaaaaeeeeiiiiooooouuuunc'
  );
  v_norm := regexp_replace(v_norm, '[^a-z0-9]+', ' ', 'g');
  v_norm := btrim(v_norm);

  IF v_norm = '' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Herramientas y Accesorios'::text;
    RETURN;
  END IF;

  v_norm := ' ' || v_norm || ' ';

  -- === Herramientas Eléctricas ("H. Eléctricas") ===
  IF v_norm LIKE '% amoladora%' OR v_norm LIKE '% esmeriladora%' OR v_norm LIKE '% esmeril angular%' OR v_norm LIKE '% esmeril de banco%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Amoladoras'::text; RETURN;
  ELSIF v_norm LIKE '% rotomartillo%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Rotomartillos'::text; RETURN;
  ELSIF v_norm LIKE '% martillo demoledor%' OR v_norm LIKE '% demoledor%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Demoledores'::text; RETURN;
  ELSIF v_norm LIKE '% taladro%' OR v_norm LIKE '% agujereadora%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Taladros'::text; RETURN;
  ELSIF v_norm LIKE '% atornillador electrico%' OR v_norm LIKE '% atornillador inalambrico%' OR v_norm LIKE '% atornillador bateria%' OR v_norm LIKE '% atornillador drywall%' OR v_norm LIKE '% atornillador impacto%' OR v_norm LIKE '% atornillador%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Atornilladores'::text; RETURN;
  ELSIF v_norm LIKE '% llave de impacto%' OR v_norm LIKE '% llave impacto%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Llaves de Impacto'::text; RETURN;
  ELSIF v_norm LIKE '% sierra circular%' OR v_norm LIKE '% sierra caladora%' OR v_norm LIKE '% sierra ingletadora%' OR v_norm LIKE '% sierra sensitiva%' OR v_norm LIKE '% sierra sable%' OR v_norm LIKE '% sierra de banco%' OR v_norm LIKE '% sierra sin fin%' OR v_norm LIKE '% caladora%' OR v_norm LIKE '% ingletadora%' OR v_norm LIKE '% sensitiva%' OR v_norm LIKE '% serrucho electrico%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Sierras e Ingletadoras'::text; RETURN;
  ELSIF v_norm LIKE '% soldadora%' OR v_norm LIKE '% inverter%' OR v_norm LIKE '% soldador arco%' OR v_norm LIKE '% soldador mig%' OR v_norm LIKE '% soldador tig%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Soldadoras'::text; RETURN;
  ELSIF v_norm LIKE '% compresor%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Compresores'::text; RETURN;
  ELSIF v_norm LIKE '% generador%' OR v_norm LIKE '% grupo electrogeno%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Generadores'::text; RETURN;
  ELSIF v_norm LIKE '% cepillo electrico%' OR v_norm LIKE '% garlopa electrica%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Cepillos Eléctricos'::text; RETURN;
  ELSIF v_norm LIKE '% lijadora%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Lijadoras'::text; RETURN;
  ELSIF v_norm LIKE '% fresadora%' OR v_norm LIKE '% rebajador%' OR v_norm LIKE '% router%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Fresadoras'::text; RETURN;
  ELSIF v_norm LIKE '% pistola de calor%' OR v_norm LIKE '% pistola calor%' OR v_norm LIKE '% pistola de pintar%' OR v_norm LIKE '% pistola pintar%' OR v_norm LIKE '% pistola encoladora%' OR v_norm LIKE '% pistola silicona%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Pistolas'::text; RETURN;
  ELSIF v_norm LIKE '% minitorno%' OR v_norm LIKE '% dremel%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Minitornos'::text; RETURN;
  ELSIF v_norm LIKE '% lustradora%' OR v_norm LIKE '% pulidora%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Pulidoras'::text; RETURN;
  ELSIF v_norm LIKE '% hormigonera%' OR v_norm LIKE '% mezcladora cemento%' THEN
    RETURN QUERY SELECT 'H. Eléctricas'::text, 'Hormigoneras'::text; RETURN;

  -- === Jardín ("Jardín") ===
  ELSIF v_norm LIKE '% motosierra%' OR v_norm LIKE '% electrosierra%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Motosierras'::text; RETURN;
  ELSIF v_norm LIKE '% desmalezadora%' OR v_norm LIKE '% bordeadora%' OR v_norm LIKE '% motoguadana%' OR v_norm LIKE '% cortacerco%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Desmalezadoras y Bordeadora'::text; RETURN;
  ELSIF v_norm LIKE '% cortadora de cesped%' OR v_norm LIKE '% cortadora cesped%' OR v_norm LIKE '% tractor cortacesped%' OR v_norm LIKE '% rapicort%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Cortadoras de Césped'::text; RETURN;
  ELSIF v_norm LIKE '% sopladora%' OR v_norm LIKE '% aspiradora%' OR v_norm LIKE '% aspirador%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Sopladoras y Aspiradoras'::text; RETURN;
  ELSIF v_norm LIKE '% hidrolavadora%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Hidrolavadoras'::text; RETURN;
  ELSIF v_norm LIKE '% manguera%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Mangueras'::text; RETURN;
  ELSIF v_norm LIKE '% pulverizador%' OR v_norm LIKE '% fumigador%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Pulverizadores'::text; RETURN;
  ELSIF v_norm LIKE '% ahoyadora%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Ahoyadoras'::text; RETURN;
  ELSIF v_norm LIKE '% pala %' OR v_norm LIKE '% palita%' OR v_norm LIKE '% pico %' OR v_norm LIKE '% rastrillo%' OR v_norm LIKE '% hacha%' OR v_norm LIKE '% machete%' OR v_norm LIKE '% tijera de podar%' OR v_norm LIKE '% tijera poda%' OR v_norm LIKE '% podadora%' OR v_norm LIKE '% azada%' OR v_norm LIKE '% horquilla%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Herramientas de Jardín'::text; RETURN;
  ELSIF v_norm LIKE '% maceta%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Macetas'::text; RETURN;
  ELSIF v_norm LIKE '% aspersor%' OR v_norm LIKE '% riego%' OR v_norm LIKE '% regador%' OR v_norm LIKE '% lanza riego%' OR v_norm LIKE '% pistola riego%' OR v_norm LIKE '% acople manguera%' OR v_norm LIKE '% acople rapido manguera%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Riego'::text; RETURN;
  ELSIF v_norm LIKE '% tanza%' OR v_norm LIKE '% carretel%' THEN
    RETURN QUERY SELECT 'Jardín'::text, 'Accesorios de Jardín'::text; RETURN;

  -- === Automotor ("Automotor") ===
  ELSIF v_norm LIKE '% bateria auto%' OR v_norm LIKE '% cargador de bateria%' OR v_norm LIKE '% cargador bateria%' OR v_norm LIKE '% arrancador%' THEN
    RETURN QUERY SELECT 'Automotor'::text, 'Baterías'::text; RETURN;
  ELSIF v_norm LIKE '% crique carrito%' OR v_norm LIKE '% crique botella%' OR v_norm LIKE '% crique hidraulico%' OR v_norm LIKE '% crique tijera%' OR v_norm LIKE '% crique%' OR v_norm LIKE '% gato hidraulico%' THEN
    RETURN QUERY SELECT 'Automotor'::text, 'Criques'::text; RETURN;
  ELSIF v_norm LIKE '% llave cruz%' THEN
    RETURN QUERY SELECT 'Automotor'::text, 'Llaves Cruz'::text; RETURN;
  ELSIF v_norm LIKE '% aceite%' OR v_norm LIKE '% lubricante%' OR v_norm LIKE '% wd40%' OR v_norm LIKE '% wd 40%' OR v_norm LIKE '% grasa %' THEN
    RETURN QUERY SELECT 'Automotor'::text, 'Aceites y Lubricantes'::text; RETURN;
  ELSIF v_norm LIKE '% sacabujia%' OR v_norm LIKE '% bujia%' THEN
    RETURN QUERY SELECT 'Automotor'::text, 'Bujías'::text; RETURN;
  ELSIF v_norm LIKE '% inflador%' OR v_norm LIKE '% manometro neumatico%' OR v_norm LIKE '% calibrador neumatico%' THEN
    RETURN QUERY SELECT 'Automotor'::text, 'Infladores y Arrancadores'::text; RETURN;
  ELSIF v_norm LIKE '% filtro aceite%' OR v_norm LIKE '% filtro aire%' OR v_norm LIKE '% filtro combustible%' OR v_norm LIKE '% filtro %' THEN
    RETURN QUERY SELECT 'Automotor'::text, 'Filtros'::text; RETURN;
  ELSIF v_norm LIKE '% correa %' THEN
    RETURN QUERY SELECT 'Automotor'::text, 'Correas'::text; RETURN;
  ELSIF v_norm LIKE '% eslinga%' OR v_norm LIKE '% malacate%' OR v_norm LIKE '% aparejo%' OR v_norm LIKE '% tensor carga%' OR v_norm LIKE '% zuncho%' THEN
    RETURN QUERY SELECT 'Automotor'::text, 'Eslingas y Sujeción'::text; RETURN;

  -- === Sanitarios e instalaciones ("Sanitarios e instalaciones") ===
  ELSIF v_norm LIKE '% griferia%' OR v_norm LIKE '% canilla%' OR v_norm LIKE '% monocomando%' OR v_norm LIKE '% mezcladora%' OR v_norm LIKE '% ducha%' OR v_norm LIKE '% duchador%' OR v_norm LIKE '% flor de ducha%' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'Griferías'::text; RETURN;
  ELSIF v_norm LIKE '% bomba de agua%' OR v_norm LIKE '% bomba sumergible%' OR v_norm LIKE '% bomba centrifuga%' OR v_norm LIKE '% bomba periferica%' OR v_norm LIKE '% bomba presurizadora%' OR v_norm LIKE '% motobomba%' OR v_norm LIKE '% electrobomba%' OR v_norm LIKE '% bomba %' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'Bombas de Agua'::text; RETURN;
  ELSIF v_norm LIKE '% termofusora%' OR v_norm LIKE '% termofusion%' OR v_norm LIKE '% boquilla termofusion%' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'Termofusión'::text; RETURN;
  ELSIF v_norm LIKE '% valvula%' OR v_norm LIKE '% llave de paso%' OR v_norm LIKE '% llave esferica%' OR v_norm LIKE '% flotante%' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'Válvulas'::text; RETURN;
  ELSIF v_norm LIKE '% cano %' OR v_norm LIKE '% caneria%' OR v_norm LIKE '% tubo pvc%' OR v_norm LIKE '% tubo ppn%' OR v_norm LIKE '% tubo agua%' OR v_norm LIKE '% tubo gas%' OR v_norm LIKE '% tubo termofusion%' OR v_norm LIKE '% flexible %' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'Caños y Flexibles'::text; RETURN;
  ELSIF v_norm LIKE '% codo %' OR v_norm LIKE '% te pvc%' OR v_norm LIKE '% te ppn%' OR v_norm LIKE '% te fusion%' OR v_norm LIKE '% te galvanizad%' OR v_norm LIKE '% te rosca%' OR v_norm LIKE '% te bronce%' OR v_norm LIKE '% te polipropileno%' OR v_norm LIKE '% cupla%' OR v_norm LIKE '% buje reduccion%' OR v_norm LIKE '% niple%' OR v_norm LIKE '% union doble%' OR v_norm LIKE '% acople%' OR v_norm LIKE '% reduccion%' OR v_norm LIKE '% tapon %' OR v_norm LIKE '% montura%' OR v_norm LIKE '% brida%' OR v_norm LIKE '% ramal%' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'Conexiones'::text; RETURN;
  ELSIF v_norm LIKE '% sifon%' OR v_norm LIKE '% sopapa%' OR v_norm LIKE '% rejilla%' OR v_norm LIKE '% desague%' OR v_norm LIKE '% pileta de patio%' OR v_norm LIKE '% camara septica%' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'Desagües'::text; RETURN;
  ELSIF v_norm LIKE '% oring%' OR v_norm LIKE '% o ring%' OR v_norm LIKE '% junta %' OR v_norm LIKE '% reten %' OR v_norm LIKE '% cuerito%' OR v_norm LIKE '% teflon%' OR v_norm LIKE '% sella rosca%' OR v_norm LIKE '% cinta teflon%' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'O-Rings y Juntas'::text; RETURN;
  ELSIF v_norm LIKE '% tanque de agua%' OR v_norm LIKE '% tanque agua%' OR v_norm LIKE '% cisterna%' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'Tanques de Agua'::text; RETURN;
  ELSIF v_norm LIKE '% inodoro%' OR v_norm LIKE '% bidet%' OR v_norm LIKE '% bacha%' OR v_norm LIKE '% lavatorio%' OR v_norm LIKE '% mingitorio%' OR v_norm LIKE '% mochila inodoro%' OR v_norm LIKE '% asiento inodoro%' OR v_norm LIKE '% tapa inodoro%' OR v_norm LIKE '% vanitory%' OR v_norm LIKE '% pileta cocina%' OR v_norm LIKE '% sanitario%' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'Sanitarios'::text; RETURN;
  ELSIF v_norm LIKE '% calefon%' OR v_norm LIKE '% termotanque%' OR v_norm LIKE '% estufa%' OR v_norm LIKE '% calefactor%' THEN
    RETURN QUERY SELECT 'Sanitarios e instalaciones'::text, 'Calefacción y Agua Caliente'::text; RETURN;

  -- === Materiales Eléctricos ("Materiales Eléctricos") ===
  ELSIF v_norm LIKE '% cable %' OR v_norm LIKE '% cablecanal%' OR v_norm LIKE '% canaleta%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Cables y Canaletas'::text; RETURN;
  ELSIF v_norm LIKE '% lampara%' OR v_norm LIKE '% foco%' OR v_norm LIKE '% reflector%' OR v_norm LIKE '% farol%' OR v_norm LIKE '% liston led%' OR v_norm LIKE '% tubo led%' OR v_norm LIKE '% plafon%' OR v_norm LIKE '% aplique%' OR v_norm LIKE '% tortuga%' OR v_norm LIKE '% guirnalda%' OR v_norm LIKE '% iluminacion%' OR v_norm LIKE '% led %' OR v_norm LIKE '% velador%' OR v_norm LIKE '% linterna%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Iluminación'::text; RETURN;
  ELSIF v_norm LIKE '% termica%' OR v_norm LIKE '% disyuntor%' OR v_norm LIKE '% termomagnetica%' OR v_norm LIKE '% diferencial%' OR v_norm LIKE '% guardamotor%' OR v_norm LIKE '% contactor%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Térmicas y Disyuntores'::text; RETURN;
  ELSIF v_norm LIKE '% interruptor%' OR v_norm LIKE '% llave de luz%' OR v_norm LIKE '% tecla %' OR v_norm LIKE '% pulsador%' OR v_norm LIKE '% dimmer%' OR v_norm LIKE '% fotocelula%' OR v_norm LIKE '% temporizador%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Llaves y Puntos'::text; RETURN;
  ELSIF v_norm LIKE '% tomacorriente%' OR v_norm LIKE '% toma %' OR v_norm LIKE '% enchufe%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Tomas y Enchufes'::text; RETURN;
  ELSIF v_norm LIKE '% prolongador%' OR v_norm LIKE '% zapatilla electrica%' OR v_norm LIKE '% zapatilla %' OR v_norm LIKE '% alargue%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Prolongadores'::text; RETURN;
  ELSIF v_norm LIKE '% caja rectangular%' OR v_norm LIKE '% caja octogonal%' OR v_norm LIKE '% caja estanca%' OR v_norm LIKE '% caja embutir%' OR v_norm LIKE '% caja exterior%' OR v_norm LIKE '% caja termica%' OR v_norm LIKE '% gabinete%' OR v_norm LIKE '% tablero%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Cajas Eléctricas'::text; RETURN;
  ELSIF v_norm LIKE '% bastidor%' OR v_norm LIKE '% modulo %' OR v_norm LIKE '% tapa bastidor%' OR v_norm LIKE '% tapa ciega%' OR v_norm LIKE '% kalop%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Módulos y Bastidores'::text; RETURN;
  ELSIF v_norm LIKE '% cinta aisladora%' OR v_norm LIKE '% cinta aislante%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Cintas Aisladoras'::text; RETURN;
  ELSIF v_norm LIKE '% ficha macho%' OR v_norm LIKE '% ficha hembra%' OR v_norm LIKE '% ficha adaptador%' OR v_norm LIKE '% adaptador electrico%' OR v_norm LIKE '% ficha %' OR v_norm LIKE '% portalamp%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Fichas Eléctricas'::text; RETURN;
  ELSIF v_norm LIKE '% bornera%' OR v_norm LIKE '% terminal electrico%' OR v_norm LIKE '% terminal pala%' OR v_norm LIKE '% terminal ojal%' OR v_norm LIKE '% terminal pin%' OR v_norm LIKE '% terminal %' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Terminales'::text; RETURN;
  ELSIF v_norm LIKE '% tester%' OR v_norm LIKE '% multimetro%' OR v_norm LIKE '% pinza amperometrica%' OR v_norm LIKE '% buscapolo%' OR v_norm LIKE '% busca polo%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Instrumentos de Medición'::text; RETURN;
  ELSIF v_norm LIKE '% precinto%' OR v_norm LIKE '% grampa cable%' THEN
    RETURN QUERY SELECT 'Materiales Eléctricos'::text, 'Precintos y Sujeción'::text; RETURN;

  -- === Materiales ("Materiales") ===
  ELSIF v_norm LIKE '% cemento%' OR v_norm LIKE '% cal %' OR v_norm LIKE '% arena%' OR v_norm LIKE '% yeso%' OR v_norm LIKE '% revoque%' OR v_norm LIKE '% pastina%' OR v_norm LIKE '% mezcla%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Áridos y Cementos'::text; RETURN;
  ELSIF v_norm LIKE '% ladrillo%' OR v_norm LIKE '% bloque %' OR v_norm LIKE '% vigueta%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Ladrillos'::text; RETURN;
  ELSIF v_norm LIKE '% pegamento%' OR v_norm LIKE '% adhesivo%' OR v_norm LIKE '% silicona%' OR v_norm LIKE '% sellador%' OR v_norm LIKE '% masilla%' OR v_norm LIKE '% poxipol%' OR v_norm LIKE '% poxiran%' OR v_norm LIKE '% fastix%' OR v_norm LIKE '% suprabond%' OR v_norm LIKE '% tecbond%' OR v_norm LIKE '% cola vinilica%' OR v_norm LIKE '% espuma poliuretano%' OR v_norm LIKE '% anclaje quimico%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Pegamentos y Selladores'::text; RETURN;
  ELSIF v_norm LIKE '% membrana%' OR v_norm LIKE '% asfaltica%' OR v_norm LIKE '% impermeabilizante%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Membranas'::text; RETURN;
  ELSIF v_norm LIKE '% pintura%' OR v_norm LIKE '% esmalte%' OR v_norm LIKE '% barniz%' OR v_norm LIKE '% latex%' OR v_norm LIKE '% sintetico%' OR v_norm LIKE '% acrilico%' OR v_norm LIKE '% aerosol%' OR v_norm LIKE '% impregnante%' OR v_norm LIKE '% convertidor%' OR v_norm LIKE '% antioxido%' OR v_norm LIKE '% enduidos%' OR v_norm LIKE '% enduido%' OR v_norm LIKE '% lasur%' OR v_norm LIKE '% cetol%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Pinturas'::text; RETURN;
  ELSIF v_norm LIKE '% thinner%' OR v_norm LIKE '% aguarras%' OR v_norm LIKE '% solvente%' OR v_norm LIKE '% removedor%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Solventes'::text; RETURN;
  ELSIF v_norm LIKE '% rodillo%' OR v_norm LIKE '% pincel%' OR v_norm LIKE '% pinceleta%' OR v_norm LIKE '% bandeja pintor%' OR v_norm LIKE '% cinta pintor%' OR v_norm LIKE '% cinta enmascarar%' OR v_norm LIKE '% cinta papel%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Accesorios para Pintar'::text; RETURN;
  ELSIF v_norm LIKE '% chapa %' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Chapas'::text; RETURN;
  ELSIF v_norm LIKE '% hierro%' OR v_norm LIKE '% malla sima%' OR v_norm LIKE '% malla %' OR v_norm LIKE '% perfil %' OR v_norm LIKE '% angulo %' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Hierros y Perfiles'::text; RETURN;
  ELSIF v_norm LIKE '% alambre%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Alambres'::text; RETURN;
  ELSIF v_norm LIKE '% soga%' OR v_norm LIKE '% cuerda%' OR v_norm LIKE '% piola%' OR v_norm LIKE '% hilo %' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Sogas y Cuerdas'::text; RETURN;
  ELSIF v_norm LIKE '% cadena%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Cadenas'::text; RETURN;
  ELSIF v_norm LIKE '% escalera%' OR v_norm LIKE '% andamio%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Escaleras'::text; RETURN;
  ELSIF v_norm LIKE '% carretilla%' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Carretillas'::text; RETURN;
  ELSIF v_norm LIKE '% media sombra%' OR v_norm LIKE '% lona%' OR v_norm LIKE '% nylon%' OR v_norm LIKE '% film %' THEN
    RETURN QUERY SELECT 'Materiales'::text, 'Lonas y Cobertores'::text; RETURN;

  -- === Accesorios y Herramientas ("Accesorios y Herramientas") ===
  ELSIF v_norm LIKE '% semimascara%' OR v_norm LIKE '% mascara%' OR v_norm LIKE '% careta%' OR v_norm LIKE '% protector auditivo%' OR v_norm LIKE '% protector facial%' OR v_norm LIKE '% antiparra%' OR v_norm LIKE '% lente seguridad%' OR v_norm LIKE '% anteojo%' OR v_norm LIKE '% guante%' OR v_norm LIKE '% casco%' OR v_norm LIKE '% arnes%' OR v_norm LIKE '% delantal%' OR v_norm LIKE '% barbijo%' OR v_norm LIKE '% faja lumbar%' OR v_norm LIKE '% botin%' OR v_norm LIKE '% zapato seguridad%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Protección Personal'::text; RETURN;
  ELSIF v_norm LIKE '% destornillador%' OR v_norm LIKE '% buscapolo%' OR v_norm LIKE '% phillips%' OR v_norm LIKE '% torx%' OR v_norm LIKE '% punta ph%' OR v_norm LIKE '% punta torx%' OR v_norm LIKE '% punta plana%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Destornilladores'::text; RETURN;
  ELSIF v_norm LIKE '% pinza%' OR v_norm LIKE '% alicate%' OR v_norm LIKE '% tenaza%' OR v_norm LIKE '% pico de loro%' OR v_norm LIKE '% pelacable%' OR v_norm LIKE '% crimpeadora%' OR v_norm LIKE '% sacaseguro%' OR v_norm LIKE '% pinza perro%' OR v_norm LIKE '% pinza fuerza%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Pinzas y Alicates'::text; RETURN;
  ELSIF v_norm LIKE '% bocallave%' OR v_norm LIKE '% llave tubo%' OR v_norm LIKE '% llave criquet%' OR v_norm LIKE '% criquet%' OR v_norm LIKE '% manija de fuerza%' OR v_norm LIKE '% manija t%' OR v_norm LIKE '% barra extension%' OR v_norm LIKE '% movimiento universal%' OR v_norm LIKE '% adaptador impacto%' OR v_norm LIKE '% adaptador bocallave%' OR v_norm LIKE '% juego de tubos%' OR v_norm LIKE '% set de tubos%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Tubos y Bocallaves'::text; RETURN;
  ELSIF v_norm LIKE '% llave combinada%' OR v_norm LIKE '% llave francesa%' OR v_norm LIKE '% llave inglesa%' OR v_norm LIKE '% llave estriada%' OR v_norm LIKE '% llave abierta%' OR v_norm LIKE '% llave allen%' OR v_norm LIKE '% llave torx%' OR v_norm LIKE '% llave stilson%' OR v_norm LIKE '% llave cano%' OR v_norm LIKE '% llave ajustable%' OR v_norm LIKE '% llave fija%' OR v_norm LIKE '% llaves%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Llaves Manuales'::text; RETURN;
  ELSIF v_norm LIKE '% martillo%' OR v_norm LIKE '% maza%' OR v_norm LIKE '% maceta%' OR v_norm LIKE '% combo %' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Martillos y Mazas'::text; RETURN;
  ELSIF v_norm LIKE '% mecha%' OR v_norm LIKE '% broca%' OR v_norm LIKE '% sierra copa%' OR v_norm LIKE '% copa diamantada%' OR v_norm LIKE '% cincel%' OR v_norm LIKE '% punta sds%' OR v_norm LIKE '% mandril%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Mechas y Cinceles'::text; RETURN;
  ELSIF v_norm LIKE '% disco %' OR v_norm LIKE '% discos%' OR v_norm LIKE '% flap%' OR v_norm LIKE '% lija%' OR v_norm LIKE '% abrasivo%' OR v_norm LIKE '% cepillo copa%' OR v_norm LIKE '% cepillo circular%' OR v_norm LIKE '% cepillo alambre%' OR v_norm LIKE '% cepillo acero%' OR v_norm LIKE '% piedra esmeril%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Discos'::text; RETURN;
  ELSIF v_norm LIKE '% punta %' OR v_norm LIKE '% puntas%' OR v_norm LIKE '% porta punta%' OR v_norm LIKE '% portapunta%' OR v_norm LIKE '% adaptador%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Puntas y Adaptadores'::text; RETURN;
  ELSIF v_norm LIKE '% cinta metrica%' OR v_norm LIKE '% ruleta%' OR v_norm LIKE '% metro %' OR v_norm LIKE '% escuadra%' OR v_norm LIKE '% nivel %' OR v_norm LIKE '% medidor%' OR v_norm LIKE '% calibre%' OR v_norm LIKE '% plomada%' OR v_norm LIKE '% chocla%' OR v_norm LIKE '% falsa escuadra%' OR v_norm LIKE '% regla%' OR v_norm LIKE '% micrometro%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Medición y Trazado'::text; RETURN;
  ELSIF v_norm LIKE '% serrucho%' OR v_norm LIKE '% arco de sierra%' OR v_norm LIKE '% hoja de sierra%' OR v_norm LIKE '% hoja sierra%' OR v_norm LIKE '% segueta%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Corte Manual'::text; RETURN;
  ELSIF v_norm LIKE '% cutter%' OR v_norm LIKE '% trincheta%' OR v_norm LIKE '% cuchilla%' OR v_norm LIKE '% repuesto cutter%' OR v_norm LIKE '% navaja%' OR v_norm LIKE '% cuchillo%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Cutters'::text; RETURN;
  ELSIF v_norm LIKE '% remachadora%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Remachadoras'::text; RETURN;
  ELSIF v_norm LIKE '% engrapadora%' OR v_norm LIKE '% engrampadora%' OR v_norm LIKE '% grapadora%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Engrampadoras'::text; RETURN;
  ELSIF v_norm LIKE '% espatula%' OR v_norm LIKE '% llana%' OR v_norm LIKE '% fratacho%' OR v_norm LIKE '% cuchara albanil%' OR v_norm LIKE '% cucharin%' OR v_norm LIKE '% balde albanil%' OR v_norm LIKE '% cortafierro%' OR v_norm LIKE '% puntal%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Albañilería'::text; RETURN;
  ELSIF v_norm LIKE '% formon%' OR v_norm LIKE '% gubia%' OR v_norm LIKE '% cepillo carpintero%' OR v_norm LIKE '% cepillo de mano%' OR v_norm LIKE '% escofina%' OR v_norm LIKE '% lima %' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Carpintería'::text; RETURN;
  ELSIF v_norm LIKE '% morsa%' OR v_norm LIKE '% prensa%' OR v_norm LIKE '% sargento%' OR v_norm LIKE '% mordaza%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Sujeción'::text; RETURN;
  ELSIF v_norm LIKE '% soldador estano%' OR v_norm LIKE '% cautin%' OR v_norm LIKE '% estano%' OR v_norm LIKE '% decapante%' OR v_norm LIKE '% pasta soldar%' OR v_norm LIKE '% desoldador%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Soldadura'::text; RETURN;
  ELSIF v_norm LIKE '% electrodo%' OR v_norm LIKE '% alambre mig%' OR v_norm LIKE '% torcha%' OR v_norm LIKE '% tobera%' OR v_norm LIKE '% picos mig%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Electrodos y Consumibles'::text; RETURN;
  ELSIF v_norm LIKE '% tijera%' OR v_norm LIKE '% cortaperno%' OR v_norm LIKE '% cortacandado%' OR v_norm LIKE '% cortavidrio%' OR v_norm LIKE '% cortatubo%' OR v_norm LIKE '% cortacano%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Tijeras y Cortapernos'::text; RETURN;
  ELSIF v_norm LIKE '% sacabocado%' OR v_norm LIKE '% extractor%' OR v_norm LIKE '% prensa espiral%' OR v_norm LIKE '% compresor resorte%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Extractores y Sacabocados'::text; RETURN;
  ELSIF v_norm LIKE '% caja de herramientas%' OR v_norm LIKE '% caja herramienta%' OR v_norm LIKE '% valija%' OR v_norm LIKE '% bolso herramienta%' OR v_norm LIKE '% organizador%' OR v_norm LIKE '% gavetero%' OR v_norm LIKE '% porta herramienta%' OR v_norm LIKE '% cinturon herramienta%' OR v_norm LIKE '% carro herramienta%' OR v_norm LIKE '% tablero herramienta%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Cajas y Organizadores'::text; RETURN;
  ELSIF v_norm LIKE '% tornillo%' OR v_norm LIKE '% autoperforante%' OR v_norm LIKE '% fix %' OR v_norm LIKE '% drywall%' OR v_norm LIKE '% tirafondo%' OR v_norm LIKE '% allen %' OR v_norm LIKE '% prisionero%' OR v_norm LIKE '% espiga%' OR v_norm LIKE '% varilla roscada%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Tornillos'::text; RETURN;
  ELSIF v_norm LIKE '% clavo%' OR v_norm LIKE '% grampa%' OR v_norm LIKE '% grapa%' OR v_norm LIKE '% tachuela%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Clavos y Grampas'::text; RETURN;
  ELSIF v_norm LIKE '% bulon%' OR v_norm LIKE '% esparrago%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Bulones'::text; RETURN;
  ELSIF v_norm LIKE '% tuerca%' OR v_norm LIKE '% arandela%' OR v_norm LIKE '% tarugo%' OR v_norm LIKE '% broca anclaje%' OR v_norm LIKE '% piton%' OR v_norm LIKE '% cancamo%' OR v_norm LIKE '% gancho %' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Tuercas y Arandelas'::text; RETURN;
  ELSIF v_norm LIKE '% remache%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Remaches'::text; RETURN;
  ELSIF v_norm LIKE '% bisagra%' OR v_norm LIKE '% corredera%' OR v_norm LIKE '% reten puerta%' OR v_norm LIKE '% cierrapuerta%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Bisagras'::text; RETURN;
  ELSIF v_norm LIKE '% cerradura%' OR v_norm LIKE '% candado%' OR v_norm LIKE '% picaporte%' OR v_norm LIKE '% manijon%' OR v_norm LIKE '% pasador%' OR v_norm LIKE '% cerrojo%' OR v_norm LIKE '% cilindro%' OR v_norm LIKE '% llave %' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Cerrajería'::text; RETURN;
  ELSIF v_norm LIKE '% resorte%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Resortes'::text; RETURN;
  ELSIF v_norm LIKE '% rueda%' OR v_norm LIKE '% rodamiento%' OR v_norm LIKE '% ruleman%' OR v_norm LIKE '% garrucha%' OR v_norm LIKE '% roldana%' OR v_norm LIKE '% polea%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Ruedas'::text; RETURN;
  ELSIF v_norm LIKE '% soporte%' OR v_norm LIKE '% mensula%' OR v_norm LIKE '% anclaje%' OR v_norm LIKE '% escuadra soporte%' OR v_norm LIKE '% riel %' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Soportes y Anclajes'::text; RETURN;
  ELSIF v_norm LIKE '% limpia mano%' OR v_norm LIKE '% limpiador%' OR v_norm LIKE '% detergente%' OR v_norm LIKE '% desengrasante%' OR v_norm LIKE '% trapo%' OR v_norm LIKE '% cepillo limpieza%' OR v_norm LIKE '% escoba%' OR v_norm LIKE '% secador%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Limpieza'::text; RETURN;
  ELSIF v_norm LIKE '% repuesto%' OR v_norm LIKE '% rep %' OR v_norm LIKE '% engranaje%' OR v_norm LIKE '% inducido%' OR v_norm LIKE '% carbon %' OR v_norm LIKE '% carbones%' OR v_norm LIKE '% rotor%' OR v_norm LIKE '% estator%' OR v_norm LIKE '% interruptor repuesto%' OR v_norm LIKE '% biela%' OR v_norm LIKE '% piston%' OR v_norm LIKE '% aro piston%' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Repuestos'::text; RETURN;
  ELSIF v_norm LIKE '% juego %' OR v_norm LIKE '% jgo %' OR v_norm LIKE '% kit %' OR v_norm LIKE '% set %' THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Juegos y Kits'::text; RETURN;
  END IF;

  -- === Fallback inteligente ===
  v_words := regexp_split_to_array(
    btrim(
      regexp_replace(
        lower(translate(v_raw, 'ÁÉÍÓÚÄËÏÖÜÑ', 'áéíóúäëïöüñ')),
        '[^a-záéíóúäëïöüñ]+',
        ' ',
        'g'
      )
    ),
    '\s+'
  );

  v_first_word := NULL;
  IF v_words IS NOT NULL THEN
    FOREACH v_w IN ARRAY v_words LOOP
      IF length(v_w) >= 3
         AND translate(v_w, 'áéíóúäëïöü', 'aeiouaeiou') NOT IN (
           'rep', 'art', 'cod', 'mod', 'nro', 'num', 'ref',
           'para', 'con', 'sin', 'del', 'las', 'los', 'por', 'una', 'uno'
         ) THEN
        v_first_word := v_w;
        EXIT;
      END IF;
    END LOOP;
  END IF;

  IF v_first_word IS NULL OR length(v_first_word) < 3 THEN
    RETURN QUERY SELECT 'Accesorios y Herramientas'::text, 'Herramientas y Accesorios'::text;
    RETURN;
  END IF;

  v_first_word := upper(substr(v_first_word, 1, 1)) || substr(v_first_word, 2);
  v_last_char := right(lower(v_first_word), 1);

  IF v_last_char = 's' THEN
    NULL;
  ELSIF v_last_char = 'z' THEN
    v_first_word := substr(v_first_word, 1, length(v_first_word) - 1) || 'ces';
  ELSIF v_last_char IN ('a', 'e', 'i', 'o', 'u', 'á', 'é', 'í', 'ó', 'ú') THEN
    v_first_word := v_first_word || 's';
  ELSIF v_last_char IN ('r', 'l', 'n', 'd', 'j') THEN
    v_first_word := v_first_word || 'es';
  ELSE
    v_first_word := v_first_word || 's';
  END IF;

  RETURN QUERY SELECT 'Accesorios y Herramientas'::text, v_first_word;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_auto_classify_producto()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_cat_needs boolean;
  v_grp_needs boolean;
  v_classified record;
BEGIN
  v_cat_needs := NEW.categoria IS NULL
    OR btrim(NEW.categoria) = ''
    OR btrim(NEW.categoria) = '-'
    OR NEW.categoria ~ '[0-9]';

  v_grp_needs := NEW.grupo IS NULL
    OR btrim(NEW.grupo) = ''
    OR btrim(NEW.grupo) = '-'
    OR NEW.grupo ~ '[0-9]';

  IF v_cat_needs OR v_grp_needs THEN
    SELECT c.categoria, c.grupo
    INTO v_classified
    FROM public.classify_product_category_and_group(NEW.nombre) AS c;

    IF v_cat_needs THEN
      NEW.categoria := v_classified.categoria;
    END IF;
    IF v_grp_needs THEN
      NEW.grupo := v_classified.grupo;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS productos_auto_classify_trigger ON public.productos;

CREATE TRIGGER productos_auto_classify_trigger
BEFORE INSERT OR UPDATE ON public.productos
FOR EACH ROW
EXECUTE FUNCTION public.trg_auto_classify_producto();

-- Backfill automático de productos existentes sin categoría, sin grupo o con números
UPDATE public.productos AS p
SET
  categoria = CASE
    WHEN p.categoria IS NULL OR btrim(p.categoria) = '' OR btrim(p.categoria) = '-' OR p.categoria ~ '[0-9]'
      THEN c.categoria
    ELSE p.categoria
  END,
  grupo = CASE
    WHEN p.grupo IS NULL OR btrim(p.grupo) = '' OR btrim(p.grupo) = '-' OR p.grupo ~ '[0-9]'
      THEN c.grupo
    ELSE p.grupo
  END
FROM public.productos AS src
CROSS JOIN LATERAL public.classify_product_category_and_group(src.nombre) AS c
WHERE p.id = src.id
  AND (
    src.categoria IS NULL
    OR btrim(src.categoria) = ''
    OR btrim(src.categoria) = '-'
    OR src.categoria ~ '[0-9]'
    OR src.grupo IS NULL
    OR btrim(src.grupo) = ''
    OR btrim(src.grupo) = '-'
    OR src.grupo ~ '[0-9]'
  );
