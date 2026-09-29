import { fictionalSnapshot, fictionalWork } from './fictional-work'

export const readingEdition = {
  key: 'test-edition', title: '测试四章本',
  chapterIds: ['chapter-1', 'chapter-2', 'chapter-3', 'chapter-4']
}

export const readingSnapshot = {
  ...fictionalSnapshot,
  work: { ...fictionalSnapshot.work, readingEdition },
  characters: fictionalSnapshot.characters.map(character => character.key === 'borin'
    ? { ...character, activeRanges: [{ from: 2, to: 2 }, { from: 4, to: 4 }] }
    : character)
}

export const readingWork = {
  ...fictionalWork,
  work: { ...fictionalWork.work, readingEdition },
  characters: readingSnapshot.characters
}

export const readingManifest = {
  schemaVersion: 1 as const,
  work: {
    slug: 'the-signal', title: 'The Signal', unitType: 'episode' as const, totalUnits: 4
  },
  edition: { key: readingEdition.key, title: readingEdition.title },
  chapters: readingEdition.chapterIds.map((id, index) => ({
    id, title: `第${index + 1}章`, graphUnit: index + 1,
    ...(index === 3 ? {} : { file: `chapters/${id}.txt` })
  }))
}

export const readingTexts = {
  'chapters/chapter-1.txt': '第一章原文。\n\n城中传来一段信号。',
  'chapters/chapter-2.txt': '第二章原文。两人结识。',
  'chapters/chapter-3.txt': '第三章原文。案件结束。'
}
