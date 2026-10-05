export type DataMode = "mock" | "supabase";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const requested = (process.env.NEXT_PUBLIC_DATA_MODE ?? "mock") as DataMode;

export const config = {
  supabaseUrl: url,
  supabaseAnonKey: anon,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  /** Falls back to mock if Supabase keys are missing, so the app always runs. */
  dataMode: (requested === "supabase" && url && anon ? "supabase" : "mock") as DataMode,
  /** How often the mock market feed emits new prices (ms) */
  tickInterval: 2500,
  /** How often real prices refresh (ms). Free Alpaca plan allows 200 calls/min. */
  liveRefreshInterval: 15000,
};

export const isMock = () => config.dataMode === "mock";
