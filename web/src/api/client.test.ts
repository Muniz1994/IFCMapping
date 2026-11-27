import { describe, expect, it } from 'vitest'
import { errorMessage } from './client'

describe('errorMessage', () => {
  it('uses the API detail text', () => {
    expect(errorMessage({ detail: 'parameter already exists' }, 400)).toBe('parameter already exists')
  })

  it('joins validation errors', () => {
    expect(errorMessage({ detail: [{ msg: 'too big' }, { msg: 'missing' }] }, 422)).toBe('too big; missing')
  })

  it('falls back to the status', () => {
    expect(errorMessage(undefined, 500)).toBe('Request failed (500)')
  })
})
