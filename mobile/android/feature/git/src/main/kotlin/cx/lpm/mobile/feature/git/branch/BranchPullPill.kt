package cx.lpm.mobile.feature.git.branch

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.GitBranchPull
import cx.lpm.mobile.feature.git.R

/** A branch row's pull request: its number, in its state's color. Opens it. */
@Composable
internal fun BranchPullPill(pull: GitBranchPull, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val uri = LocalUriHandler.current
    val open = { uri.openUri(pull.url) }
    val hint = stringResource(R.string.git_branch_pull_hint, pull.site)
    Row(
        modifier = modifier
            .clip(CircleShape)
            .background(colors.tertiarySystemFill)
            .clickable(onClick = open)
            .clearAndSetSemantics {
                contentDescription = pull.spoken
                role = Role.Button
                onClick(hint) {
                    open()
                    true
                }
            }
            .padding(horizontal = 9.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_merge),
            contentDescription = null,
            tint = when (pull.state) {
                GitBranchPull.State.Draft -> colors.secondaryLabel
                GitBranchPull.State.Open -> colors.green
                GitBranchPull.State.Merged -> colors.purple
                GitBranchPull.State.Closed -> colors.red
            },
            modifier = Modifier.size(14.dp)
        )
        Text(
            text = pull.ref,
            style = LpmTheme.typography.caption1.copy(
                fontWeight = FontWeight.SemiBold,
                fontFeatureSettings = "tnum"
            ),
            color = colors.secondaryLabel,
            maxLines = 1
        )
    }
}
