package cx.lpm.mobile.feature.projects.talk

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.talk.TalkState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TalkAnswer
import cx.lpm.mobile.feature.projects.R

/**
 * What a question was answered with (iOS `TalkAnswerView`): a sentence and a few lines,
 * read aloud when the question was spoken. Nothing to approve.
 */
@Composable
internal fun TalkAnswerView(
    answer: TalkAnswer,
    talk: TalkState,
    onAskAgain: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    Column(modifier, verticalArrangement = Arrangement.spacedBy(18.dp)) {
        TalkHeard(talk)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                answer.title,
                style = type.body.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
            answer.lines.forEach { line ->
                Text(line, style = type.subheadline, color = colors.secondaryLabel)
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            TalkSheetButton(
                text = stringResource(R.string.talk_ask_again),
                onClick = onAskAgain,
                prominent = true
            )
            TalkSheetButton(text = stringResource(R.string.talk_close), onClick = onClose)
        }
    }
}
