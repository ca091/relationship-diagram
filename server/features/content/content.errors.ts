export class ContentNotFoundError extends Error {
  constructor() {
    super('Content work or snapshot was not found')
    this.name = 'ContentNotFoundError'
  }
}

export class ContentSlugConflictError extends Error {
  constructor() {
    super('Work slug already exists')
    this.name = 'ContentSlugConflictError'
  }
}

export class ContentPreconditionError extends Error {
  constructor() {
    super('Current snapshot changed')
    this.name = 'ContentPreconditionError'
  }
}

export class ContentDeleteConfirmationError extends Error {
  constructor() {
    super('Delete confirmation slug does not match')
    this.name = 'ContentDeleteConfirmationError'
  }
}
