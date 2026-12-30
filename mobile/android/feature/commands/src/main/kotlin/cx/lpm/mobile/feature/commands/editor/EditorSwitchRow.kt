package cx.lpm.mobile.feature.commands.editor

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.LpmSwitch
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** One of the editor's switches; its title wraps in full. */
@Composable
internal fun EditorSwitchRow(title: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    ListRow(
        trailing = {
            LpmSwitch(checked = checked, onCheckedChange = onChange, contentDescription = title)
        }
    ) {
        Text(title, style = LpmTheme.typography.body, color = LpmTheme.colors.label)
    }
}
