const SUPABASE_URL = 'https://iulbkwuhhwvrwhhvumfj.supabase.co';
const SUPABASE_KEY = 'sb_publishable_6ZaBsJwvBuOeiWJ3FamzoQ_BLXRrQ1Y';

export type Role = 'guest' | 'user' | 'admin';

export type User = { id: number; name: string; login: string; role: 'user' | 'admin' };
export type Category = { id: number; name: string };
export type Item = {
  id: number;
  category_id: number;
  name: string;
  brand: string | null;
  specs: string | null;
  price: number | null;
  image_url: string | null;
  description: string | null;
};
export type ItemInput = Omit<Item, 'id'>;

export type AuthResult =
  | { ok: true; user: User }
  | { ok: false; reason: 'name_mismatch' };

const baseHeaders: Record<string, string> = {
  apikey: SUPABASE_KEY,
  'Content-Type': 'application/json',
};
// Старі ключі (anon) є JWT, нові (publishable) передаються лише в apikey
if (SUPABASE_KEY.startsWith('eyJ')) baseHeaders.Authorization = `Bearer ${SUPABASE_KEY}`;

// Універсальний запит до хмарної БД (REST API)
async function request<T>(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
  body?: unknown,
  returnRows = false
): Promise<T> {
  const headers = { ...baseHeaders };
  if (returnRows) headers.Prefer = 'return=representation';
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(text || `HTTP ${res.status}`);
  return (text ? JSON.parse(text) : null) as T;
}

// Авторизація: існуючий логін перевіряємо, новий реєструємо (роль user)
export async function authorize(name: string, login: string): Promise<AuthResult> {
  const rows = await request<User[]>(
    `users?login=eq.${encodeURIComponent(login)}&select=id,name,login,role`
  );
  if (rows.length > 0) {
    const u = rows[0];
    if (u.name.toLowerCase() !== name.toLowerCase()) {
      return { ok: false, reason: 'name_mismatch' };
    }
    await request(`users?id=eq.${u.id}`, 'PATCH', { last_login: new Date().toISOString() });
    return { ok: true, user: u };
  }
  const created = await request<User[]>('users?select=id,name,login,role', 'POST', { name, login }, true);
  return { ok: true, user: created[0] };
}

export const getCategories = () => request<Category[]>('categories?select=*&order=id');

export const getItems = (categoryId: number) =>
  request<Item[]>(`items?category_id=eq.${categoryId}&select=*&order=id`);

export const addItem = (item: ItemInput) => request<Item[]>('items', 'POST', item, true);

export const updateItem = (id: number, patch: Partial<ItemInput>) =>
  request(`items?id=eq.${id}`, 'PATCH', patch);

export const deleteItem = (id: number) => request(`items?id=eq.${id}`, 'DELETE');