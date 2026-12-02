package com.margelo.nitro.app.testfiles

import android.util.Base64
import com.margelo.nitro.renderer.AndroidHost
import java.io.File

class HybridTestFiles : HybridTestFilesSpec() {
  private val root: File by lazy {
    val context = AndroidHost.context.applicationContext
    val base = context.getExternalFilesDir(null) ?: context.cacheDir
    File(base, "tgfx-tests").apply { mkdirs() }
  }

  override val directory: String
    get() = root.absolutePath

  override fun writeBase64(name: String, base64: String): String {
    val file = File(root, name)
    file.writeBytes(Base64.decode(base64, Base64.DEFAULT))
    return file.absolutePath
  }

  override fun writeText(name: String, contents: String): String {
    val file = File(root, name)
    file.writeText(contents)
    return file.absolutePath
  }

  private fun dump(view: android.view.View, depth: Int, out: StringBuilder) {
    out.append(" ".repeat(depth)).append(view.javaClass.simpleName)
      .append(" req=").append(view.isLayoutRequested)
      .append(" laid=").append(view.isLaidOut)
      .append(" att=").append(view.isAttachedToWindow)
      .append(" dirty=").append(view.isDirty)
      .append(" hw=").append(view.isHardwareAccelerated)
      .append(" ").append(view.width).append("x").append(view.height).append(";")
    if (view is android.view.ViewGroup) {
      for (index in 0 until view.childCount) dump(view.getChildAt(index), depth + 1, out)
    }
  }

  override fun readText(path: String): String {
    if (path == "@prewarm") {
      com.margelo.nitro.tgfx.Tgfx.prewarm()
      return "requested"
    }
    if (path == "@layout") {
      val out = StringBuilder()
      dump(AndroidHost.activity.findViewById(android.R.id.content), 0, out)
      return out.toString()
    }
    val file = File(path)
    return if (file.isFile) file.readText() else ""
  }

  override fun size(path: String): Double {
    val file = File(path)
    return if (file.isFile) file.length().toDouble() else -1.0
  }

  override fun remove(path: String) {
    File(path).delete()
  }

  override fun recreateActivity() {
    AndroidHost.activity.recreate()
  }

  override fun setRootInWindow(inWindow: Boolean) {}

  companion object : HybridTestFilesSpec.Companion {
    override fun constructor() = HybridTestFiles()
  }
}
