package id.tahfidz.mutabaah

import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  // Tombol kembali Android menutup lembar yang terbuka, lalu mundur di riwayat halaman, baru keluar dari aplikasi.
  override val handleBackNavigation: Boolean = true

  override fun onWebViewCreate(webView: WebView) {
    // Didaftarkan setelah penangan bawaan (riwayat halaman), jadi dijalankan lebih dulu.
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        // Fungsi ada di src/lib/backStack.ts
        webView.evaluateJavascript("window.closeTopLayer ? window.closeTopLayer() : false") { closed ->
          if (closed != "true") {
            isEnabled = false
            onBackPressedDispatcher.onBackPressed()
            isEnabled = true
          }
        }
      }
    })
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // Sisakan ruang untuk status bar, bilah navigasi, takik, dan papan ketik.
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val area = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or
          WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(area.left, area.top, area.right, area.bottom)
      WindowInsetsCompat.CONSUMED
    }
  }
}
