// Where the planner syncs to. Both values are meant to be public: the key only
// lets a browser ask, and the database rules (supabase/migrations) decide.
// Never put the "service_role" or "secret" key here.
export const CLOUD = {
  url: (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://hvapigubxwdgllofgrvh.supabase.co',
  key: (import.meta.env.VITE_SUPABASE_KEY as string | undefined) ?? 'sb_publishable_Fcx5NmjA9r4ypCXrJzpkYg_Mlkst6Pb',
};
