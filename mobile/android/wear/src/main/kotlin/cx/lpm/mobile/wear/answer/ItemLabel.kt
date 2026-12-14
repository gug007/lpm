package cx.lpm.mobile.wear.answer

import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.ui.color
import cx.lpm.mobile.wear.ui.icon
import cx.lpm.mobile.wear.ui.label

private const val ICON = "kind"

/** Above an answer: what the item waits on, then who asks and the project ("CLAUDE · api"). */
@Composable
fun ItemLabel(item: WatchItem, modifier: Modifier = Modifier, textAlign: TextAlign? = null) {
    val kind = stringResource(item.kind.label)
    val spoken = listOf(kind, item.from, item.title).filter { it.isNotEmpty() }.joinToString(", ")
    // The icon is part of the text, so it stays beside the first word when the label wraps.
    val icon = InlineTextContent(Placeholder(18.sp, 14.sp, PlaceholderVerticalAlign.TextCenter)) {
        Icon(
            painterResource(item.kind.icon),
            contentDescription = null,
            modifier = Modifier.size(14.dp),
            tint = item.kind.color
        )
    }
    Text(
        buildAnnotatedString {
            appendInlineContent(ICON)
            append(
                if (item.from.isEmpty()) item.title else "${item.from.uppercase()} · ${item.title}"
            )
        },
        modifier = modifier.clearAndSetSemantics { contentDescription = spoken },
        color = item.kind.color,
        style = MaterialTheme.typography.labelSmall,
        fontWeight = FontWeight.SemiBold,
        textAlign = textAlign,
        maxLines = 2,
        inlineContent = mapOf(ICON to icon)
    )
}
