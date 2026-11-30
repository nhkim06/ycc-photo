import type { VercelRequest, VercelResponse } from '../server/http.js'
import { privateHeaders, requireMethod, respondError, sessionFromRequest } from '../server/security.js'
import { isConfigured } from '../server/supabase.js'

export default function handler(req: VercelRequest, res: VercelResponse) {
  privateHeaders(res)
  try {
    requireMethod(req, res, ['GET'])
    const storageReady = isConfigured()
    return res.status(200).json({ storageReady, authenticated: Boolean(storageReady && sessionFromRequest(req)), requiresAuth: storageReady })
  } catch (error) { return respondError(res, error) }
}
