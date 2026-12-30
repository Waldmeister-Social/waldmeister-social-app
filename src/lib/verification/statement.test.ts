import {BRAND} from '#/config/brand'
import {
  cleanTitle,
  isReservedTitle,
  type IssuedStatement,
  mayState,
  parseStatement,
  resolveStatements,
  type VerifierRights,
} from './statement'

const SUBJECT = 'did:plc:subject'
const now = new Date('2026-12-30T12:00:00.000Z')

function rights(overrides: Partial<VerifierRights> = {}): VerifierRights {
  return {
    source: 'own',
    organization: false,
    publicBody: false,
    isOwner: false,
    ...overrides,
  }
}

function record(overrides: Record<string, unknown> = {}) {
  return {
    subject: SUBJECT,
    kind: 'officeHolder',
    title: 'Mitglied des Bundestages',
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

function parse(value: unknown, by = rights({publicBody: true})) {
  return parseStatement(value, {subject: SUBJECT, rights: by, now})
}

describe('mayState', () => {
  it.each([
    [{kind: 'person'}, {}, true],
    [{kind: 'person', title: 'Kandidatin'}, {}, false],
    [{kind: 'person', title: 'Kandidatin'}, {publicBody: true}, true],
    [{kind: 'organization'}, {}, false],
    [{kind: 'organization'}, {publicBody: true}, false],
    [{kind: 'organization'}, {organization: true}, true],
    [{kind: 'publicBody'}, {organization: true}, false],
    [{kind: 'officeHolder', title: 'MdB'}, {publicBody: true}, true],
    [{kind: 'publicBody'}, {isOwner: true}, true],
    // Rights only count on our own lists
    [{kind: 'organization'}, {source: 'external', organization: true}, false],
  ] as const)('%j by %j: %j', (statement, by, expected) => {
    expect(mayState(rights(by), statement)).toBe(expected)
  })
})

describe('isReservedTitle', () => {
  it.each([
    [`Team ${BRAND.name}`, true],
    [`${BRAND.name.toUpperCase()}-Team`, true],
    [`Im T.e.a.m  ${BRAND.name} 🌿`, true],
    [`Chef von ${BRAND.name}`, false],
    ['Teamleiterin', false],
    ['', false],
  ])('%s: %s', (title, expected) => {
    expect(isReservedTitle(title)).toBe(expected)
  })
})

describe('parseStatement', () => {
  it('drops a title that claims to be on our team', () => {
    expect(parse(record({title: `Team ${BRAND.name}`}))?.title).toBeUndefined()
  })

  it('reads a statement', () => {
    expect(parse(record({validUntil: '2029-10-01T00:00:00.000Z'}))).toEqual({
      kind: 'officeHolder',
      title: 'Mitglied des Bundestages',
      validUntil: '2029-10-01T00:00:00.000Z',
      createdAt: '2026-12-01T00:00:00.000Z',
    })
  })

  it.each([
    ['nothing', null],
    ['another account', record({subject: 'did:plc:other'})],
    ['an unknown kind', record({kind: 'royalty'})],
    ['an expired one', record({validUntil: '2026-12-30T11:59:59.000Z'})],
    ['an unreadable end', record({validUntil: 'forever'})],
    ['an end that is no text', record({validUntil: 5})],
  ])('does not count %s', (_, value) => {
    expect(parse(value)).toBeUndefined()
  })

  it('does not count what the issuer may not state', () => {
    expect(parse(record(), rights({organization: true}))).toBeUndefined()
  })
})

describe('cleanTitle', () => {
  it('leaves one short line of plain text', () => {
    expect(cleanTitle('  Mitglied\n des \u202eBundestages\u202c ')).toBe(
      'Mitglied des Bundestages',
    )
    expect(cleanTitle('x'.repeat(200))).toHaveLength(64)
  })
})

describe('resolveStatements', () => {
  function by(
    issuer: string,
    overrides: Partial<IssuedStatement> = {},
  ): IssuedStatement {
    return {
      issuer,
      kind: 'publicBody',
      createdAt: '2026-12-01T00:00:00.000Z',
      byOwner: false,
      ...overrides,
    }
  }

  it('takes an account without a statement for a person', () => {
    expect(resolveStatements([])).toEqual({kind: 'person', isDisputed: false})
  })

  it('goes by what all agree on', () => {
    expect(
      resolveStatements([by('a'), by('b', {createdAt: '2020'})]),
    ).toMatchObject({kind: 'publicBody', isDisputed: false})
  })

  it('falls back to a person when verifiers disagree, whatever the dates', () => {
    expect(
      resolveStatements([
        by('a'),
        by('b', {kind: 'organization', createdAt: '2099-01-01T00:00:00.000Z'}),
      ]),
    ).toEqual({kind: 'person', isDisputed: true})
  })

  it('leaves the last word to the owner', () => {
    expect(
      resolveStatements([
        by('a', {kind: 'organization'}),
        by('b', {kind: 'organization'}),
        by('owner', {byOwner: true}),
      ]),
    ).toMatchObject({kind: 'publicBody', isDisputed: false})
  })

  it('goes by the latest of one verifier’s own statements', () => {
    expect(
      resolveStatements([
        by('a', {kind: 'organization', createdAt: '2026-12-02'}),
        by('a'),
      ]),
    ).toMatchObject({kind: 'organization'})
  })

  it('takes the title from whoever gives one, unless they differ', () => {
    const office = {kind: 'officeHolder'} as const
    expect(
      resolveStatements([by('a', office), by('b', {...office, title: 'MdB'})]),
    ).toMatchObject({kind: 'officeHolder', title: 'MdB', isDisputed: false})
    const disputed = resolveStatements([
      by('a', {...office, title: 'MdL'}),
      by('b', {...office, title: 'MdB'}),
    ])
    expect(disputed).toEqual({kind: 'officeHolder', isDisputed: true})
  })
})
