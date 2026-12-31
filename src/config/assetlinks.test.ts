import assetlinks from '../../bskyweb/static/.well-known/assetlinks.json'
import brand from './brand.json'

it('lets our Android app, and no other, open our links', () => {
  expect(assetlinks.map(link => link.target.package_name)).toEqual([
    brand.androidPackage,
  ])
  for (const {relation, target} of assetlinks) {
    expect(relation).toEqual(['delegate_permission/common.handle_all_urls'])
    for (const fingerprint of target.sha256_cert_fingerprints) {
      expect(fingerprint).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)
    }
  }
})
