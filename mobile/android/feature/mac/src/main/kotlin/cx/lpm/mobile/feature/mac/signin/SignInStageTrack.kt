package cx.lpm.mobile.feature.mac.signin

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SignInStep
import cx.lpm.mobile.core.model.SignInTrack
import cx.lpm.mobile.feature.mac.R

/**
 * Where a sign-in is on its way, as the Mac's card shows it: the steps done in green,
 * the one it's on in bold, and what's left (iOS `SignInStageTrack`).
 */
@Composable
internal fun SignInStageTrack(track: SignInTrack) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val labels = track.steps.map { stepLabel(it) }
    val progress = stringResource(
        R.string.signin_progress,
        track.at + 1,
        labels.size,
        labels[track.at]
    )
    Row(
        Modifier
            .fillMaxWidth()
            .clearAndSetSemantics { contentDescription = progress },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        labels.forEachIndexed { i, label ->
            val done = i < track.at
            val now = i == track.at
            Row(
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    Modifier
                        .size(7.dp)
                        .background(
                            when {
                                done -> colors.green
                                now -> colors.label
                                else -> colors.secondaryLabel.copy(alpha = 0.4f)
                            },
                            CircleShape
                        )
                )
                Text(
                    label,
                    style = type.caption2.copy(
                        fontWeight = if (now) FontWeight.SemiBold else FontWeight.Medium
                    ),
                    color = if (now) colors.label else colors.secondaryLabel,
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (i < labels.lastIndex) {
                Box(
                    Modifier
                        .weight(1f)
                        .widthIn(min = 6.dp)
                        .height(1.dp)
                        .background(
                            if (done) {
                                colors.green.copy(alpha = 0.5f)
                            } else {
                                colors.secondaryLabel.copy(alpha = 0.25f)
                            }
                        )
                )
            }
        }
    }
}

@Composable
private fun stepLabel(step: SignInStep): String = stringResource(
    when (step) {
        SignInStep.Asked -> R.string.signin_step_asked
        SignInStep.LpmTypes -> R.string.signin_step_lpm_types
        SignInStep.YouSignIn -> R.string.signin_step_you_sign_in
        SignInStep.Code -> R.string.signin_step_code
        SignInStep.Approve -> R.string.signin_step_approve
        SignInStep.SignedIn -> R.string.signin_step_signed_in
    }
)
