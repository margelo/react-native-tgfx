package com.margelo.nitro.tgfx

import android.content.Context
import android.graphics.Canvas
import android.view.TextureView
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.annotation.Keep
import com.facebook.proguard.annotations.DoNotStrip
import com.margelo.nitro.core.ArrayBuffer
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.Promise
import com.margelo.nitro.core.RuntimeResources
import com.margelo.nitro.core.callSync
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.HybridViewSpec
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

private class HostLayout(context: Context) : FrameLayout(context) {
  fun setCanvas(child: View) {
    removeAllViews()
    addView(
      child,
      LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    )
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    getChildAt(0)?.measure(
      MeasureSpec.makeMeasureSpec(r - l, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(b - t, MeasureSpec.EXACTLY)
    )
    super.onLayout(changed, l, t, r, b)
  }

  override fun dispatchDraw(canvas: Canvas) {
    val child = getChildAt(0)
    if (!canvas.isHardwareAccelerated && child is TextureView && child.isAvailable) {
      val frame = child.bitmap
      if (frame != null) {
        canvas.drawBitmap(frame, 0f, 0f, null)
        return
      }
    }
    super.dispatchDraw(canvas)
  }
}

class HybridTgfxSnapshot(
  private val bytes: ArrayBuffer,
  override val width: Double,
  override val height: Double,
  override val format: String,
) : HybridTgfxSnapshotSpec() {
  override fun data(): ArrayBuffer = bytes
}

@Keep
@DoNotStrip
class HybridTgfxView private constructor(
  private val context: Context,
  private val host: HostLayout,
  override val nativeState: ViewState,
) : HybridTgfxViewSpec(), NativeView, ViewOperations by nativeState, AutoCloseable {
  private val target = TgfxRenderTarget()

  init {
    nativeState.bind(this)
    RuntimeResources.register(this)
    applyCanvas()
  }

  private fun applyCanvas() {
    val canvas =
      if (inHierarchy) {
        TgfxTextureView(context, target).also { it.setOpaqueSurface(opaque) }
      } else {
        TgfxSurfaceView(context, target).also { it.setOpaqueSurface(opaque) }
      }
    host.setCanvas(canvas)
  }

  override var inHierarchy: Boolean = false
    set(value) {
      if (field == value) {
        return
      }
      field = value
      applyCanvas()
    }

  override var opaque: Boolean = false
    set(value) {
      if (field == value) {
        return
      }
      field = value
      target.setOpaque(value)
      applyCanvas()
    }

  override fun setScene(scene: Callback<() -> ArrayBuffer>, strings: Array<String>, awaitValues: Boolean?) {
    target.setScene(scene.callSync().getBuffer(false), strings, awaitValues == true)
  }

  override fun setRetainedScene(delta: Callback<() -> ArrayBuffer>, strings: Array<String>, awaitValues: Boolean?) {
    target.setRetainedScene(delta.callSync().getBuffer(false), strings, awaitValues == true)
  }

  override fun invalidate() {
    target.requestRender()
  }

  override fun setViewport(viewport: DoubleArray) {
    if (viewport.size < 3) {
      return
    }
    target.setViewport(viewport[0].toFloat(), viewport[1].toFloat(), viewport[2].toFloat())
  }

  override fun setColorSpace(colorSpace: String) {
    target.setColorSpace(colorSpace == "display-p3")
  }

  override fun setValues(values: DoubleArray) {
    target.setValues(values)
  }

  override fun bindValues(values: Callback<() -> ArrayBuffer>) {
    target.bindValues(values.callSync())
  }

  override fun pushValues(): Boolean {
    return target.pushValues()
  }

  override fun setStringValues(indices: DoubleArray, values: Array<String>) {
    target.setStringValues(indices, values)
  }

  override fun hitTest(x: Double, y: Double, precise: Boolean): DoubleArray {
    return target.hitTest(x.toFloat(), y.toFloat(), precise)
  }

  override fun snapshot(options: NativeSnapshotOptions): Promise<HybridTgfxSnapshotSpec> {
    val promise = Promise<HybridTgfxSnapshotSpec>()
    target.snapshot(options, "") { data, width, height, error ->
      when {
        error != null -> promise.reject(RuntimeException(error))
        data == null ->
          promise.reject(RuntimeException("[tgfx] snapshot: the readback produced no bytes"))
        else -> promise.resolve(
          HybridTgfxSnapshot(
            ArrayBuffer.copy(data),
            width.toDouble(),
            height.toDouble(),
            options.format
          )
        )
      }
    }
    return promise
  }

  override fun save(path: String, options: NativeSnapshotOptions): Promise<Unit> {
    val promise = Promise<Unit>()
    target.snapshot(options, path) { _, _, _, error ->
      if (error != null) promise.reject(RuntimeException(error)) else promise.resolve(Unit)
    }
    return promise
  }

  override fun appendChild(child: HybridViewSpec) = rejectChildren()

  override fun insertBefore(child: HybridViewSpec, beforeChild: HybridViewSpec) = rejectChildren()

  override fun removeChild(child: HybridViewSpec) = rejectChildren()

  private fun rejectChildren(): Nothing = throw IllegalStateException("HybridTgfxView does not support children!")

  override fun close() {
    target.release()
  }

  protected fun finalize() {
    target.release()
  }

  companion object : HybridTgfxViewSpec.Companion {
    override fun constructor(): HybridTgfxView {
      val context = AndroidHost.context
      val host = HostLayout(context)
      return HybridTgfxView(context, host, ViewState(host))
    }
  }
}
