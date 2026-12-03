import { z } from "zod";

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: z.string().optional(),
  NEXT_PUBLIC_APP_URL: z.string().optional().default("http://localhost:3000"),
  CAMPUSBITE_SESSION_SECRET: z.string().optional(),
  CAMPUSBITE_QR_SECRET: z.string().optional(),
  CAMPUSBITE_INSTITUTIONAL_DOMAIN: z.string().optional().default("amrita.edu"),
});

export function getValidatedEnv() {
  return envSchema.parse(process.env);
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      anon &&
      !url.includes("your-project-id") &&
      !anon.includes("your-supabase-anon-key") &&
      url.startsWith("http")
  );
}

export function isSupabaseAdminConfigured(): boolean {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(
    isSupabaseConfigured() &&
      serviceKey &&
      !serviceKey.includes("your-supabase-service-role-key")
  );
}

export function isGoogleMapsConfigured(): boolean {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  return Boolean(
    key && !key.includes("your-google-maps-javascript-api-key") && key.length > 10
  );
}

export function getSessionSecret(): string {
  return (
    process.env.CAMPUSBITE_SESSION_SECRET ||
    "campusbite-local-demo-signing-secret-2026"
  );
}

export function isAllowedCampusEmail(email: string): boolean {
  const domain = getValidatedEnv().CAMPUSBITE_INSTITUTIONAL_DOMAIN.toLowerCase();
  const host = email.split("@")[1]?.toLowerCase() || "";
  return host === domain || host.endsWith(`.${domain}`);
}
