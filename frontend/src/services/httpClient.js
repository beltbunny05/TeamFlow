import { ORGANIZATION_ID } from '../app/config'

export async function request(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Organization-Id': ORGANIZATION_ID,
      ...(options.headers || {}),
    },
  })

  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const fieldMessage = body.fields ? Object.values(body.fields).join(' ') : ''
    const error = new Error(fieldMessage || body.message || body.errorMessage || 'Não foi possível concluir a operação.')
    error.status = response.status
    error.body = body
    error.headers = response.headers
    throw error
  }
  return { ...body, __httpStatus: response.status, __headers: response.headers }
}
