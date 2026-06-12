import { clipboard } from 'electron'
import type { Repos } from '../db/repos'
import type { Snippet } from '../../shared/types'

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function applyReplacements(repos: Repos, text: string, stage: 'pre' | 'post'): string {
  let out = text
  for (const r of repos.enabledReplacements(stage)) {
    try {
      const flags = r.case_sensitive ? 'g' : 'gi'
      const pattern = r.is_regex ? r.match : `\\b${escapeRegex(r.match)}\\b`
      out = out.replace(new RegExp(pattern, flags), r.replace_with)
    } catch {
      // invalid user regex — skip it
    }
  }
  return out
}

function normalizeForTrigger(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function expandTemplate(content: string): string {
  const now = new Date()
  return content
    .replace(/\{\{date\}\}/g, now.toLocaleDateString())
    .replace(/\{\{time\}\}/g, now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
    .replace(/\{\{clipboard\}\}/g, clipboard.readText())
}

/** If the transcript is exactly a snippet trigger phrase, return the expanded snippet. */
export function matchSnippet(repos: Repos, transcript: string): { snippet: Snippet; text: string } | null {
  const normalized = normalizeForTrigger(transcript)
  if (!normalized) return null
  for (const s of repos.enabledSnippets()) {
    if (normalizeForTrigger(s.trigger_phrase) === normalized) {
      return { snippet: s, text: expandTemplate(s.content) }
    }
  }
  return null
}
