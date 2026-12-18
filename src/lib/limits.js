// Upload limits and model optimisation targets. Same numbers are enforced by the
// Supabase storage buckets (see supabase/migrations/001_schema.sql).
export const LIMITS = {
  glbMaxMB: 15,          // hard limit, upload refused above this
  glbTargetMB: 3,        // what buyers on mobile data should download
  techPackMaxMB: 10,
  trisTarget: 60000,     // a garment rarely needs more after decimation
  trisMax: 200000,
  textureTarget: 1024,   // px, per side
  textureMax: 2048,
};
