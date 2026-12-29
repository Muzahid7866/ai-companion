/** Rejects a failed answer with its HTTP status only: provider error bodies can repeat the user's words. */
export async function requireOk(provider: string, response: Response): Promise<Response> {
  if (response.ok) return response
  await response.body?.cancel()
  throw Object.assign(new Error(`${provider} request failed`), { code: `HTTP_${response.status}` })
}
