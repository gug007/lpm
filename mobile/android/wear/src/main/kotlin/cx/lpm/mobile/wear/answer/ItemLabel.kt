package cx.lpm.mobile.wear.answer

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.ui.color
import cx.lpm.mobile.wear.ui.icon
import cx.lpm.mobile.wear.ui.label

/** Above an answer: what the item waits on, then who asks and the project ("CLAUDE · api"). */
@Composable
fun ItemLabel(item: WatchItem, modifier: Modifier = Modifier) {
    val kind = stringResource(item.kind.label)
    val spoken = listOf(kind, item.from, item.title).filter { it.isNotEmpty() }.joinToString(", ")
    Row(
        modifier.clearAndSetSemantics { contentDescription = spoken },
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(item.kind.icon),
            contentDescription = null,
            modifier = Modifier.size(14.dp),
            tint = item.kind.color
        )
        Spacer(Modifier.width(4.dp))
        Text(
            if (item.from.isEmpty()) item.title else "${item.from.uppercase()} · ${item.title}",
            color = item.kind.color,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            maxLines = 2
        )
    }
}
