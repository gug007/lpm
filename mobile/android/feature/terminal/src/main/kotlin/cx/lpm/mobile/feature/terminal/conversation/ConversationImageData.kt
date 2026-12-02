package cx.lpm.mobile.feature.terminal.conversation

import android.content.ClipData
import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import java.io.File
import java.util.UUID

/** The share sheet for an attached image, written to the cache for the app it goes to. */
internal fun Context.shareConversationImage(bytes: ByteArray, mimeType: String) {
    val dir = File(cacheDir, "ConversationImages").apply { mkdirs() }
    dir.listFiles()?.forEach { it.delete() }
    val ext = mimeType.substringAfter('/', "").substringBefore('+').ifEmpty { "img" }
    val file = File(dir, "Image-${UUID.randomUUID()}.$ext").apply { writeBytes(bytes) }
    val uri = FileProvider.getUriForFile(this, "$packageName.composer.files", file)
    val send = Intent(Intent.ACTION_SEND)
        .setType(mimeType)
        .putExtra(Intent.EXTRA_STREAM, uri)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = ClipData.newRawUri(file.name, uri)
    startActivity(Intent.createChooser(send, null))
}
