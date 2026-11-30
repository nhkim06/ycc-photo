import type { IncomingMessage, ServerResponse } from 'node:http'

// Vercel's Node helpers extend standard HTTP objects. Keeping their small shape
// local avoids shipping the deployment-builder package as an application dependency.
export type VercelRequest = IncomingMessage & {
  query: Record<string, string | string[] | undefined>
  body?: unknown
}

export type VercelResponse = ServerResponse & {
  status(code: number): VercelResponse
  json(body: unknown): VercelResponse
}
