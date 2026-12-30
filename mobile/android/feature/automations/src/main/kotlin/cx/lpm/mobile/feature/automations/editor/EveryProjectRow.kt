package cx.lpm.mobile.feature.automations.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.LpmSwitch
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R

/** Runs it in every project, ones added later too; [problem] says why it can't. */
@Composable
internal fun EveryProjectRow(on: Boolean, problem: String?, onChange: (Boolean) -> Unit) {
    val colors = LpmTheme.colors
    val enabled = problem == null
    ListRow(
        modifier = Modifier.toggleable(
            value = on,
            interactionSource = null,
            indication = null,
            enabled = enabled,
            role = Role.Switch,
            onValueChange = onChange
        ),
        trailing = {
            LpmSwitch(
                checked = on,
                onCheckedChange = null,
                modifier = Modifier.offset(x = 2.dp),
                enabled = enabled
            )
        }
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = stringResource(R.string.editor_every_project),
                style = LpmTheme.typography.body,
                color = if (enabled) colors.label else colors.tertiaryLabel
            )
            Text(
                text = problem ?: stringResource(R.string.editor_every_project_hint),
                style = LpmTheme.typography.footnote,
                color = colors.secondaryLabel
            )
        }
        Spacer(Modifier.width(8.dp))
    }
}
