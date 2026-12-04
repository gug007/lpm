package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationReplyMeta
import cx.lpm.mobile.core.model.ReplyFooterItem
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.core.model.tokenCount
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R
import kotlin.math.roundToLong

private const val SHOWN_FILES = 6
private val PopupShape = RoundedCornerShape(14.dp)

/**
 * The details card in a bubble over the line that opened it, its start on the line's,
 * gone on a tap elsewhere.
 */
@Composable
internal fun ConversationReplyDetailsPopup(
    meta: ConversationReplyMeta,
    parts: List<ConversationReplyMeta.Part>,
    onDismiss: () -> Unit
) {
    val density = LocalDensity.current
    val position = remember(density) {
        with(density) { BesidePosition(8.dp.roundToPx(), 8.dp.roundToPx(), leading = true) }
    }
    Popup(
        popupPositionProvider = position,
        onDismissRequest = onDismiss,
        properties = PopupProperties(focusable = true)
    ) {
        ConversationReplyDetails(
            meta,
            parts,
            Modifier
                .shadow(12.dp, PopupShape)
                .background(LpmTheme.colors.menuBackground, PopupShape)
                .padding(14.dp)
        )
    }
}

/**
 * Everything a finished turn came to, for the card a tap on its reply's line opens: how
 * long it worked, what wrote it, what it took and would cost, when it replied, and the
 * files it changed. [parts] are the line's, every one of them. The desktop's
 * ConversationReplyDetails.
 */
@Composable
internal fun ConversationReplyDetails(
    meta: ConversationReplyMeta,
    parts: List<ConversationReplyMeta.Part>,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val rows = rows(meta, parts)
    val measurer = rememberTextMeasurer()
    val labelWidth = with(LocalDensity.current) {
        rows.maxOfOrNull { measurer.measure(it.first, type.footnote).size.width }?.toDp()
    }
    Column(
        modifier.widthIn(min = 240.dp, max = 320.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        if (rows.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                rows.forEach { (label, value) ->
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            text = label,
                            style = type.footnote,
                            color = colors.secondaryLabel,
                            modifier = labelWidth?.let { Modifier.width(it) } ?: Modifier
                        )
                        Text(text = value, style = type.footnote, color = colors.label)
                    }
                }
            }
        }
        meta.changes?.let { changes ->
            Spacer(
                Modifier
                    .fillMaxWidth()
                    .height(0.5.dp)
                    .background(colors.separator)
            )
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                val count = changes.files.size
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = pluralStringResource(
                            R.plurals.conversation_files_changed,
                            count,
                            count
                        ),
                        style = type.footnote,
                        color = colors.secondaryLabel,
                        modifier = Modifier.weight(1f)
                    )
                    DiffStat(changes.added, changes.removed)
                }
                changes.files.take(SHOWN_FILES).forEach { file ->
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = file.name,
                            style = type.footnote.copy(fontFamily = FontFamily.Monospace),
                            color = colors.label,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        DiffStat(file.added, file.removed)
                    }
                }
                if (count > SHOWN_FILES) {
                    Text(
                        text = stringResource(
                            R.string.conversation_details_more,
                            (count - SHOWN_FILES).toString()
                        ),
                        style = type.footnote,
                        color = colors.secondaryLabel
                    )
                }
            }
        }
    }
}

/** Each detail's label and what it says. */
@Composable
private fun rows(
    meta: ConversationReplyMeta,
    parts: List<ConversationReplyMeta.Part>
): List<Pair<String, String>> {
    val said = parts.associate { it.item to it.text }
    val out = mutableListOf<Pair<String, String>>()
    meta.worked?.let {
        out +=
            stringResource(R.string.conversation_details_worked) to formatDuration(it.roundToLong())
    }
    val model = said[ReplyFooterItem.MODEL]
    val id = meta.turn?.model
    if (model != null && id != null) {
        out += stringResource(R.string.conversation_details_model) to
            if (model == id) model else "$model · $id"
    }
    said[ReplyFooterItem.EFFORT]?.let {
        out += stringResource(R.string.conversation_details_reasoning) to it
    }
    val tokens = meta.turn?.tokens
    if (tokens != null && tokens.outputTokens > 0) {
        val fresh = maxOf(0, tokens.inputTokens - tokens.cacheReadInputTokens)
        val cached = tokens.cacheReadInputTokens
        val words = listOfNotNull(
            stringResource(R.string.conversation_details_written, tokenCount(tokens.outputTokens)),
            stringResource(R.string.conversation_details_read_new, tokenCount(fresh)),
            if (cached > 0) {
                stringResource(R.string.conversation_details_read_cache, tokenCount(cached))
            } else {
                null
            }
        )
        out += stringResource(R.string.conversation_details_tokens) to words.joinToString(" · ")
    }
    said[ReplyFooterItem.COST]?.let {
        out += stringResource(R.string.conversation_details_cost) to
            stringResource(R.string.conversation_details_api_cost, it)
    }
    said[ReplyFooterItem.TIME]?.let {
        out += stringResource(R.string.conversation_details_replied) to it
    }
    return out
}
