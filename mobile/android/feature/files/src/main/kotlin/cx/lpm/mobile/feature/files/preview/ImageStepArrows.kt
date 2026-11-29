package cx.lpm.mobile.feature.files.preview

import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.feature.files.R

/**
 * Round arrows on the preview's edges that step to the folder's previous and next
 * image, dimmed at the first and last, like the desktop viewer's (iOS `ImageStepArrows`).
 */
@Composable
internal fun ImageStepArrows(
    steps: ImageSteps,
    onStep: (delta: Int) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        StepArrow(
            icon = DesignR.drawable.ic_chevron_left,
            label = stringResource(R.string.files_previous_image),
            enabled = steps.previous != null
        ) { onStep(-1) }
        StepArrow(
            icon = DesignR.drawable.ic_chevron_right,
            label = stringResource(R.string.files_next_image),
            enabled = steps.next != null
        ) { onStep(1) }
    }
}

@Composable
private fun StepArrow(icon: Int, label: String, enabled: Boolean, onClick: () -> Unit) {
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    Box(
        Modifier
            .clickableTarget(target, interaction, enabled, Role.Button, onClick)
            .alpha(if (enabled) 1f else DIMMED)
            .size(40.dp)
            .clip(CircleShape)
            .background(Color.Black.copy(alpha = 0.55f)),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(icon),
            contentDescription = label,
            tint = Color.White,
            modifier = Modifier.size(22.dp)
        )
    }
}

private const val DIMMED = 0.25f
