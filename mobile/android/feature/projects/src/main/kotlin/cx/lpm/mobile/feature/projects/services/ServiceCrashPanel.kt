package cx.lpm.mobile.feature.projects.services

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import cx.lpm.mobile.core.designsystem.component.CopyRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.model.LaunchpadOption
import cx.lpm.mobile.core.model.LogSeverity
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.ci.CiFixRows

/**
 * Under a crashed service's log (iOS `ServiceCrashPanel`): the CI sheet's Fix with …
 * rows, each opening a new tab whose agent is told how the service crashed, and Copy
 * log.
 */
@Composable
internal fun ServiceCrashPanel(
    state: ServiceLogsUiState,
    onFix: (LaunchpadOption) -> Unit,
    modifier: Modifier = Modifier
) {
    ListSection(
        modifier = modifier,
        footer = if (state.canFix) stringResource(R.string.logs_fix_footer) else null
    ) {
        if (state.canFix) {
            CiFixRows(state.fixTabs, onFix, detail = R.string.logs_fix_description)
        }
        if (state.text.isNotEmpty()) {
            CopyRow(label = stringResource(R.string.logs_copy), text = state.text)
        }
    }
}

/** A service's log with the lines reporting an error, and the stack under each, in [red]. */
internal fun tintedLog(text: String, red: Color): AnnotatedString {
    val lines = LogSeverity.lines(text)
    val errors = LogSeverity.errorBlocks(lines).flatten().toSet()
    if (errors.isEmpty()) return AnnotatedString(text)
    return buildAnnotatedString {
        lines.forEachIndexed { i, line ->
            if (i in errors) withStyle(SpanStyle(color = red)) { append(line) } else append(line)
            if (i < lines.lastIndex) append('\n')
        }
    }
}
