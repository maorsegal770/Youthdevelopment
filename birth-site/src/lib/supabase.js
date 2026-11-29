import { createClient } from "@supabase/supabase-js";

// The project URL and publishable key are public by design (access is
// enforced by row level security), so they can live in the code.
// Environment variables override them, e.g. for a separate test project.
const url = import.meta.env.VITE_SUPABASE_URL || "https://oqnxcgskvjwlyveqvuvk.supabase.co";
const key = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_1vBWH251PT_Nik7sMfnc0Q_WbJIAxt-";

export const isConfigured = Boolean(url && key);
if (!isConfigured) {
  console.warn("Supabase is not configured: copy .env.example to .env and fill in the keys.");
}

// With no keys the client points at a dummy URL so the landing page still
// renders its built-in default content.
export const supabase = createClient(url || "http://localhost:54321", key || "public-anon-key", {
  // "implicit" lets the confirmation link work even if it is opened on another
  // device or browser than the one used to sign up.
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" },
});
