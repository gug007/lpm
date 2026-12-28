package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/** Whether a card that folds to its heading is open, and what the heading does. */
internal class CardFold(
    val open: Boolean,
    val onToggle: () -> Unit,
    val onLongClick: (() -> Unit)? = null
)

/**
 * A card's top line: [icon], [title], a word for how it stands that never gives way
 * ([status]) and what [trailing] adds at its end. With [fold] it's the button that shuts
 * the card down to this line and opens it again.
 */
@Composable
internal fun ConversationCardHeading(
    icon: Painter,
    title: AnnotatedString,
    modifier: Modifier = Modifier,
    status: String? = null,
    fold: CardFold? = null,
    trailing: @Composable RowScope.() -> Unit = {}
) {
    val colors = LpmTheme.colors
    val toggle = rememberReaderToggle()
    val state = stringResource(
        if (fold?.open == true) R.string.conversation_expanded else R.string.conversation_collapsed
    )
    Row(
        modifier
            .fillMaxWidth()
            .then(
                if (fold == null) {
                    Modifier.semantics(mergeDescendants = true) {}
                } else {
                    toggle.place
                        .combinedClickable(
                            interactionSource = null,
                            indication = null,
                            role = Role.Button,
                            onLongClick = fold.onLongClick,
                            onClick = {
                                toggle(opens = !fold.open)
                                fold.onToggle()
                            }
                        )
                        .semantics { stateDescription = state }
                }
            )
            .heightIn(min = 36.dp)
            .padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = icon,
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(16.dp)
        )
        Row(
            Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = title,
                modifier = Modifier.weight(1f, fill = false),
                style = LpmTheme.typography.subheadline,
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (status != null) {
                Text(
                    text = "· $status",
                    style = LpmTheme.typography.subheadline,
                    color = colors.secondaryLabel,
                    maxLines = 1
                )
            }
        }
        trailing()
        if (fold != null) DisclosureChevron(Modifier.rotate(if (fold.open) 90f else 0f))
    }
}
