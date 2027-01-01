package cx.lpm.mobile.feature.automations.editor

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SlashCommand
import cx.lpm.mobile.core.model.skillAsks
import cx.lpm.mobile.core.model.skillMatches
import cx.lpm.mobile.core.ui.SlashMenu
import cx.lpm.mobile.feature.automations.R

/**
 * The user's skills under a prompt that a "/" starts, then what the one picked asks for.
 * The Mac fills the skill in on each run.
 */
@Composable
internal fun PromptSkills(prompt: String, skills: List<SlashCommand>, onPrompt: (String) -> Unit) {
    val matches = skillMatches(prompt, skills)
    if (!matches.isNullOrEmpty()) {
        SlashMenu(matches, onPick = { onPrompt("/${it.name} ") }, Modifier.fillMaxWidth())
        return
    }
    skillAsks(prompt, skills)?.let {
        ListRow {
            Text(
                stringResource(R.string.editor_prompt_asks, it),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}
