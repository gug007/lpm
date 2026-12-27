package cx.lpm.mobile.feature.git.pr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.git.R

/** "Draft from 5m ago · Clear", under a pull request's text that was brought back. */
@Composable
internal fun PrDraftFooter(age: String, enabled: Boolean, onClear: () -> Unit) {
    val style = LpmTheme.typography.footnote
    val color = LpmTheme.colors.secondaryLabel
    Row(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(stringResource(R.string.git_pr_draft_from, age), style = style, color = color)
        Text("·", Modifier.clearAndSetSemantics {}, style = style, color = color)
        LinkButton(
            text = stringResource(R.string.git_pr_draft_clear),
            onClick = onClear,
            enabled = enabled,
            textStyle = style.copy(fontWeight = FontWeight.SemiBold)
        )
    }
}
