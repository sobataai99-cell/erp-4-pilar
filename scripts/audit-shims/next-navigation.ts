export function redirect(url: string): never {
  const e = new Error(`REDIRECT:${url}`) as Error & { digest?: string };
  e.digest = `NEXT_REDIRECT;${url}`;
  throw e;
}
export function notFound(): never { throw new Error("NOT_FOUND"); }
