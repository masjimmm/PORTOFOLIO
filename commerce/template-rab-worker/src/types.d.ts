// Tipe minimal agar kerangka bisa dicek tanpa memasang paket Cloudflare.
// Saat deploy, ganti dengan @cloudflare/workers-types.
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<unknown>;
  first<T>(): Promise<T | null>;
}
interface D1Database {
  prepare(query: string): D1PreparedStatement;
}
interface R2ObjectBody { body: ReadableStream; }
interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
}
