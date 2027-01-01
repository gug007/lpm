package cx.lpm.mobile.feature.git.issues

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.WorktreeStart
import cx.lpm.mobile.feature.git.R

/** What comes along with the start picked, and origin's branch when that is ahead. */
@Composable
internal fun StartLineFooter(line: WorktreeStart.Line, onStartFrom: (GitBranch) -> Unit) {
    val style = LpmTheme.typography.footnote.copy(lineHeight = 16.sp)
    Column {
        Text(
            text = buildAnnotatedString {
                append(line.text)
                withStyle(SpanStyle(color = LpmTheme.colors.orange)) { append(line.behind) }
                append(line.rest)
            },
            style = style,
            color = LpmTheme.colors.secondaryLabel
        )
        line.latest?.let { latest ->
            Text(
                text = stringResource(R.string.issue_start_from_latest, latest.id),
                style = style.copy(fontWeight = FontWeight.Medium),
                color = LpmTheme.colors.tint,
                modifier = Modifier
                    .clickable(role = Role.Button) { onStartFrom(latest) }
                    .padding(vertical = 6.dp)
            )
        }
    }
}
