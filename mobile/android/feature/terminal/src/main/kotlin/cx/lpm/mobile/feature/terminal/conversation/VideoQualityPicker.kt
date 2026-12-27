package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.ui.agentPausedTint
import cx.lpm.mobile.feature.terminal.R

/**
 * One video's quality, saying it's the picture alone that changes: the three levels, each
 * over what it's best at, then whether the text on screen gets checked.
 */
@Composable
internal fun VideoQualityPicker(quality: VideoQuality, onPick: (VideoQuality) -> Unit) {
    val colors = LpmTheme.colors
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                stringResource(R.string.conversation_video_sheet_quality),
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium),
                color = colors.secondaryLabel,
                modifier = Modifier.padding(end = 12.dp)
            )
            Text(
                stringResource(R.string.conversation_video_sheet_same),
                style = LpmTheme.typography.footnote,
                color = colors.secondaryLabel
            )
        }
        Row(
            Modifier
                .background(colors.label.copy(alpha = 0.06f), RoundedCornerShape(14.dp))
                .padding(4.dp)
                .selectableGroup(),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            VideoQuality.entries.forEach { option ->
                Level(option, option == quality, { onPick(option) }, Modifier.weight(1f))
            }
        }
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val unchecked = quality == VideoQuality.LOW
            Icon(
                painter = painterResource(
                    if (unchecked) DesignR.drawable.ic_error else DesignR.drawable.ic_check_circle
                ),
                contentDescription = null,
                tint = if (unchecked) colors.orange else colors.green,
                modifier = Modifier.size(16.dp)
            )
            Text(
                quality.check,
                style = LpmTheme.typography.footnote,
                color = colors.secondaryLabel
            )
        }
    }
}

@Composable
private fun Level(
    option: VideoQuality,
    picked: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val shape = RoundedCornerShape(10.dp)
    val tint = agentPausedTint
    Column(
        modifier
            .clip(shape)
            .background(if (picked) tint.copy(alpha = 0.18f) else Color.Transparent)
            .border(1.dp, if (picked) tint else Color.Transparent, shape)
            .selectable(selected = picked, role = Role.RadioButton, onClick = onClick)
            .heightIn(min = 48.dp)
            .padding(horizontal = 4.dp, vertical = 7.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(1.dp, Alignment.CenterVertically)
    ) {
        Text(
            option.label,
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            option.tag,
            style = LpmTheme.typography.caption1,
            color = LpmTheme.colors.secondaryLabel,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
