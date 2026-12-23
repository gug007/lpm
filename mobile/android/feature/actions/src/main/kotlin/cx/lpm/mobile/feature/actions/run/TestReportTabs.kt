package cx.lpm.mobile.feature.actions.run

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TestReport
import cx.lpm.mobile.feature.actions.R

/**
 * "N failed", "N passed" and "Output" over a finished test run's sheet (iOS
 * `TestReportTabs`), as on the desktop's card. They scroll, so no count gets cut short.
 */
@Composable
internal fun TestReportTabs(
    report: TestReport,
    tab: TestReport.Tab,
    onPick: (TestReport.Tab) -> Unit,
    modifier: Modifier = Modifier
) {
    val label = stringResource(R.string.actions_run_tests)
    val output = stringResource(R.string.actions_run_output)
    Row(
        modifier = modifier
            .horizontalScroll(rememberScrollState())
            .padding(start = 16.dp, end = 16.dp, bottom = 10.dp)
            .selectableGroup()
            .semantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        report.tabs.forEach {
            val text = when (it) {
                TestReport.Tab.Failed -> report.failedLabel
                TestReport.Tab.Passed -> report.passedLabel
                TestReport.Tab.Output -> output
            }
            Chip(text, it, on = it == tab) { onPick(it) }
        }
    }
}

@Composable
private fun Chip(text: String, tab: TestReport.Tab, on: Boolean, onClick: () -> Unit) {
    val colors = LpmTheme.colors
    val haptics = LocalHapticFeedback.current
    Box(
        modifier = Modifier
            .height(32.dp)
            .clip(CircleShape)
            .background(if (on) colors.secondarySystemFill else Color.Transparent)
            .selectable(selected = on, role = Role.Tab) {
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                onClick()
            }
            .padding(horizontal = 14.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = text,
            style = LpmTheme.typography.subheadline.copy(
                fontWeight = FontWeight.Medium,
                fontFeatureSettings = "tnum"
            ),
            color = if (on) tab.color() else colors.secondaryLabel
        )
    }
}

@Composable
private fun TestReport.Tab.color(): Color = when (this) {
    TestReport.Tab.Failed -> LpmTheme.colors.red
    TestReport.Tab.Passed -> LpmTheme.colors.green
    TestReport.Tab.Output -> LpmTheme.colors.label
}
