package cx.lpm.mobile.feature.projects.resume

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ChatSearchPlace
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.projects.R

/**
 * A past conversation that says the words searched for (iOS `ChatSearchRow`): its
 * title, when it last ran, and where it says them, each with who said it.
 */
@Composable
internal fun ChatSearchRow(row: FoundRow, onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val session = row.chat.session
    val colors = LpmTheme.colors
    val provider = providerMeta(session.provider)
    ListRow(modifier = modifier, onClick = onOpen, verticalPadding = 9.dp) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                StatusDot(color = provider.tint, size = 7.dp)
                Text(
                    text = session.title,
                    style = LpmTheme.typography.body,
                    color = colors.label,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                row.time?.let {
                    Text(
                        text = it,
                        style = LpmTheme.typography.footnote,
                        color = colors.secondaryLabel,
                        maxLines = 1
                    )
                }
            }
            val you = stringResource(R.string.resume_found_you)
            row.chat.found.forEach { place ->
                Text(
                    text = snippet(place, if (place.saidBy == "prompt") you else provider.short),
                    style = LpmTheme.typography.footnote,
                    color = colors.secondaryLabel,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun snippet(place: ChatSearchPlace, who: String) = buildAnnotatedString {
    val colors = LpmTheme.colors
    withStyle(SpanStyle(color = colors.tertiaryLabel)) { append("$who: ") }
    append(place.before)
    withStyle(SpanStyle(color = colors.label, fontWeight = FontWeight.Bold)) { append(place.found) }
    append(place.after)
}
