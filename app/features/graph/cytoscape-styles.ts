import type cytoscape from 'cytoscape'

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
  { selector: 'edge.relationship--family', style: { 'line-color': '#a16207' } },
  { selector: 'edge.relationship--romance', style: { 'line-color': '#db2777' } },
  { selector: 'edge.relationship--friend', style: { 'line-color': '#16a34a' } },
  { selector: 'edge.relationship--enemy', style: { 'line-color': '#dc2626' } },
  { selector: 'edge.relationship--mentor', style: { 'line-color': '#7c3aed' } },
  { selector: 'edge.relationship--loyalty', style: { 'line-color': '#2563eb' } },
  { selector: 'edge.relationship--control', style: { 'line-color': '#ea580c' } },
  { selector: 'edge.relationship--other', style: { 'line-color': '#64748b' } },
  {
    selector: 'edge.is-directed',
    style: {
      'target-arrow-shape': 'triangle',
      'target-arrow-color': '#94a3b8'
    }
  },
  { selector: '.is-historical', style: { opacity: 0.55 } },
  { selector: '.is-selected', style: { opacity: 1 } },
  { selector: '.is-muted', style: { opacity: 0.25 } }
]
