import type cytoscape from 'cytoscape'

import type { RelationshipType } from './graph.schema'

export const relationshipColors = {
  family: '#a16207',
  romance: '#c24170',
  friend: '#2f855a',
  enemy: '#c2413a',
  mentor: '#7c5cba',
  loyalty: '#2f6fc4',
  control: '#c56a2d',
  other: '#64756b'
} satisfies Record<RelationshipType, string>

const relationshipTypeStyles: cytoscape.StylesheetJson = (
  Object.entries(relationshipColors) as [RelationshipType, string][]
).map(([relationshipType, color]) => ({
  selector: `edge.relationship--${relationshipType}`,
  style: {
    'line-color': color,
    'target-arrow-color': color
  }
}))

export const cytoscapeStyles: cytoscape.StylesheetJson = [
  {
    selector: 'node.character',
    style: {
      label: 'data(label)',
      color: '#22362f',
      'background-color': '#315747',
      'border-color': '#b9ded0',
      'border-width': 2,
      width: 52,
      height: 52,
      'text-valign': 'bottom',
      'text-margin-y': 8,
      'text-outline-color': '#f8faf8',
      'text-outline-width': 3,
      'font-size': 12,
      'min-zoomed-font-size': 8
    }
  },
  {
    selector: 'node.character[importance = 3]',
    style: {
      'font-size': 14,
      'font-weight': 700,
      'min-zoomed-font-size': 4
    }
  },
  {
    selector: 'node.character.is-contextual',
    style: {
      'min-zoomed-font-size': 4
    }
  },
  {
    selector: 'node.faction',
    style: {
      label: 'data(label)',
      color: '#22362f',
      'background-color': '#dde6df',
      'border-color': '#9eaea2',
      'border-width': 1,
      padding: '24px',
      'compound-sizing-wrt-labels': 'include',
      'text-valign': 'top',
      'text-halign': 'center',
      'font-size': 14,
      'min-zoomed-font-size': 7
    }
  },
  {
    selector: 'edge.relationship',
    style: {
      width: 2,
      'line-color': '#738278',
      'curve-style': 'bezier',
      label: '',
      opacity: 0.52,
      'font-size': 10,
      'min-zoomed-font-size': 7,
      'text-background-color': '#f8faf8',
      'text-background-opacity': 1,
      'text-background-padding': '2px'
    }
  },
  ...relationshipTypeStyles,
  {
    selector: 'edge.is-directed',
    style: {
      'target-arrow-shape': 'triangle'
    }
  },
  {
    selector: 'node.is-selected',
    style: {
      'border-color': '#3b8d76',
      'border-width': 5
    }
  },
  {
    selector: 'edge.is-selected',
    style: {
      width: 5,
      label: 'data(label)',
      'min-zoomed-font-size': 3,
      opacity: 1,
      'z-index': 10
    }
  },
  {
    selector: 'edge.is-contextual',
    style: {
      width: 3,
      label: 'data(label)',
      'min-zoomed-font-size': 3,
      opacity: 1,
      'z-index': 9
    }
  },
  { selector: '.is-historical', style: { opacity: 0.55 } },
  { selector: '.is-muted', style: { opacity: 0.1 } },
  { selector: '.is-selected', style: { opacity: 1 } }
]
