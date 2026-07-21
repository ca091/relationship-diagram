import { describe, expect, it } from 'vitest'

import {
  contentOriginSchema,
  contentVersionSchema,
  evidenceTargetKindSchema,
  mutableRevisionStatusSchema,
  reviewStatusSchema,
  stableKeySchema,
  workCreateSchema,
  workMetadataSchema
} from '../../../server/features/revisions/revision.schema'

describe('revision schemas', () => {
  it('defines the managed-content enum values explicitly', () => {
    expect(contentOriginSchema.options).toEqual(['manual', 'ai'])
    expect(reviewStatusSchema.options).toEqual(['confirmed', 'needs_review', 'rejected'])
    expect(mutableRevisionStatusSchema.options).toEqual(['draft', 'review'])
    expect(evidenceTargetKindSchema.options).toEqual(['character', 'relationship'])
  })

  it('requires positive optimistic content versions', () => {
    expect(contentVersionSchema.safeParse(1).success).toBe(true)
    expect(contentVersionSchema.safeParse(0).success).toBe(false)
    expect(contentVersionSchema.safeParse(1.5).success).toBe(false)
  })

  it('bounds optional work metadata', () => {
    expect(workMetadataSchema.safeParse({
      originalTitle: 'The Signal',
      description: 'A compact fictional work.',
      year: 2026,
      coverUrl: 'https://example.test/cover.jpg'
    }).success).toBe(true)
    expect(workMetadataSchema.safeParse({ year: 0 }).success).toBe(false)
    expect(workMetadataSchema.safeParse({ description: 'x'.repeat(4001) }).success).toBe(false)
    expect(workMetadataSchema.safeParse({ coverUrl: 'not-a-url' }).success).toBe(false)
  })

  it('accepts URL-safe entity keys and relationship-style keys', () => {
    expect(stableKeySchema.safeParse('hero-one').success).toBe(true)
    expect(stableKeySchema.safeParse('hero:friend:guide').success).toBe(true)
    expect(stableKeySchema.safeParse('Hero One').success).toBe(false)
  })

  it('parses the complete empty-work creation contract', () => {
    expect(workCreateSchema.parse({
      slug: 'the-signal',
      title: 'The Signal',
      unitType: 'episode',
      totalUnits: 4,
      year: 2026
    })).toEqual({
      slug: 'the-signal',
      title: 'The Signal',
      unitType: 'episode',
      totalUnits: 4,
      year: 2026
    })
    expect(workCreateSchema.safeParse({
      slug: 'The Signal',
      title: 'The Signal',
      unitType: 'episode',
      totalUnits: 0
    }).success).toBe(false)
  })
})
