export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

export function errorResponse(message: string, status: number): Response {
  return jsonResponse({ error: message }, status)
}

export function clientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim()
  if (cfIp) return cfIp
  const forwarded = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim()
  if (forwarded) return forwarded
  return 'unknown'
}

export async function readJsonBody(request: Request): Promise<unknown> {
  const contentType = request.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new RequestError('Request body must be JSON.', 400)
  }

  const raw = await request.text()
  if (raw.length > 20_000) {
    throw new RequestError('Request body is too large.', 400)
  }

  try {
    return JSON.parse(raw) as unknown
  } catch {
    throw new RequestError('Request body must be valid JSON.', 400)
  }
}

export class RequestError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}
