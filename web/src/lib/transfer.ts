import { api, ApiError, call, clientId, errorMessage, type CompletionOut, type Diagnostic } from '@/api/client'

/**
 * Upload a file as multipart form data (field "file") and return the JSON reply.
 * XMLHttpRequest rather than fetch, for upload progress (0..1).
 */
export function upload<T>(url: string, file: File, onProgress?: (fraction: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.setRequestHeader('X-Client-Id', clientId)
    xhr.responseType = 'json'
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total)
    }
    xhr.upload.onload = () => onProgress?.(1)
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response as T)
      else reject(new ApiError(xhr.status, errorMessage(xhr.response, xhr.status)))
    }
    xhr.onerror = () => reject(new ApiError(0, 'The app is not reachable. Is it still running?'))
    const form = new FormData()
    form.append('file', file)
    xhr.send(form)
  })
}

/** Download a file the API serves as an attachment. */
export function download(url: string): void {
  const a = document.createElement('a')
  a.href = url
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function checkQuery(text: string, signal: AbortSignal): Promise<Diagnostic[]> {
  return call(api.POST('/api/check', { body: { text }, signal }))
}

export function completeQuery(text: string, pos: number, signal: AbortSignal): Promise<CompletionOut | null> {
  return call(api.POST('/api/complete', { body: { text, pos }, signal }))
}
