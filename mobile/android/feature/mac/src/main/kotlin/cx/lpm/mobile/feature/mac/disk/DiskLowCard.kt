package cx.lpm.mobile.feature.mac.disk

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.ProminentButtonSize
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.MacDisk
import cx.lpm.mobile.feature.mac.R

/** The card over the projects of the live Mac while it's low on disk space. */
@Composable
fun DiskLowCardRoute() {
    val viewModel = diskViewModel()
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    DiskLowCard(state, onFree = viewModel::open, onClose = viewModel::closeNotice)
}

/**
 * On top of the projects list while the Mac is low on disk space: what is free, and
 * freeing what comes back by itself. A Mac too old for that shows what its notification
 * said, until it's closed (iOS `DiskLowSection`).
 */
@Composable
fun DiskLowCard(
    state: DiskUiState,
    onFree: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier
) {
    val disk = state.disk.disk
    val notice = state.disk.notice
    if (disk?.low == true) {
        val name = state.macLabel.ifEmpty { stringResource(R.string.keep_awake_your_mac) }
        ListSection(modifier) {
            Column(CardPadding, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Words(MacDisk.lowTitle(name), disk.line(state.noun))
                }
                disk.button?.let { button ->
                    ProminentButton(
                        text = button,
                        onClick = onFree,
                        enabled = state.ready,
                        size = ProminentButtonSize.Regular
                    )
                }
            }
        }
    } else if (notice != null) {
        ListSection(modifier) {
            Row(CardPadding, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Words(notice.title, notice.body)
                PlainIconButton(
                    icon = painterResource(DesignR.drawable.ic_close),
                    contentDescription = stringResource(R.string.disk_close),
                    onClick = onClose,
                    tint = LpmTheme.colors.secondaryLabel
                )
            }
        }
    }
}

private val CardPadding = Modifier
    .fillMaxWidth()
    .padding(horizontal = ListDefaults.RowPadding, vertical = 15.dp)

@Composable
private fun RowScope.Words(title: String, detail: String) {
    val colors = LpmTheme.colors
    Icon(
        painter = painterResource(DesignR.drawable.ic_hard_drive),
        contentDescription = null,
        tint = colors.orange,
        modifier = Modifier.size(24.dp)
    )
    Column(
        Modifier.weight(1f).semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Text(
            text = title,
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = colors.label
        )
        Text(
            text = detail,
            style = LpmTheme.typography.footnote.copy(fontFeatureSettings = "tnum"),
            color = colors.secondaryLabel
        )
    }
}
