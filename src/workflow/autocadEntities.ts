export interface AutoCadEntityMeta {
  value: string;
  label: string;
  acdbClass: string;
  dxfNames: string[];
  category:
    | 'Tous'
    | 'Courbes & 2D'
    | 'Points & Construction'
    | 'Blocs & Références'
    | 'Annotations & Tableaux'
    | 'Hachures & Masques'
    | '3D & Maillages'
    | 'Présentation & Raster'
    | 'Civil 3D';
  aliases: string[];
}

export const AUTOCAD_ENTITY_CATALOG: AutoCadEntityMeta[] = [
  {
    value: 'ALL',
    label: 'ALL — Toutes les entités DWG (*)',
    acdbClass: 'AcDbEntity',
    dxfNames: ['*'],
    category: 'Tous',
    aliases: ['tout', 'toutes', 'all', 'entités', 'entites'],
  },
  {
    value: 'BLOCK',
    label: 'BLOCK — Bloc / Référence (INSERT · AcDbBlockReference)',
    acdbClass: 'BlockReference',
    dxfNames: ['INSERT'],
    category: 'Blocs & Références',
    aliases: ['bloc', 'blocs', 'block', 'blocks', 'insert', 'symbole', 'symboles'],
  },
  {
    value: 'POLYLINE',
    label: 'POLYLINE — Polyligne 2D/3D (LWPOLYLINE / POLYLINE)',
    acdbClass: 'Polyline',
    dxfNames: ['LWPOLYLINE', 'POLYLINE', 'POLYLINE2D', 'POLYLINE3D'],
    category: 'Courbes & 2D',
    aliases: ['polyligne', 'polylignes', 'polyline', 'polylines', 'lwpolyline', 'pline'],
  },
  {
    value: 'LINE',
    label: 'LINE — Ligne (AcDbLine / LINE)',
    acdbClass: 'Line',
    dxfNames: ['LINE'],
    category: 'Courbes & 2D',
    aliases: ['ligne', 'lignes', 'line', 'lines', 'segment'],
  },
  {
    value: 'POINT',
    label: 'POINT — Point AutoCAD / Topo (AcDbPoint / POINT)',
    acdbClass: 'DBPoint',
    dxfNames: ['POINT'],
    category: 'Points & Construction',
    aliases: ['point', 'points', 'dbpoint', 'point topo', 'sommet'],
  },
  {
    value: 'SPLINE',
    label: 'SPLINE — Spline / Courbe NURBS (AcDbSpline / SPLINE)',
    acdbClass: 'Spline',
    dxfNames: ['SPLINE'],
    category: 'Courbes & 2D',
    aliases: ['spline', 'splines', 'nurbs', 'courbe lissée'],
  },
  {
    value: 'CIRCLE',
    label: 'CIRCLE — Cercle (AcDbCircle / CIRCLE)',
    acdbClass: 'Circle',
    dxfNames: ['CIRCLE'],
    category: 'Courbes & 2D',
    aliases: ['cercle', 'cercles', 'circle', 'circles'],
  },
  {
    value: 'ARC',
    label: 'ARC — Arc de cercle (AcDbArc / ARC)',
    acdbClass: 'Arc',
    dxfNames: ['ARC'],
    category: 'Courbes & 2D',
    aliases: ['arc', 'arcs', 'arc de cercle'],
  },
  {
    value: 'ELLIPSE',
    label: 'ELLIPSE — Ellipse (AcDbEllipse / ELLIPSE)',
    acdbClass: 'Ellipse',
    dxfNames: ['ELLIPSE'],
    category: 'Courbes & 2D',
    aliases: ['ellipse', 'ellipses', 'ovale'],
  },
  {
    value: 'MLEADER',
    label: 'MLEADER — Repère multiple (AcDbMLeader / MULTILEADER)',
    acdbClass: 'MLeader',
    dxfNames: ['MULTILEADER'],
    category: 'Annotations & Tableaux',
    aliases: ['mleader', 'mleaders', 'multileader', 'repère multiple', 'repere multiple', 'repère'],
  },
  {
    value: 'LEADER',
    label: 'LEADER — Ligne de repère classique (AcDbLeader / LEADER)',
    acdbClass: 'Leader',
    dxfNames: ['LEADER'],
    category: 'Annotations & Tableaux',
    aliases: ['leader', 'ligne de repère', 'qleader'],
  },
  {
    value: 'DIMENSION',
    label: 'DIMENSION — Cotation (AcDbDimension / DIMENSION)',
    acdbClass: 'Dimension',
    dxfNames: ['DIMENSION', 'ARC_DIMENSION', 'LARGE_RADIAL_DIMENSION'],
    category: 'Annotations & Tableaux',
    aliases: ['cotation', 'cotations', 'cote', 'cotes', 'dimension', 'dimensions', 'dim'],
  },
  {
    value: 'TABLE',
    label: 'TABLE — Tableau AutoCAD (AcDbTable / ACAD_TABLE)',
    acdbClass: 'Table',
    dxfNames: ['ACAD_TABLE'],
    category: 'Annotations & Tableaux',
    aliases: ['tableau', 'tableaux', 'table', 'tables', 'acad_table', 'acdbtable', 'nomenclature'],
  },
  {
    value: 'MTEXT',
    label: 'MTEXT — Texte multiligne (AcDbMText / MTEXT)',
    acdbClass: 'MText',
    dxfNames: ['MTEXT'],
    category: 'Annotations & Tableaux',
    aliases: ['mtext', 'mtexte', 'textes multilignes', 'texte multiligne', 'paragraphe'],
  },
  {
    value: 'TEXT',
    label: 'TEXT — Texte simple (AcDbText / TEXT)',
    acdbClass: 'DBText',
    dxfNames: ['TEXT'],
    category: 'Annotations & Tableaux',
    aliases: ['texte', 'textes', 'text', 'texts', 'dbtext', 'dtext'],
  },
  {
    value: 'ATTDEF',
    label: 'ATTDEF — Définition d’attribut (AcDbAttributeDefinition)',
    acdbClass: 'AttributeDefinition',
    dxfNames: ['ATTDEF'],
    category: 'Blocs & Références',
    aliases: ['attdef', 'définition attribut', 'attribut bloc'],
  },
  {
    value: 'HATCH',
    label: 'HATCH — Hachures & Remplissages (AcDbHatch / HATCH)',
    acdbClass: 'Hatch',
    dxfNames: ['HATCH', 'MPOLYGON'],
    category: 'Hachures & Masques',
    aliases: ['hachure', 'hachures', 'hatch', 'hatches', 'remplissage', 'aplat'],
  },
  {
    value: 'WIPEOUT',
    label: 'WIPEOUT — Masque / Nettoyage (AcDbWipeout / WIPEOUT)',
    acdbClass: 'Wipeout',
    dxfNames: ['WIPEOUT'],
    category: 'Hachures & Masques',
    aliases: ['wipeout', 'wipeouts', 'masque', 'nettoyer'],
  },
  {
    value: 'SOLID',
    label: 'SOLID — Solide 2D rempli (AcDbTrace / SOLID)',
    acdbClass: 'Solid',
    dxfNames: ['SOLID', 'TRACE'],
    category: 'Hachures & Masques',
    aliases: ['solide 2d', 'solid 2d', 'trace'],
  },
  {
    value: 'REGION',
    label: 'REGION — Région 2D (AcDbRegion / REGION)',
    acdbClass: 'Region',
    dxfNames: ['REGION'],
    category: '3D & Maillages',
    aliases: ['region', 'région', 'régions', 'regions'],
  },
  {
    value: '3DSOLID',
    label: '3DSOLID — Solide 3D ACIS (AcDb3dSolid / 3DSOLID)',
    acdbClass: 'Solid3d',
    dxfNames: ['3DSOLID'],
    category: '3D & Maillages',
    aliases: ['3dsolid', 'solide 3d', 'solid3d', 'volume 3d', 'solides 3d'],
  },
  {
    value: 'SURFACE',
    label: 'SURFACE — Surface 3D (AcDbSurface / SURFACE)',
    acdbClass: 'Surface',
    dxfNames: ['SURFACE', 'PLANESURFACE', 'EXTRUDEDSURFACE', 'REVOLVEDSURFACE', 'LOFTEDSURFACE', 'SWEPTSURFACE'],
    category: '3D & Maillages',
    aliases: ['surface 3d', 'surfaces 3d', 'surface'],
  },
  {
    value: '3DFACE',
    label: '3DFACE — Face 3D & Maillage (AcDbFace / 3DFACE)',
    acdbClass: 'Face',
    dxfNames: ['3DFACE', 'MESH', 'POLYFACE'],
    category: '3D & Maillages',
    aliases: ['3dface', 'face 3d', 'maillage', 'mesh'],
  },
  {
    value: 'XLINE',
    label: 'XLINE — Droite infinie de construction (AcDbXline)',
    acdbClass: 'Xline',
    dxfNames: ['XLINE'],
    category: 'Points & Construction',
    aliases: ['xline', 'droite construction', 'droite infinie'],
  },
  {
    value: 'RAY',
    label: 'RAY — Demi-droite (AcDbRay / RAY)',
    acdbClass: 'Ray',
    dxfNames: ['RAY'],
    category: 'Points & Construction',
    aliases: ['ray', 'demi-droite', 'rayon'],
  },
  {
    value: 'VIEWPORT',
    label: 'VIEWPORT — Fenêtre de présentation (AcDbViewport)',
    acdbClass: 'Viewport',
    dxfNames: ['VIEWPORT'],
    category: 'Présentation & Raster',
    aliases: ['viewport', 'viewports', 'fenêtre', 'fenetre', 'fenêtres', 'fenetres', 'fmult'],
  },
  {
    value: 'IMAGE',
    label: 'IMAGE — Image Raster / Fond de plan (AcDbRasterImage)',
    acdbClass: 'RasterImage',
    dxfNames: ['IMAGE'],
    category: 'Présentation & Raster',
    aliases: ['image', 'images', 'raster', 'orthophoto'],
  },
  {
    value: 'XREF',
    label: 'XREF — Référence externe DWG (BlockTableRecord.IsFromExternalReference)',
    acdbClass: 'BlockReference (IsFromExternalReference)',
    dxfNames: ['INSERT'],
    category: 'Blocs & Références',
    aliases: ['xref', 'xrefs', 'référence externe', 'reference externe'],
  },
  {
    value: 'AECC_ALIGNMENT',
    label: 'AECC_ALIGNMENT — Axe en plan Civil 3D (AeccDbAlignment)',
    acdbClass: 'Alignment (Civil 3D)',
    dxfNames: ['AECC_ALIGNMENT'],
    category: 'Civil 3D',
    aliases: ['alignement', 'axe en plan', 'aecc_alignment', 'profil civil'],
  },
  {
    value: 'AECC_TIN_SURFACE',
    label: 'AECC_TIN_SURFACE — Surface MNT Civil 3D (AeccDbSurfaceTin)',
    acdbClass: 'TinSurface (Civil 3D)',
    dxfNames: ['AECC_TIN_SURFACE', 'AECC_GRID_SURFACE'],
    category: 'Civil 3D',
    aliases: ['mnt', 'tin', 'surface tin', 'aecc_tin_surface', 'terrain civil'],
  },
];

