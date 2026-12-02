package cx.lpm.mobile.core.data.linkicons

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.core.graphics.scale
import cx.lpm.mobile.core.data.client.LpmClient
import cx.lpm.mobile.core.data.client.requestLinkIcon
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.model.AboutLink
import cx.lpm.mobile.core.model.AboutLinks
import cx.lpm.mobile.core.model.IconTone
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/** A site's icon and how it reads against the list. */
class SiteIcon(val bitmap: Bitmap, val tone: IconTone)

/**
 * Each site's icon for the About links on project rows (iOS `LinkIconStore`), asked
 * of the Mac once per site a connection: the Mac fetches it from the site and keeps
 * it.
 */
class LinkIconStore(private val session: MacSession) : SessionStore {
    private val mutable = MutableStateFlow<Map<String, SiteIcon>>(emptyMap())
    val icons: StateFlow<Map<String, SiteIcon>> = mutable.asStateFlow()

    private val asked = mutableSetOf<String>()

    /** Sites the Mac has answered for, with an icon or without: a reconnect doesn't ask again. */
    private val answered = mutableSetOf<String>()
    private val client: LpmClient? get() = session.client

    override fun wire(client: LpmClient) {
        client.onLinkIcon = { url, icon -> if (client === session.client) apply(url, icon) }
    }

    override fun reset() {
        mutable.value = emptyMap()
        asked.clear()
        answered.clear()
    }

    override fun onConnectionReset() {
        asked.retainAll(answered)
    }

    fun request(link: AboutLink) {
        val c = client ?: return
        if (!c.hostFeatures.contains(LpmClient.LINK_ICON_FEATURE)) return
        val site = link.site ?: return
        if (!asked.add(site)) return
        c.requestLinkIcon(link.url)
    }

    private fun apply(url: String, icon: String?) {
        val site = AboutLinks.iconSite(url) ?: return
        answered += site
        val comma = icon?.indexOf(',') ?: return
        if (comma < 0 || !icon.substring(0, comma).endsWith(";base64")) return
        val bytes =
            runCatching { Base64.decode(icon.substring(comma + 1), Base64.DEFAULT) }.getOrNull()
                ?: return
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return
        mutable.update { it + (site to SiteIcon(bitmap, measure(bitmap))) }
    }

    private fun measure(bitmap: Bitmap): IconTone {
        val side = IconTone.SIDE
        val small = bitmap.scale(side, side)
        val px = IntArray(side * side)
        small.getPixels(px, 0, side, 0, 0, side, side)
        return IconTone.of(px)
    }
}
