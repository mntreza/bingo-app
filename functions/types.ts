/**
 * Ambient Cloudflare Pages / D1 types used by Pages Functions.
 * Kept local so the project does not need extra runtime type packages.
 */

export {}

declare global {
  interface D1Meta {
    duration?: number
    changes?: number
    last_row_id?: number
    changed_db?: boolean
    size_after?: number
    rows_read?: number
    rows_written?: number
  }

  interface D1Result<T = Record<string, unknown>> {
    results: T[]
    success: boolean
    meta: D1Meta
    error?: string
  }

  interface D1PreparedStatement {
    bind(...values: unknown[]): D1PreparedStatement
    first<T = Record<string, unknown>>(columnName?: string): Promise<T | null>
    run<T = Record<string, unknown>>(): Promise<D1Result<T>>
    all<T = Record<string, unknown>>(): Promise<D1Result<T>>
    raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]>
  }

  interface D1Database {
    prepare(query: string): D1PreparedStatement
    batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>
    exec(query: string): Promise<{ count: number; duration: number }>
  }

  interface EventContext<
    Env = unknown,
    Params extends string = string,
    Data extends Record<string, unknown> = Record<string, unknown>,
  > {
    request: Request
    functionPath: string
    waitUntil(promise: Promise<unknown>): void
    passThroughOnException(): void
    next(input?: Request | string, init?: RequestInit): Promise<Response>
    env: Env & { ASSETS: { fetch: typeof fetch } }
    params: Record<Params, string | string[]>
    data: Data
  }

  type PagesFunction<
    Env = unknown,
    Params extends string = string,
    Data extends Record<string, unknown> = Record<string, unknown>,
  > = (context: EventContext<Env, Params, Data>) => Response | Promise<Response>

  interface Env {
    DB: D1Database
  }
}
