package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

/** At the top of Messages (iOS `CatchUpButton`): listen to every unread reply in turn. */
@Composable
internal fun CatchUpButton(count: Int, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    ListRow(
        onClick = onClick,
        modifier = modifier,
        trailing = {
            Icon(
                painter = painterResource(DesignR.drawable.ic_play_arrow_fill),
                contentDescription = null,
                tint = colors.tint,
                modifier = Modifier.size(22.dp)
            )
        }
    ) {
        Row(
            Modifier
                .weight(1f)
                .padding(vertical = 2.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                Modifier
                    .size(36.dp)
                    .background(colors.tint, CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_headphones),
                    contentDescription = null,
                    tint = Color.White,
                    modifier = Modifier.size(22.dp)
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(
                    text = stringResource(R.string.messages_catch_up),
                    style = type.body.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label
                )
                Text(
                    text = pluralStringResource(R.plurals.messages_catch_up_detail, count, count),
                    style = type.footnote,
                    color = colors.secondaryLabel
                )
            }
        }
    }
}
