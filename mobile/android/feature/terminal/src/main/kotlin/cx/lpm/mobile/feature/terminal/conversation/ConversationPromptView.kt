package cx.lpm.mobile.feature.terminal.conversation

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.detectHold
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.core.model.PinnableMessage
import cx.lpm.mobile.core.model.PromptOrigin
import cx.lpm.mobile.core.ui.rememberClockTime
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.launch

/** Where a prompt's images are, to show them: the entry, and what fetches them. */
internal class PromptImages(val item: String, val actions: ConversationActions)

/**
 * A prompt too long for the list, which has only its start: all it says once read, what to
 * draw until then when it was cut inside a block, and what reads it, null when it couldn't.
 * `quiet`: nobody asked, so a failure isn't said.
 */
internal class CutPrompt(
    val whole: String?,
    val closed: String?,
    val read: suspend (quiet: Boolean) -> String?
) {
    companion object {
        /** For [item], null when the list has all of it; [onUnread] says it couldn't be read. */
        fun of(
            item: ConversationItem,
            whole: () -> String?,
            read: suspend () -> String?,
            onUnread: () -> Unit
        ): CutPrompt? {
            if (!item.cut) return null
            return CutPrompt(whole(), item.closed) { quiet ->
                read() ?: null.also { if (!quiet) onUnread() }
            }
        }
    }
}

/**
 * What the person asked and what they attached, with when they asked it beside it and
 * where from under it. A long one fades out past a screenful and says how much more there
 * is; [cut]: [text] is only its start. [failed]: it never reached the agent.
 */
@Composable
internal fun ConversationPrompt(
    text: String,
    modifier: Modifier = Modifier,
    images: Int = 0,
    at: Long? = null,
    origin: PromptOrigin? = null,
    attached: PromptImages? = null,
    links: ConversationPromptLinks = ConversationPromptLinks(),
    cut: CutPrompt? = null,
    failed: Boolean = false,
    onCompose: ((String) -> Unit)? = null,
    onRewind: (() -> Unit)? = null,
    onFork: (() -> Unit)? = null,
    onCollapse: (() -> Unit)? = null,
    pin: PinnableMessage? = null
) {
    var menuOpen by remember { mutableStateOf(false) }
    val copy = rememberCopy()
    val scope = rememberCoroutineScope()
    val whole = { go: (String) -> Unit ->
        if (cut == null) go(text) else scope.launch { cut.read(false)?.let(go) }
        Unit
    }
    val secondary = LpmTheme.colors.secondaryLabel
    val style = LpmTheme.typography.caption2
    val time = rememberClockTime(at)
    // At the largest text sizes it would leave the bubble no room, and goes under it.
    val beside = LocalDensity.current.fontScale < LARGE_TEXT
    val pinned = pin?.let { LocalPinning.current?.held(it) } != null
    Column(
        modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(4.dp),
        horizontalAlignment = Alignment.End
    ) {
        ConversationBesideTime(
            time = { if (beside && time != null) Text(time, style = style, color = secondary) },
            pinned = pinned
        ) {
            ConversationPinMark(pin, top = 12.dp, aside = 20.dp)
            ConversationPromptBubble(
                text = text,
                images = images,
                attached = attached,
                links = links,
                cut = cut,
                failed = failed,
                modifier = Modifier
                    .pointerInput(Unit) { detectHold { menuOpen = true } }
                    .semantics {
                        onLongClick {
                            menuOpen = true
                            true
                        }
                    }
            )
            ContextMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                ConversationPinMenuItem(pin)
                ContextMenuItem(
                    title = stringResource(R.string.conversation_copy),
                    onClick = { whole(copy) },
                    icon = painterResource(DesignR.drawable.ic_content_copy)
                )
                if (onCompose != null && text.isNotEmpty()) {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_edit_resend),
                        onClick = { whole(onCompose) },
                        icon = painterResource(DesignR.drawable.ic_edit)
                    )
                }
                if (onRewind != null && ConversationRewind.rewindsTo(text)) {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_rewind_here),
                        onClick = onRewind,
                        icon = painterResource(DesignR.drawable.ic_history)
                    )
                }
                if (onFork != null) {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_fork),
                        onClick = onFork,
                        icon = painterResource(DesignR.drawable.ic_fork_right)
                    )
                }
                if (onCollapse != null) {
                    ContextMenuDivider()
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_collapse_all),
                        onClick = onCollapse,
                        icon = painterResource(DesignR.drawable.ic_density_small)
                    )
                }
            }
        }
        val under = time?.takeUnless { beside }
        if (origin != null || under != null) {
            Row(
                Modifier.padding(end = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (origin != null) {
                    Icon(
                        painter = painterResource(origin.icon),
                        contentDescription = null,
                        tint = secondary,
                        modifier = Modifier.size(13.dp)
                    )
                    Text(
                        text = origin.label,
                        style = style,
                        color = secondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                }
                if (origin != null && under != null) Text("·", style = style, color = secondary)
                if (under != null) Text(under, style = style, color = secondary)
            }
        }
    }
}

private const val LARGE_TEXT = 1.5f

@get:DrawableRes
private val PromptOrigin.icon: Int
    get() = when (via) {
        PromptOrigin.Via.Phone -> DesignR.drawable.ic_smartphone
        PromptOrigin.Via.Automation -> DesignR.drawable.ic_bolt
        PromptOrigin.Via.Later -> DesignR.drawable.ic_schedule
        PromptOrigin.Via.Dictated -> DesignR.drawable.ic_mic
        PromptOrigin.Via.Claude -> DesignR.drawable.ic_memory
    }
