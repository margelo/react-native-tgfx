internal import Foundation
internal import NitroModules
internal import UIKit

final class HybridTestFiles: HybridTestFilesSpec {
  private let root: URL = {
    let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let directory = caches.appendingPathComponent("tgfx-tests", isDirectory: true)
    try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    return directory
  }()

  var directory: String {
    return root.path
  }

  func writeBase64(name: String, base64: String) throws -> String {
    guard let data = Data(base64Encoded: base64, options: .ignoreUnknownCharacters) else {
      throw RuntimeError("\(name) is not valid base64")
    }
    let url = root.appendingPathComponent(name)
    try data.write(to: url, options: .atomic)
    return url.path
  }

  func writeText(name: String, contents: String) throws -> String {
    let url = root.appendingPathComponent(name)
    try contents.write(to: url, atomically: true, encoding: .utf8)
    return url.path
  }

  func readText(path: String) throws -> String {
    return (try? String(contentsOfFile: path, encoding: .utf8)) ?? ""
  }

  func size(path: String) throws -> Double {
    guard let attributes = try? FileManager.default.attributesOfItem(atPath: path),
      let size = attributes[.size] as? NSNumber
    else {
      return -1
    }
    return size.doubleValue
  }

  func remove(path: String) throws {
    try? FileManager.default.removeItem(atPath: path)
  }

  func recreateActivity() throws {}

  private var detached: (view: UIView, window: UIWindow)?

  func setRootInWindow(inWindow: Bool) throws {
    if inWindow {
      guard let detached else { return }
      detached.window.addSubview(detached.view)
      detached.view.frame = detached.window.bounds
      self.detached = nil
      return
    }
    let windows = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }
    guard let window = windows.first, let view = window.rootViewController?.view else {
      throw RuntimeError("no key window")
    }
    view.removeFromSuperview()
    detached = (view, window)
  }
}
