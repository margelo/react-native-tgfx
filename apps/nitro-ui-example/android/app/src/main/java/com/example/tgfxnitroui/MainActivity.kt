package com.example.tgfxnitroui

import android.os.Bundle
import com.margelo.nitro.tgfx.Tgfx
import com.margelo.nitroui.runtime.NitroActivity

class MainActivity : NitroActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    if (intent.getBooleanExtra("prewarmEarly", false)) Tgfx.prewarm()
    super.onCreate(savedInstanceState)
  }
}
