import type cytoscape from 'cytoscape'

import type { RelationshipType } from './graph.schema'

export const relationshipColors = {
  family: '#a16207',
  romance: '#db2777',
  friend: '#16a34a',
  enemy: '#dc2626',
  mentor: '#7c3aed',
  loyalty: '#2563eb',
  control: '#ea580c',
  other: '#64748b'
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
      color: '#f8fafc',
      'background-color': '#334155',
      'border-color': '#94a3b8',
      'border-width': 2,
      width: 52,
      height: 52,
      'text-valign': 'bottom',
      'text-margin-y': 8,
      'font-size': 12
    }
  },
  {
    selector: 'node.faction',
    style: {
      label: 'data(label)',
      color: '#334155',
      'background-color': '#e2e8f0',
      'border-color': '#94a3b8',
      'border-width': 1,
      padding: '24px',
      'compound-sizing-wrt-labels': 'include',
      'text-valign': 'top',
      'text-halign': 'center',
      'font-size': 14
    }
  },
  {
    selector: 'edge.relationship',
    style: {
      width: 2,
      'line-color': '#94a3b8',
      'curve-style': 'bezier',
      label: 'data(label)',
      'font-size': 10,
      'text-background-color': '#ffffff',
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
      'border-color': '#2563eb',
      'border-width': 5
    }
  },
  {
    selector: 'edge.is-selected',
    style: {
      width: 5
    }
  },
  { selector: '.is-historical', style: { opacity: 0.55 } },
  { selector: '.is-muted', style: { opacity: 0.25 } },
  { selector: '.is-selected', style: { opacity: 1 } }
]
