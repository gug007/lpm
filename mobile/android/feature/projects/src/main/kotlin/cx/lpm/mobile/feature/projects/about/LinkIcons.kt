package cx.lpm.mobile.feature.projects.about

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.linkicons.SiteIcon
import cx.lpm.mobile.core.model.AboutLink
import kotlinx.coroutines.flow.StateFlow

/**
 * The site icons the Mac has sent for About links, keyed by site, and how to ask for
 * another. Without a provider every link wears its letter.
 */
@Immutable
class LinkIcons(
    val icons: Map<String, SiteIcon> = emptyMap(),
    val request: (AboutLink) -> Unit = {}
)

val LocalLinkIcons = compositionLocalOf { LinkIcons() }

/** Lends [content] a session's link icons, so each About link in it shows its site's. */
@Composable
fun ProvideLinkIcons(
    icons: StateFlow<Map<String, SiteIcon>>,
    request: (AboutLink) -> Unit,
    content: @Composable () -> Unit
) {
    val shown by icons.collectAsStateWithLifecycle()
    val linkIcons = remember(shown, request) { LinkIcons(shown, request) }
    CompositionLocalProvider(LocalLinkIcons provides linkIcons, content = content)
}
