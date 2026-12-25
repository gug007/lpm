package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.feature.automations.R
import cx.lpm.mobile.feature.automations.format.automationCommandLog
import cx.lpm.mobile.feature.automations.ui.CommandBox

/** What a finished command printed, to read as it was and copy as it's shown. */
@Composable
fun CommandOutput(raw: String, modifier: Modifier = Modifier) {
    val text = remember(raw) { automationCommandLog(raw) } ?: return
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        CommandBox(text)
        CopyButton(text, label = stringResource(R.string.chat_copy_output))
    }
}
