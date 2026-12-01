package com.margelo.nitro.tgfx

import android.content.Context
import com.facebook.soloader.nativeloader.NativeLoader
import com.facebook.soloader.nativeloader.SystemDelegate
import com.margelo.nitro.renderer.AndroidHost

internal object TgfxHost {
  fun prepare() {
    NativeLoader.initIfUninitialized(SystemDelegate())
  }

  fun loadLibrary() {
    System.loadLibrary("NitroUIRuntime")
  }

  val applicationContext: Context?
    get() = AndroidHost.context.applicationContext
}
