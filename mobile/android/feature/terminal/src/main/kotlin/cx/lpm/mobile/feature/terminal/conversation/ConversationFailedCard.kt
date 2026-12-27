package cx.lpm.mobile.feature.terminal.conversation

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * The card of a turn that ended before it was done, its edge and ground in [tone]: what
 * happened, what's known of it, and the next steps in [actions].
 */
@Composable
internal fun ConversationFailedCard(
    tone: Color,
    @DrawableRes icon: Int,
    title: String,
    detail: String,
    modifier: Modifier = Modifier,
    actions: @Composable () -> Unit = {}
) {
    val colors = LpmTheme.colors
    Box(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(tone.copy(alpha = 0.07f))
    ) {
        Box(Modifier.matchParentSize()) {
            Box(Modifier.width(2.dp).fillMaxHeight().background(tone))
        }
        Column(
            Modifier.padding(start = 14.dp, top = 10.dp, end = 12.dp, bottom = 10.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(icon),
                    contentDescription = null,
                    tint = tone,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = title,
                    style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label
                )
            }
            SelectionContainer {
                Text(
                    text = detail,
                    style = LpmTheme.typography.footnote,
                    color = colors.secondaryLabel
                )
            }
            actions()
        }
    }
}
