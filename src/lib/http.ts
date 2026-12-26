import "server-only";

export function errorResponse(e: unknown, status = 400) {
  const message = e instanceof Error ? e.message : String(e);
  return Response.json({ error: message }, { status });
}

export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      console.error(e);
      return errorResponse(e, 500);
    }
  };
}
