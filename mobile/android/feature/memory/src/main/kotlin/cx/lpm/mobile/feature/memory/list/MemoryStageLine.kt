package cx.lpm.mobile.feature.memory.list

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.MemoryStage
import cx.lpm.mobile.feature.memory.R

/** Where a session's work stands: "Next: " and what comes next, else how things are. */
@Composable
internal fun MemoryStageLine(stage: MemoryStage, modifier: Modifier = Modifier) {
    val next = stringResource(R.string.memory_stage_next)
    Text(
        text = buildAnnotatedString {
            if (stage.next) {
                withStyle(SpanStyle(fontWeight = FontWeight.Medium)) { append("$next ") }
            }
            append(stage.text)
        },
        style = LpmTheme.typography.caption1,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = modifier
    )
}
