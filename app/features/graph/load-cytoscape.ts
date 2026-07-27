let cytoscapeModule: ReturnType<typeof registerCytoscape> | undefined

const registerCytoscape = async () => {
  const [cytoscape, { default: registerFcose }] = await Promise.all([
    import('cytoscape'),
    import('cytoscape-fcose')
  ])
  cytoscape.default.use(registerFcose)
  return cytoscape
}

export const loadCytoscape = () => {
  cytoscapeModule ??= registerCytoscape()
  return cytoscapeModule
}
