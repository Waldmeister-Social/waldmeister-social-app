import {BRAND} from '#/config/brand'
import {STATEMENT_COLLECTION, STATEMENT_TITLE_LENGTH} from './const'
import {simplify} from './names'

/**
 * What a verified account is. A person holding public office is marked like a
 * public body, but keeps the round avatar of a person.
 */
export type VerificationKind =
  'person' | 'organization' | 'publicBody' | 'officeHolder'

/** What a verifier may state about others. Every verifier may verify people. */
export type VerifierRights = {
  /** Whose verifier it is, see `VerificationSource`. */
  source: 'own' | 'external'
  /** May verify accounts as organizations. */
  organization: boolean
  /** May verify public bodies and people in or running for public office. */
  publicBody: boolean
  /** Owns the lists of verifiers, and has the last word. */
  isOwner: boolean
}

/** The content of an `eu.waldmeister.graph.verification` record. */
export type VerificationStatement = {
  kind: VerificationKind
  title?: string
  validUntil?: string
  /** When verifiers mean to look at it again. It stays valid. */
  reviewOn?: string
  createdAt: string
}

export type IssuedStatement = VerificationStatement & {
  issuer: string
  /** Whether the owner of the verifier lists made it. */
  byOwner: boolean
}

const KINDS: readonly string[] = [
  'person',
  'organization',
  'publicBody',
  'officeHolder',
] satisfies VerificationKind[]

/** Whether a verifier may say this. */
export function mayState(
  rights: VerifierRights,
  {kind, title}: Pick<VerificationStatement, 'kind' | 'title'>,
): boolean {
  if (rights.source !== 'own') return kind === 'person' && !title
  if (rights.isOwner) return true
  if (kind === 'organization') return rights.organization && !title
  // A title often says something about public office, also on a candidate
  if (kind !== 'person' || title) return rights.publicBody
  return true
}

/**
 * One line of plain text: without line breaks, control characters, and those
 * that change the text direction of what follows.
 */
export function cleanTitle(title: string): string {
  const line = title
    .replace(
      /[\p{Cc}\p{Zl}\p{Zp}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
  return Array.from(line).slice(0, STATEMENT_TITLE_LENGTH).join('').trim()
}

const SIMPLE_BRAND_NAME = simplify(BRAND.name)

/**
 * Whether a title claims that someone is on our team. That is for the team list
 * alone to say, so that nobody passes for a member. Other roles are fine.
 */
export function isReservedTitle(title: string): boolean {
  const simple = simplify(title)
  return (
    simple.includes(`team${SIMPLE_BRAND_NAME}`) ||
    simple.includes(`${SIMPLE_BRAND_NAME}team`)
  )
}

/** The URI of the statement that goes with a verification record. */
export function statementUri(issuer: string, rkey: string): string {
  return `at://${issuer}/${STATEMENT_COLLECTION}/${rkey}`
}

/**
 * Reads a statement record. Returns undefined for one that does not count: about
 * another account, expired, malformed, or beyond what its issuer may state.
 */
export function parseStatement(
  value: unknown,
  {subject, rights, now}: {subject: string; rights: VerifierRights; now: Date},
): VerificationStatement | undefined {
  if (!value || typeof value !== 'object') return undefined
  const record = value as Record<string, unknown>
  const {kind, createdAt, validUntil} = record
  if (record.subject !== subject) return undefined
  if (typeof kind !== 'string' || !KINDS.includes(kind)) return undefined
  if (typeof createdAt !== 'string') return undefined
  if (validUntil !== undefined) {
    // An end that cannot be read must not mean "forever"
    if (typeof validUntil !== 'string') return undefined
    if (!(new Date(validUntil).getTime() > now.getTime())) return undefined
  }
  const title =
    typeof record.title === 'string' ? cleanTitle(record.title) : undefined
  const statement: VerificationStatement = {
    kind: kind as VerificationKind,
    createdAt,
    ...(title && !isReservedTitle(title) ? {title} : {}),
    ...(validUntil ? {validUntil} : {}),
    ...(typeof record.reviewOn === 'string' &&
    !Number.isNaN(new Date(record.reviewOn).getTime())
      ? {reviewOn: record.reviewOn}
      : {}),
  }
  return mayState(rights, statement) ? statement : undefined
}

export type ResolvedStatement = Pick<
  VerificationStatement,
  'kind' | 'title' | 'validUntil' | 'reviewOn'
> & {
  /** Verifiers disagree on what the account is, so it is only a person. */
  isDisputed: boolean
}

/**
 * What an account is, from everything our verifiers state about it.
 *
 * The owner of the verifier lists has the last word. Otherwise all who state
 * something have to agree. "The latest one wins" would be no way out, because
 * issuers are free to choose the date in their records. A verification without a
 * statement disagrees with nobody.
 */
export function resolveStatements(
  statements: IssuedStatement[],
): ResolvedStatement {
  // Within one account's own statements, the date is as good as any other
  const byIssuer = new Map<string, IssuedStatement>()
  for (const statement of statements) {
    const other = byIssuer.get(statement.issuer)
    if (!other || other.createdAt < statement.createdAt) {
      byIssuer.set(statement.issuer, statement)
    }
  }
  const all = [...byIssuer.values()]
  const byOwner = all.filter(s => s.byOwner)
  const deciding = byOwner.length > 0 ? byOwner : all

  if (deciding.length === 0) return {kind: 'person', isDisputed: false}

  const [{kind}] = deciding
  if (deciding.some(s => s.kind !== kind)) {
    return {kind: 'person', isDisputed: true}
  }
  const titled = deciding.filter(s => s.title)
  const isTitleDisputed = titled.some(s => s.title !== titled[0].title)
  const chosen = titled[0] ?? deciding[0]
  return {
    kind,
    ...(chosen.title && !isTitleDisputed ? {title: chosen.title} : {}),
    ...(chosen.validUntil && !isTitleDisputed
      ? {validUntil: chosen.validUntil}
      : {}),
    ...(chosen.reviewOn && !isTitleDisputed ? {reviewOn: chosen.reviewOn} : {}),
    isDisputed: isTitleDisputed,
  }
}