export const AUTOCAD_ENTITY_SELECT_OPTIONS: Array<{ value: string; label: string }> =
  AUTOCAD_ENTITY_CATALOG.map((item) => ({
    value: item.value,
    label: item.label,
  }));

export function getAutoCadEntityMeta(entityType?: string): AutoCadEntityMeta {
  const norm = String(entityType || 'ALL').trim().toUpperCase();
  return (
    AUTOCAD_ENTITY_CATALOG.find(
      (item) =>
        item.value === norm ||
        item.dxfNames.includes(norm) ||
        item.acdbClass.toUpperCase() === norm
    ) ?? AUTOCAD_ENTITY_CATALOG[0]
  );
}

export function matchesAutoCadEntityType(entityTypeValue: string | undefined, filterType: string | undefined): boolean {
  const filterNorm = String(filterType || 'ALL').trim().toUpperCase();
  if (!filterNorm || filterNorm === 'ALL') return true;

  const actualNorm = String(entityTypeValue || '').trim().toUpperCase();
  if (!actualNorm) return false;
  if (actualNorm === filterNorm) return true;

  const meta = getAutoCadEntityMeta(filterNorm);
  if (meta.value === 'ALL') return true;

  return (
    actualNorm === meta.value ||
    meta.dxfNames.includes(actualNorm) ||
    actualNorm === meta.acdbClass.toUpperCase()
  );
}

export function detectAutoCadEntityTypeFromText(text: string): string | undefined {
  const lower = text.toLowerCase();
  // Sort aliases longest-first so "mtexte" matches MTEXT before "texte" matches TEXT,
  // "polyligne" matches POLYLINE before "ligne" matches LINE,
  // "mleader" matches MLEADER before "leader" matches LEADER, etc.
  const candidates: Array<{ alias: string; value: string }> = [];
  for (const item of AUTOCAD_ENTITY_CATALOG) {
    if (item.value === 'ALL') continue;
    for (const alias of item.aliases) {
      candidates.push({ alias: alias.toLowerCase(), value: item.value });
    }
  }
  candidates.sort((a, b) => b.alias.length - a.alias.length);

  for (const c of candidates) {
    const escaped = c.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`(^|[^a-z0-9_àâçéèêëîïôûùüÿñæœ])${escaped}([^a-z0-9_àâçéèêëîïôûùüÿñæœ]|$)`, 'i');
    if (rx.test(lower)) {
      return c.value;
    }
  }
  return undefined;
}
