package com.margelo.nitro.tgfx

import android.content.Context
import com.margelo.nitro.NitroModules

internal object TgfxHost {
  fun prepare() = Unit

  fun loadLibrary() {
    System.loadLibrary("NitroTgfx")
  }

  val applicationContext: Context?
    get() = NitroModules.applicationContext
}
