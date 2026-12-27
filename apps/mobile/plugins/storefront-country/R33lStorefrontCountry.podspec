require 'json'

package = JSON.parse(File.read(File.join(__dir__, 'package.json')))

Pod::Spec.new do |s|
  s.name = 'R33lStorefrontCountry'
  s.version = package['version']
  s.summary = 'App Store storefront country for R33L'
  s.license = package['license']
  s.homepage = 'https://r33l.si'
  s.author = 'R33L'
  s.source = { :git => 'https://r33l.si', :tag => s.version.to_s }
  s.ios.deployment_target = '14.0'
  s.dependency 'Capacitor'
  s.swift_version = '5.1'
  s.source_files = 'ios/Sources/**/*.{swift,h,m,c,cc,mm,cpp}'
end