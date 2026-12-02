// swift-tools-version: 6.4

import Foundation
import PackageDescription

let packageDirectory = URL(fileURLWithPath: Context.packageDirectory)
guard FileManager.default.fileExists(atPath: packageDirectory.appendingPathComponent("core/ios/libs/libtgfx.xcframework").path) else {
  fatalError("[nitro-ui-tgfx] core/ios/libs/libtgfx.xcframework is missing. Run `bun run bootstrap` from the repository root.")
}

let name = "NitroTgfx"
let generated = "nitrogen/generated"
let nitroDependencies: [Target.Dependency] = [
  .product(name: "NitroModules", package: "nitro-core"),
  .product(name: "NitroUIRenderer", package: "nitro-ui-renderer"),
]
let cxxSettings: [CXXSetting] = [
  .define("DEBUG", .when(configuration: .debug)),
  .define("NDEBUG", .when(configuration: .release)),
  .disableWarning("nullability-extension"),
]
let engineAreas = ["Buffers", "Core", "Export", "Image", "Offscreen", "Path", "Render", "Scene", "TextLayout"]
let engineHeaders = ["core/cpp"] + engineAreas.map { "core/cpp/\($0)" } + [
  "core/cpp/third_party/harfbuzz", "core/cpp/third_party/tgfx/include",
]
func engineHeaderSearchPaths(from prefix: String) -> [CXXSetting] {
  engineHeaders.map { .headerSearchPath("\(prefix)\($0)") }
}
let engineSources = ["core/cpp", "\(generated)/shared/c++"]
let viewSources = ["TgfxAutoreleasePool.mm", "TgfxMetalView.mm", "TgfxPrewarm.mm", "TgfxVideoFrame.mm"]
let viewHeaders = ["TgfxMetalView.h", "TgfxPrewarm.h", "TgfxVideoFrame.h"]
let swiftSources = ["core/ios/HybridTgfxVideo.swift", "ios/HybridTgfxView.swift", "\(generated)/apple/swift"]
let bridgeSources = ["c++", "\(name)-Swift-Cxx-Bridge.cpp", "\(name)Autolinking.cpp"]

let package = Package(
  name: name,
  platforms: [.iOS(.v16)],
  products: [
    .library(name: name, targets: ["\(name)Cxx", "\(name)ObjC", name, "\(name)SwiftBridge"])
  ],
  dependencies: [
    .package(path: "../nitro-core"),
    .package(path: "../nitro-ui-renderer"),
  ],
  targets: [
    .binaryTarget(name: "tgfx", path: "core/ios/libs/libtgfx.xcframework"),
    .target(
      name: "\(name)Cxx",
      dependencies: [.target(name: "tgfx")] + nitroDependencies,
      path: ".",
      exclude: excludes(in: ".", keeping: engineSources) + [
        "core/cpp/third_party", "\(generated)/shared/c++/include",
      ],
      sources: engineSources,
      publicHeadersPath: "\(generated)/shared/c++/include",
      cxxSettings: cxxSettings + engineHeaderSearchPaths(from: ""),
      linkerSettings: [
        .linkedFramework("CoreGraphics"),
        .linkedFramework("CoreText"),
        .linkedFramework("CoreVideo"),
        .linkedFramework("Foundation"),
        .linkedFramework("ImageIO"),
        .linkedFramework("Metal"),
        .linkedFramework("QuartzCore"),
        .linkedFramework("UIKit"),
      ]
    ),
    .target(
      name: "\(name)ObjC",
      dependencies: [.target(name: "\(name)Cxx")],
      path: "core/ios",
      exclude: excludes(in: "core/ios", keeping: viewSources + viewHeaders),
      sources: viewSources,
      publicHeadersPath: ".",
      cxxSettings: cxxSettings + engineHeaderSearchPaths(from: "../../")
    ),
    .target(
      name: "\(name)AppleCxx",
      dependencies: [.target(name: "\(name)Cxx")] + nitroDependencies,
      path: "\(generated)/apple/\(name)AppleCxx",
      cxxSettings: cxxSettings
    ),
    .target(
      name: name,
      dependencies: [.target(name: "\(name)AppleCxx"), .target(name: "\(name)ObjC")] + nitroDependencies,
      path: ".",
      exclude: excludes(in: ".", keeping: swiftSources),
      sources: swiftSources,
      cxxSettings: cxxSettings,
      swiftSettings: [
        .swiftLanguageMode(.v5),
        .unsafeFlags(["-strict-concurrency=minimal"]),
        .enableUpcomingFeature("InternalImportsByDefault"),
        .enableUpcomingFeature("MemberImportVisibility"),
        .interoperabilityMode(.Cxx),
        .unsafeFlags(["-Xfrontend", "-clang-header-expose-decls=has-expose-attr-or-stdlib"]),
        .unsafeFlags([
          "-Xfrontend", "-clang-header-expose-module",
          "-Xfrontend", "NitroModules=NitroModules-Swift.h",
        ]),
      ]
    ),
    .target(
      name: "\(name)SwiftBridge",
      dependencies: [.target(name: name), .target(name: "\(name)AppleCxx")] + nitroDependencies,
      path: "\(generated)/apple",
      exclude: excludes(in: "\(generated)/apple", keeping: bridgeSources) + ["c++/include"],
      sources: bridgeSources,
      publicHeadersPath: "c++/include",
      cxxSettings: cxxSettings + engineHeaderSearchPaths(from: "../../../") + [
        .unsafeFlags(["-I${GENERATED_MODULEMAP_DIR}", "-fno-modules"])
      ]
    ),
  ],
  cxxLanguageStandard: .cxx20
)

func excludes(in path: String, keeping sources: [String]) -> [String] {
  var parents: Set<String> = [""]
  for source in sources {
    var components = source.split(separator: "/").dropLast()
    while !components.isEmpty {
      parents.insert(components.joined(separator: "/"))
      components = components.dropLast()
    }
  }
  let root = URL(fileURLWithPath: Context.packageDirectory).appendingPathComponent(path)
  return parents.sorted().flatMap { parent in
    let entries =
      (try? FileManager.default.contentsOfDirectory(
        atPath: root.appendingPathComponent(parent).path)) ?? []
    return entries.sorted().compactMap { entry in
      let entryPath = parent.isEmpty ? entry : "\(parent)/\(entry)"
      return entry.hasPrefix(".") || sources.contains(entryPath) || parents.contains(entryPath)
        ? nil : entryPath
    }
  }
}
