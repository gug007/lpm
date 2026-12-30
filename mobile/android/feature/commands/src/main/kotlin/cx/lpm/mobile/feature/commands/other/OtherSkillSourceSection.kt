package cx.lpm.mobile.feature.commands.other

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.NavigationRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SkillSource
import cx.lpm.mobile.feature.commands.R

/**
 * Where a global skill not made in lpm came from, with Update when its source has a
 * newer version, what that changes ([onChanges], null when the Mac can't say), and why
 * the source couldn't be asked under it.
 */
@Composable
internal fun OtherSkillSourceSection(
    source: SkillSource,
    updating: Boolean,
    onChanges: (() -> Unit)?,
    onUpdate: () -> Unit
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val kind = if (source.isGit) R.string.commands_source_git else R.string.commands_source_skills
    val button = if (updating) R.string.commands_updating else R.string.commands_update
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Labeled(stringResource(R.string.commands_source)) {
            ListRow(trailing = { if (source.updateAvailable) SkillUpdateBadge() }) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(stringResource(kind), style = typography.body)
                    SelectionContainer {
                        Text(
                            source.label,
                            style = typography.footnote,
                            color = colors.secondaryLabel
                        )
                    }
                }
            }
            if (source.updateAvailable && onChanges != null) {
                NavigationRow(stringResource(R.string.commands_what_changed), onClick = onChanges)
            }
            if (source.updateAvailable) {
                ButtonRow(
                    text = stringResource(button),
                    onClick = onUpdate,
                    enabled = !updating
                )
            }
        }
        source.problem?.let { FootNote(it) }
    }
}
