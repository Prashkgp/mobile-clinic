// Replace these two values with your own from Supabase -> Project Settings -> API
const SUPABASE_URL = "https://fzfaenryhcraqjgxmjdu.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_79LEvGHxe-9ZhNyAw1jbVA_DlmN7oYF";

// Initialize the cloud database connection
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

window.db = db;