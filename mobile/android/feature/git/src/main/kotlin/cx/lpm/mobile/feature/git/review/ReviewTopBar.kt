package cx.lpm.mobile.feature.git.review

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.TopBarTitle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.git.R

/** The review's bar: the way back, or Close [inSheet], the title and the jump menu. */
@Composable
internal fun ReviewTopBar(
    state: GitReviewUiState,
    files: List<ReviewRow.FileHeader>,
    onBack: () -> Unit,
    onJump: (path: String) -> Unit,
    inSheet: Boolean
) {
    LpmTopBar(
        modifier = Modifier.padding(top = if (inSheet) 16.dp else 0.dp),
        windowInsets = if (inSheet) WindowInsets(0) else WindowInsets.statusBars,
        leading = {
            if (inSheet) {
                GlassCapsuleButton(stringResource(R.string.git_auto_close), onClick = onBack)
            } else {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(R.string.back),
                    onClick = onBack
                )
            }
        },
        trailing = {
            if (files.isNotEmpty()) JumpMenu(files = files, onJump = onJump)
        }
    ) { ChangesTitle(state.added, state.removed) }
}

/** "Changes" over the +A −D across every parsed file, GitHub-style. */
@Composable
private fun ChangesTitle(added: Int, removed: Int) {
    val title = stringResource(R.string.git_review_title)
    if (added == 0 && removed == 0) return TopBarTitle(title = title)
    TopBarTitle(
        title = title,
        subtitleContent = {
            val style = LpmTheme.typography.footnote.copy(
                fontWeight = FontWeight.SemiBold,
                fontFeatureSettings = "tnum"
            )
            // A stack of its own on iOS, a little looser than a navigation subtitle.
            Row(
                modifier = Modifier.padding(top = 3.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    stringResource(R.string.git_review_added, added),
                    style = style,
                    color = LpmTheme.colors.green
                )
                Text(
                    stringResource(R.string.git_review_removed, removed),
                    style = style,
                    color = LpmTheme.colors.red
                )
            }
        }
    )
}
