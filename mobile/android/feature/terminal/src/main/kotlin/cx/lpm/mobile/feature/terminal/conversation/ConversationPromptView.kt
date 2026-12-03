package cx.lpm.mobile.feature.terminal.conversation

import android.text.format.DateFormat
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R
import java.util.Date

private const val FOLDED_LINES = 12

/** Where a prompt's images are, to show them: the entry, and what fetches them. */
internal class PromptImages(val item: String, val actions: ConversationActions)

/**
 * What the person asked, with when and what they attached. A long one stops at a
 * screenful until it's opened.
 */
@Composable
internal fun ConversationPrompt(
    text: String,
    modifier: Modifier = Modifier,
    images: Int = 0,
    at: Long? = null,
    attached: PromptImages? = null,
    onCompose: ((String) -> Unit)? = null,
    onRewind: (() -> Unit)? = null
) {
    var menuOpen by remember { mutableStateOf(false) }
    val copy = rememberCopy()
    Column(
        modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(4.dp),
        horizontalAlignment = Alignment.End
    ) {
        Box(Modifier.padding(start = 40.dp)) {
            Bubble(
                text = text,
                images = images,
                attached = attached,
                modifier = Modifier
                    .pointerInput(Unit) { detectTapGestures(onLongPress = { menuOpen = true }) }
                    .semantics {
                        onLongClick {
                            menuOpen = true
                            true
                        }
                    }
            )
            ContextMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                ContextMenuItem(
                    title = stringResource(R.string.conversation_copy),
                    onClick = { copy(text) },
                    icon = painterResource(DesignR.drawable.ic_content_copy)
                )
                if (onCompose != null && text.isNotEmpty()) {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_edit_resend),
                        onClick = { onCompose(text) },
                        icon = painterResource(DesignR.drawable.ic_edit)
                    )
                }
                if (onRewind != null && text.isNotEmpty()) {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_rewind_here),
                        onClick = onRewind,
                        icon = painterResource(DesignR.drawable.ic_history)
                    )
                }
            }
        }
        if (at != null) {
            val context = LocalContext.current
            val time = remember(at, context) { DateFormat.getTimeFormat(context).format(Date(at)) }
            Text(
                text = time,
                modifier = Modifier.padding(end = 6.dp),
                style = LpmTheme.typography.caption2,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}

@Composable
private fun Bubble(
    text: String,
    images: Int,
    attached: PromptImages?,
    modifier: Modifier = Modifier
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    // The fold cuts something off at the bubble's width.
    var cut by remember(text) { mutableStateOf(false) }
    val colors = LpmTheme.colors
    Column(
        modifier
            .background(colors.label.copy(alpha = 0.1f), RoundedCornerShape(18.dp))
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        if (images > 0) Attached(images, attached)
        if (text.isNotEmpty()) {
            Text(
                text = text,
                style = LpmTheme.typography.callout,
                color = colors.label,
                maxLines = if (expanded) Int.MAX_VALUE else FOLDED_LINES,
                overflow = TextOverflow.Ellipsis,
                onTextLayout = { if (!expanded) cut = it.hasVisualOverflow }
            )
        }
        if (expanded || cut) {
            LinkButton(
                text = if (expanded) {
                    stringResource(R.string.conversation_show_less)
                } else {
                    stringResource(R.string.conversation_show_more)
                },
                onClick = { expanded = !expanded },
                color = colors.secondaryLabel,
                textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
            )
        }
    }
}

@Composable
private fun Attached(images: Int, attached: PromptImages?) {
    if (attached != null && attached.actions.showsImages) {
        Row(
            Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            repeat(images) { index ->
                ConversationImageThumb(
                    state = attached.actions.image(attached.item, index),
                    index = index,
                    onLoad = { attached.actions.onLoadImage(attached.item, index) }
                )
            }
        }
    } else {
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_image),
                contentDescription = null,
                tint = LpmTheme.colors.secondaryLabel,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = pluralStringResource(R.plurals.conversation_images, images, images),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}
