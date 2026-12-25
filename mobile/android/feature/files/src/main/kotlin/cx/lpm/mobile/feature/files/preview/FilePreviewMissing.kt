package cx.lpm.mobile.feature.files.preview

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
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
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.files.R

/**
 * A preview whose file is gone (iOS `FilePreviewMissing`): what may have happened to it,
 * and the way on to it. [onFind] looks for its name in the project; null where the
 * project's files can't be listed.
 */
@Composable
internal fun FilePreviewMissing(
    path: String,
    onFind: (() -> Unit)?,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        EmptyState(
            title = stringResource(R.string.files_missing),
            icon = painterResource(DesignR.drawable.ic_unknown_document),
            description = {
                Text(
                    text = stringResource(
                        if (relativeProjectPath(path) == null) {
                            R.string.files_missing_outside
                        } else {
                            R.string.files_missing_message
                        },
                        path
                    ),
                    style = LpmTheme.typography.body,
                    color = LpmTheme.colors.secondaryLabel,
                    textAlign = TextAlign.Center
                )
            },
            actions = {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    if (onFind != null) {
                        CapsuleButton(
                            text = stringResource(R.string.files_find_by_name),
                            onClick = onFind,
                            prominent = true,
                            textStyle = LpmTheme.typography.body
                        )
                    }
                    CapsuleButton(
                        text = stringResource(R.string.files_retry),
                        onClick = onRetry,
                        textStyle = LpmTheme.typography.body
                    )
                }
            }
        )
    }
}
