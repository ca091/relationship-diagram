import type { WorkSnapshotInput } from '../../app/features/graph/work-snapshot.schema'
import type {
  ContentSnapshotRecord,
  ContentVersionSummary,
  ContentWorkSummary
} from '../../server/features/content/content.repository'
import type { GraphDataEnvironment } from './environment'

export interface SnapshotResponse extends ContentSnapshotRecord {
  schemaVersion: 1
}

export interface ClientResult<T> {
  data: T
  etag: string | null
}

export class GraphDataClient {
  constructor(
    private readonly environment: GraphDataEnvironment,
    private readonly requestFetch: typeof fetch = fetch
  ) {}

  private redact(value: string): string {
    return value.split(this.environment.apiKey).join('[redacted]')
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<ClientResult<T>> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.environment.apiKey}`,
      ...Object.fromEntries(new Headers(init.headers).entries())
    }
    let response: Response
    try {
      response = await this.requestFetch(
        new URL(path, this.environment.baseUrl).toString(),
        { ...init, headers }
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Request failed'
      // eslint-disable-next-line preserve-caught-error -- The original cause may contain the API key.
      throw new Error(`Content API request failed: ${this.redact(message)}`)
    }
    if (!response.ok) {
      let statusMessage = response.statusText || 'Request failed'
      try {
        const body = await response.json() as { statusMessage?: string }
        if (body.statusMessage) statusMessage = body.statusMessage
      } catch {
        // The status code remains useful when the server does not return JSON.
      }
      throw new Error(`Content API ${response.status}: ${this.redact(statusMessage)}`)
    }
    const data = response.status === 204 ? undefined : await response.json()
    return { data: data as T, etag: response.headers.get('etag') }
  }

  list(): Promise<ClientResult<{ schemaVersion: 1, works: ContentWorkSummary[] }>> {
    return this.request('/api/content/works')
  }

  get(workId: string): Promise<ClientResult<SnapshotResponse>> {
    return this.request(`/api/content/works/${encodeURIComponent(workId)}`)
  }

  getVersion(workId: string, version: number): Promise<ClientResult<SnapshotResponse>> {
    return this.request(`/api/content/works/${encodeURIComponent(workId)}/versions/${version}`)
  }

  create(snapshot: WorkSnapshotInput): Promise<ClientResult<SnapshotResponse>> {
    return this.request('/api/content/works', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot)
    })
  }

  update(workId: string, etag: string, snapshot: WorkSnapshotInput): Promise<ClientResult<SnapshotResponse>> {
    return this.request(`/api/content/works/${encodeURIComponent(workId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'If-Match': etag },
      body: JSON.stringify(snapshot)
    })
  }

  delete(workId: string, etag: string, confirmedSlug: string): Promise<ClientResult<void>> {
    return this.request(`/api/content/works/${encodeURIComponent(workId)}`, {
      method: 'DELETE',
      headers: { 'If-Match': etag, 'X-Confirm-Work-Slug': confirmedSlug }
    })
  }

  versions(workId: string): Promise<ClientResult<{ schemaVersion: 1, versions: ContentVersionSummary[] }>> {
    return this.request(`/api/content/works/${encodeURIComponent(workId)}/versions`)
  }
}
