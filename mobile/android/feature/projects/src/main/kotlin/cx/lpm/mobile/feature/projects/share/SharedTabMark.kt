package cx.lpm.mobile.feature.projects.share

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TabShare

/**
 * Marks a tab the Mac shares, so it's never shared without showing it (iOS
 * `SharedTabMark`): how many watch, orange while anyone may type, and how many wait to
 * be let in.
 */
@Composable
fun SharedTabMark(share: TabShare, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.caption2.copy(fontFeatureSettings = "tnum")
    val tint = if (share.anyoneTypes) colors.orange else colors.teal
    Row(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(2.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painterResource(DesignR.drawable.ic_group),
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(13.dp)
            )
            if (share.watching > 0) Text("${share.watching}", style = style, color = tint)
        }
        if (share.waiting.isNotEmpty()) {
            Text(
                "${share.waiting.size}",
                style = style.copy(fontWeight = FontWeight.SemiBold),
                color = colors.orange,
                modifier = Modifier
                    .background(colors.orange.copy(alpha = 0.15f), CircleShape)
                    .padding(horizontal = 5.dp)
            )
        }
    }
}
