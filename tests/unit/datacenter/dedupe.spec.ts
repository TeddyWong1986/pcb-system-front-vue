/**
 * T09: duplicate scoring (prototype mock-datacenter.js `evidence`). Business rules verified: fuzzy
 * signals only produce a candidate (score ≥ 40 opens a review case), a domain match is the only
 * "same company" signal, and the score is capped so it never pretends to be certainty.
 */
import { describe, it, expect } from 'vitest'
import { evidenceOf, normalizeEmail, type DuplicateEvidence } from '@/mock/datacenter'

type Subject = Parameters<typeof evidenceOf>[0]

function subject(over: Partial<Subject> = {}): Subject {
  return { companyName: 'Acme Circuits', domain: 'acme.example', countryCode: 'DE', ...over }
}

function rule(ev: DuplicateEvidence[], name: string): DuplicateEvidence | undefined {
  return ev.find((e) => e.rule === name)
}

describe('Data Center — duplicate evidence (T09)', () => {
  it('V-T09-020: same normalized name and country is strong evidence (55) and opens a case', () => {
    const r = evidenceOf(subject(), subject({ companyName: 'ACME CIRCUITS GMBH', domain: 'other.example' }))
    expect(r.score).toBe(55)
    expect(r.suspect).toBe(true)
    expect(rule(r.evidence, 'NAME_COUNTRY')?.level).toBe('strong')
    expect(rule(r.evidence, 'DOMAIN_DIFF')?.level).toBe('differs')
  })

  it('V-T09-021: same name in another country scores 20 — a candidate only, never a case', () => {
    const r = evidenceOf(subject(), subject({ countryCode: 'US', domain: 'other.example' }))
    expect(r.score).toBe(20)
    expect(r.suspect).toBe(false)
    expect(rule(r.evidence, 'COUNTRY_DIFF')).toBeUndefined()
  })

  it('V-T09-022: a shared domain root adds 25 and reaches the review threshold together with a name match', () => {
    const r = evidenceOf(subject({ companyName: 'Acme Nord', domain: 'acme-gmbh.example' }), subject({ companyName: 'Acme Süd', domain: 'acme.example' }))
    expect(rule(r.evidence, 'DOMAIN_ROOT')?.level).toBe('medium')
    expect(r.score).toBe(25)
    expect(r.suspect).toBe(false)

    const withName = evidenceOf(subject({ companyName: 'Acme Circuits', domain: 'acme-gmbh.example', countryCode: 'US' }), subject({ domain: 'acme.example' }))
    expect(withName.score).toBe(20 + 25)
    expect(withName.suspect).toBe(true)
  })

  it('V-T09-023: the same phone number adds 20', () => {
    const r = evidenceOf(
      subject({ companyName: 'Acme Nord', domain: 'nord.example', phone: '+49 30 1234567' }),
      subject({ companyName: 'Acme Süd', domain: 'sued.example', phone: '+49301234567' })
    )
    expect(rule(r.evidence, 'PHONE')?.level).toBe('medium')
    expect(r.score).toBe(20)
  })

  it('V-T09-024: an email on the other record’s website domain is strong evidence (45)', () => {
    const r = evidenceOf(
      subject({ companyName: 'Acme Handel', domain: null, countryCode: 'AT', email: 'einkauf@acme.example', emailStatus: 'VALID' }),
      subject({ email: null })
    )
    expect(rule(r.evidence, 'EMAIL_DOMAIN')?.level).toBe('strong')
    expect(r.score).toBe(45)
    expect(r.suspect).toBe(true)
  })

  it('V-T09-025: a free-mail address is never used as domain evidence', () => {
    const free = evidenceOf(subject({ companyName: 'Acme Handel', domain: null, email: 'einkauf@acme.example', emailStatus: 'FREEMAIL' }), subject())
    expect(rule(free.evidence, 'EMAIL_DOMAIN')).toBeUndefined()
    /* An invalid address never reaches this point: normalization drops it (email = null). */
    expect(normalizeEmail('einkauf@acme').email).toBeNull()
  })

  it('V-T09-026: the score is capped at 99 so it never claims certainty', () => {
    const r = evidenceOf(
      subject({ companyName: 'Acme Circuits', phone: '+49301234567', email: 'info@acme.example', emailStatus: 'VALID' }),
      subject({ phone: '+49301234567', companyName: 'Acme Circuits GmbH', countryCode: 'DE' })
    )
    expect(r.score).toBeLessThanOrEqual(99)
    expect(r.suspect).toBe(true)
  })
})
