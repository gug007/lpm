package cx.lpm.mobile.wear.needsyou

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.core.watch.waitedText
import cx.lpm.mobile.wear.ui.AsOfText
import cx.lpm.mobile.wear.ui.color
import cx.lpm.mobile.wear.ui.icon
import cx.lpm.mobile.wear.ui.label

/** One item in the list: what it waits on, the project and who asks, the question. */
@Composable
fun ItemRow(item: WatchItem, now: Long, modifier: Modifier = Modifier) {
    val secondary = MaterialTheme.colorScheme.onSurfaceVariant
    Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(
                painterResource(item.kind.icon),
                contentDescription = null,
                modifier = Modifier.size(14.dp),
                tint = item.kind.color
            )
            Spacer(Modifier.width(4.dp))
            Text(
                stringResource(item.kind.label).uppercase(),
                modifier = Modifier.weight(1f),
                color = item.kind.color,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                waitedText(item.date, now),
                color = secondary,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.SemiBold
            )
        }
        Text(
            buildAnnotatedString {
                append(item.title)
                if (item.from.isNotEmpty()) {
                    withStyle(SpanStyle(color = secondary)) {
                        append(" · ${item.from}")
                    }
                }
            },
            style = MaterialTheme.typography.titleSmall,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            item.headline,
            color = secondary,
            style = MaterialTheme.typography.bodySmall,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        AsOfText(item.asOf, now)
    }
}
