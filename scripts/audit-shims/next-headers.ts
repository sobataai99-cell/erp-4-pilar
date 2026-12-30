/** Cookie store in-memory untuk uji audit. */
const store = new Map<string, string>();
export const __cookieStore = store;
export async function cookies() {
  return {
    get: (name: string) => (store.has(name) ? { name, value: store.get(name)! } : undefined),
    set: (name: string, value: string) => { store.set(name, value); },
    delete: (name: string) => { store.delete(name); },
    has: (name: string) => store.has(name),
  };
}
export async function headers() { return new Map(); }
