package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ReadingMode
import cx.lpm.mobile.core.designsystem.component.ReadingPill
import cx.lpm.mobile.core.designsystem.component.markdownPlainText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PinnableMessage
import cx.lpm.mobile.core.model.ReplyFooter
import cx.lpm.mobile.core.model.ReplyFooterItem
import cx.lpm.mobile.core.ui.shareText
import cx.lpm.mobile.feature.terminal.R

/**
 * What a turn's reply offers under it, as the desktop's row does: Copy, which answers
 * with a check, Read aloud, which while it reads ([reading]) says how the reading
 * stands and stops it, and held opens [readMenu] (the engine and speed), Quote in
 * Reply, a video of the answer where the Mac can make one, Fork Session, and More with the
 * rest. A button the [footer] leaves out of the row moves into More, where Pin, for a
 * message that can be ([pin]), is until it's switched on. [item] is the answer's entry.
 * More ends with Customize Footer: [onFooter] saves what it picks, and [samples] are
 * this reply's own details, said beside their switches.
 */
@Composable
internal fun ConversationAnswerActions(
    text: String,
    onCompose: (String) -> Unit,
    modifier: Modifier = Modifier,
    footer: ReplyFooter = ReplyFooter(),
    onFooter: (ReplyFooter) -> Unit = {},
    samples: Map<ReplyFooterItem, String> = emptyMap(),
    reading: ReadingMode? = null,
    onRead: (() -> Unit)? = null,
    readMenu: (@Composable ColumnScope.() -> Unit)? = null,
    item: String? = null,
    onFork: (() -> Unit)? = null,
    onForkCopy: (() -> Unit)? = null,
    pin: PinnableMessage? = null
) {
    val pinning = LocalPinning.current?.takeIf { it.pinned != null && pin != null }
    val videos = LocalVideos.current?.takeIf { it.offered && item != null }
    val copy = rememberCopy()
    val flash = rememberCopyFlash()
    val context = LocalContext.current
    val colors = LpmTheme.colors
    var menuOpen by remember { mutableStateOf(false) }
    var readMenuOpen by remember { mutableStateOf(false) }
    var customizing by remember { mutableStateOf(false) }
    val copyPlain = { flash.copy(markdownPlainText(text)) }
    val quote = { onCompose(quoted(markdownPlainText(text))) }
    // The first icon lines up with the words above it.
    Row(modifier.offset(x = (-8).dp), verticalAlignment = Alignment.CenterVertically) {
        if (footer.shows(ReplyFooterItem.COPY)) {
            ConversationActionIcon(
                icon = flash.icon,
                label = stringResource(
                    if (flash.copied) R.string.conversation_copied else R.string.conversation_copy
                ),
                onClick = copyPlain,
                tint = if (flash.copied) colors.green else colors.secondaryLabel
            )
        }
        if (onRead != null && (reading != null || footer.shows(ReplyFooterItem.READ))) {
            val hold = readMenu?.let { { readMenuOpen = true } }
            Box {
                if (reading != null) {
                    ReadingPill(
                        reading,
                        onClick = onRead,
                        modifier = Modifier.padding(horizontal = 4.dp),
                        onLongClick = hold
                    )
                } else {
                    ConversationActionIcon(
                        DesignR.drawable.ic_volume_up,
                        stringResource(R.string.conversation_read_aloud),
                        onClick = onRead,
                        onLongClick = hold
                    )
                }
                readMenu?.let {
                    ContextMenu(
                        expanded = readMenuOpen,
                        onDismissRequest = { readMenuOpen = false },
                        content = it
                    )
                }
            }
        }
        if (footer.shows(ReplyFooterItem.VIDEO) && videos != null && item != null) {
            AnswerVideoButton(videos, item)
        }
        if (footer.shows(ReplyFooterItem.QUOTE)) {
            ConversationActionIcon(
                DesignR.drawable.ic_format_quote,
                stringResource(R.string.conversation_quote),
                onClick = quote
            )
        }
        if (footer.shows(ReplyFooterItem.FORK) && onFork != null) {
            ConversationActionIcon(
                DesignR.drawable.ic_fork_right,
                stringResource(R.string.conversation_fork),
                onClick = onFork
            )
        }
        if (footer.shows(ReplyFooterItem.PIN) && pinning != null && pin != null) {
            val pinned = pinning.held(pin) != null
            ConversationActionIcon(
                if (pinned) DesignR.drawable.ic_keep_fill else DesignR.drawable.ic_keep,
                stringResource(
                    if (pinned) R.string.conversation_unpin else R.string.conversation_pin
                ),
                onClick = { pinning.toggle(pin) },
                tint = if (pinned) colors.tint else colors.secondaryLabel
            )
        }
        Box {
            ConversationActionIcon(
                DesignR.drawable.ic_more_horiz,
                stringResource(R.string.conversation_more),
                onClick = { menuOpen = true }
            )
            ContextMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                if (!footer.shows(ReplyFooterItem.COPY)) {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_copy),
                        onClick = copyPlain,
                        icon = painterResource(DesignR.drawable.ic_content_copy)
                    )
                }
                if (onRead != null && reading == null && !footer.shows(ReplyFooterItem.READ)) {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_read_aloud_menu),
                        onClick = onRead,
                        icon = painterResource(DesignR.drawable.ic_volume_up)
                    )
                }
                if (!footer.shows(ReplyFooterItem.VIDEO) && videos != null && item != null) {
                    AnswerVideoMenuItem(videos, item)
                }
                if (!footer.shows(ReplyFooterItem.QUOTE)) {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_quote),
                        onClick = quote,
                        icon = painterResource(DesignR.drawable.ic_format_quote)
                    )
                }
                if (!footer.shows(ReplyFooterItem.PIN)) ConversationPinMenuItem(pin)
                ContextMenuItem(
                    title = stringResource(R.string.conversation_copy_markdown),
                    onClick = { copy(text) },
                    icon = painterResource(DesignR.drawable.ic_article)
                )
                ContextMenuItem(
                    title = stringResource(R.string.conversation_share),
                    onClick = { context.shareText(markdownPlainText(text)) },
                    icon = painterResource(DesignR.drawable.ic_ios_share)
                )
                val forkInMenu = onFork?.takeIf { !footer.shows(ReplyFooterItem.FORK) }
                if (forkInMenu != null || onForkCopy != null) ContextMenuDivider()
                forkInMenu?.let {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_fork),
                        onClick = it,
                        icon = painterResource(DesignR.drawable.ic_fork_right)
                    )
                }
                onForkCopy?.let {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_fork_copy),
                        onClick = it,
                        icon = painterResource(DesignR.drawable.ic_library_add)
                    )
                }
                ContextMenuDivider()
                ContextMenuItem(
                    title = stringResource(R.string.conversation_customize_footer),
                    onClick = { customizing = true },
                    icon = painterResource(DesignR.drawable.ic_tune)
                )
            }
        }
    }
    if (customizing) {
        ReplyFooterSheet(
            footer = footer,
            onChange = onFooter,
            offers = remember(onRead != null, videos != null, onFork != null, pinning != null) {
                buildSet {
                    add(ReplyFooterItem.COPY)
                    add(ReplyFooterItem.QUOTE)
                    if (onRead != null) add(ReplyFooterItem.READ)
                    if (videos != null) add(ReplyFooterItem.VIDEO)
                    if (onFork != null) add(ReplyFooterItem.FORK)
                    if (pinning != null) add(ReplyFooterItem.PIN)
                }
            },
            samples = samples,
            onDismiss = { customizing = false }
        )
    }
}

/** Each line quoted, ready for the reply under it. */
internal fun quoted(text: String): String =
    text.split("\n").joinToString("\n") { if (it.isEmpty()) ">" else "> $it" } + "\n\n"
