/**
 * Cross-section of each profile role, in mm. width = face seen along the fence,
 * depth = across it. The Excel only carries the article length ("Medida (m)"),
 * so these live here for now.
 * TODO: move to two columns of L_ROLES in the Excel and export them in generated.json.
 */
export const ROLE_SECTION_MM: Record<string, { width: number; depth: number }> = {
  "POSTE 50": { width: 50, depth: 50 },
  "POSTE 80": { width: 80, depth: 80 },
  "POSTE 60X40": { width: 60, depth: 40 },
  "PERFIL 30X30": { width: 30, depth: 30 },
  "PERFIL 40X40": { width: 40, depth: 40 },
  "PERFIL 80X80": { width: 80, depth: 80 },
  "BARROTE 30X20": { width: 30, depth: 20 },
};
