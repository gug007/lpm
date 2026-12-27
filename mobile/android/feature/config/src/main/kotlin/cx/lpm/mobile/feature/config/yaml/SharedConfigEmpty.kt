package cx.lpm.mobile.feature.config.yaml

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.ProminentButtonSize
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SharedSetup
import cx.lpm.mobile.core.model.SharedStart
import cx.lpm.mobile.feature.config.R

/** How a project without a shared file gets one, and what its copy left out. */
internal class SharedStartActions(
    val copySetup: (SharedSetup) -> Unit,
    val startEmpty: () -> Unit,
    val dismissLeftOut: () -> Unit
)

/**
 * In place of the editor while the project has no .lpm.yml. [start] is null from a Mac
 * that can't say what there is to copy, which hides the button.
 */
@Composable
internal fun SharedConfigEmpty(
    start: SharedStart?,
    onCopy: (SharedSetup) -> Unit,
    onStartEmpty: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_group),
            contentDescription = null,
            tint = LpmTheme.colors.secondaryLabel,
            modifier = Modifier.size(39.dp)
        )
        Text(
            stringResource(R.string.config_shared_empty_title),
            style = LpmTheme.typography.headline
        )
        Text(
            text = stringResource(R.string.config_shared_empty_message),
            style = LpmTheme.typography.subheadline,
            color = LpmTheme.colors.secondaryLabel,
            textAlign = TextAlign.Center
        )
        if (start != null) {
            ProminentButton(
                text = stringResource(R.string.config_shared_copy),
                onClick = { start.setup?.let(onCopy) },
                icon = painterResource(DesignR.drawable.ic_content_copy),
                enabled = start.setup != null,
                size = ProminentButtonSize.Regular,
                modifier = Modifier.padding(top = 4.dp).width(IntrinsicSize.Max)
            )
        }
        CapsuleButton(
            text = stringResource(R.string.config_shared_start_empty),
            onClick = onStartEmpty,
            textStyle = LpmTheme.typography.body
        )
        if (start != null) {
            Text(
                text = stringResource(
                    if (start.setup == null) {
                        R.string.config_shared_nothing
                    } else {
                        R.string.config_shared_review
                    }
                ),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel,
                textAlign = TextAlign.Center
            )
        }
    }
}
