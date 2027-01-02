// Only the existing public project URL and publishable/anon key reach the client.
export const trafficEnabled = Boolean(
	import.meta.env.PUBLIC_SUPABASE_URL &&
	import.meta.env.PUBLIC_SUPABASE_ANON_KEY &&
	import.meta.env.PUBLIC_BLOG_TRAFFIC !== "false",
);
