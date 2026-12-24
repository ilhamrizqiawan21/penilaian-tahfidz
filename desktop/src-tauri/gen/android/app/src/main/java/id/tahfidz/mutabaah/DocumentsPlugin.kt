package id.tahfidz.mutabaah

import android.app.Activity
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.io.IOException
import kotlin.concurrent.thread

@InvokeArg
class DocumentArgs {
  lateinit var uri: String
  var path: String? = null
  var limit: Long? = null
}

/** Menyalin isi dokumen pilihan guru dari dan ke berkas biasa milik aplikasi. Dipanggil oleh documents.rs. */
@TauriPlugin
class DocumentsPlugin(private val activity: Activity) : Plugin(activity) {
  private val resolver get() = activity.contentResolver

  @Command
  fun info(invoke: Invoke) = work(invoke) { uri, _ ->
    val result = JSObject()
    result.put("name", uri.lastPathSegment ?: "")
    val columns = arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
    resolver.query(uri, columns, null, null, null)?.use { row ->
      if (row.moveToFirst()) {
        val name = row.getColumnIndex(OpenableColumns.DISPLAY_NAME)
        val size = row.getColumnIndex(OpenableColumns.SIZE)
        if (name >= 0 && !row.isNull(name)) result.put("name", row.getString(name))
        if (size >= 0 && !row.isNull(size)) result.put("size", row.getLong(size))
      }
    }
    result
  }

  @Command
  fun read(invoke: Invoke) = work(invoke) { uri, args ->
    var left = args.limit ?: Long.MAX_VALUE
    val input = resolver.openInputStream(uri) ?: throw IOException("Dokumen tidak dapat dibuka")
    input.use { source ->
      File(args.path!!).outputStream().use { target ->
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        while (left > 0) {
          val count = source.read(buffer, 0, minOf(left, buffer.size.toLong()).toInt())
          if (count < 0) break
          target.write(buffer, 0, count)
          left -= count
        }
      }
    }
    JSObject()
  }

  @Command
  fun write(invoke: Invoke) = work(invoke) { uri, args ->
    // "wt" mengosongkan dokumen lama agar sisa isinya tidak tertinggal.
    val output = resolver.openOutputStream(uri, "wt") ?: throw IOException("Dokumen tidak dapat dibuka")
    output.use { target -> File(args.path!!).inputStream().use { it.copyTo(target) } }
    JSObject()
  }

  @Command
  fun delete(invoke: Invoke) = work(invoke) { uri, _ ->
    if (!DocumentsContract.deleteDocument(resolver, uri)) throw IOException("Dokumen tidak terhapus")
    JSObject()
  }

  private fun work(invoke: Invoke, action: (Uri, DocumentArgs) -> JSObject) {
    thread {
      try {
        val args = invoke.parseArgs(DocumentArgs::class.java)
        invoke.resolve(action(Uri.parse(args.uri), args))
      } catch (error: Exception) {
        invoke.reject(error.message ?: error.javaClass.simpleName)
      }
    }
  }
}
