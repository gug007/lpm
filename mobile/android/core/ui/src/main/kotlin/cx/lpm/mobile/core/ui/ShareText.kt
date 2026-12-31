package cx.lpm.mobile.core.ui

import android.content.Context
import android.content.Intent

/** Android's share sheet with [text], as iOS's `ShareLink`. */
fun Context.shareText(text: String) {
    val send = Intent(Intent.ACTION_SEND)
        .setType("text/plain")
        .putExtra(Intent.EXTRA_TEXT, text)
    startActivity(Intent.createChooser(send, null))
}
