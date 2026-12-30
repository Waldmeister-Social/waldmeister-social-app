export const VERIFICATION_COLLECTION = 'app.bsky.graph.verification'

/**
 * Collection of the records that say what a verified account is. Each has the
 * record key of the `app.bsky.graph.verification` record it goes with, so other
 * apps keep working with that one alone.
 */
export const STATEMENT_COLLECTION = 'eu.waldmeister.graph.verification'

/**
 * Collection of the records that withdraw all verifications our verifiers gave an
 * account. Only those of our own account count.
 */
export const REVOCATION_COLLECTION = 'eu.waldmeister.graph.revocation'

/** The longest title, in characters. */
export const STATEMENT_TITLE_LENGTH = 64
