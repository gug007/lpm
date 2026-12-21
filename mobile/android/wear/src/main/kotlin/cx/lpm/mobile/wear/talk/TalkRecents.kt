package cx.lpm.mobile.wear.talk

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumnScope
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.TalkRecent
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.edgeScaled
import cx.lpm.mobile.wear.ui.stepIcon

/** The sentences last run from this watch, each planned again in a tap. */
fun TransformingLazyColumnScope.talkRecents(
    recents: List<TalkRecent>,
    enabled: Boolean,
    onPick: (String) -> Unit
) {
    item {
        Text(
            stringResource(R.string.wear_recent),
            modifier = Modifier.fillMaxWidth().edgeScaled(this),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center
        )
    }
    items(recents, key = { it.text }) { recent ->
        FilledTonalButton(
            onClick = { onPick(recent.text) },
            modifier = Modifier.fillMaxWidth().edgeScaled(this),
            enabled = enabled,
            icon = {
                Icon(
                    painterResource(stepIcon(recent.icon)),
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
            }
        ) { Text(recent.text, maxLines = 2, overflow = TextOverflow.Ellipsis) }
    }
}
