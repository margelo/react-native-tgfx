require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "NitroTgfx"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = { :type => package["license"], :text => ["LICENSE", "NOTICE"].map { |f| File.read(File.join(__dir__, f), encoding: "UTF-8") }.join("\n") }
  s.authors      = package["author"]
  s.source       = { :git => "https://github.com/margelo/react-native-tgfx.git", :tag => "#{s.version}" }
  s.ios.deployment_target = "16.0"
end
