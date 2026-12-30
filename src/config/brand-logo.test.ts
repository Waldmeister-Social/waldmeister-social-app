import generated from '#/config/brand-logo.generated.json'

/*
 * The logo is on a page many times over. IDs then exist more than once, and
 * Firefox at times drew only a quarter of a mark put together from a mask and
 * references.
 */
it.each(Object.entries(generated))('draws %s without references', (_, logo) => {
  expect(logo.xml).not.toMatch(/\sid=|url\(#|href=/)
})
