package cx.lpm.mobile.feature.pairing

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.PrimaryButton
import cx.lpm.mobile.core.designsystem.component.SecondaryButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * The scanner without camera access: what happened, the way to Settings, and the
 * typed code for pairing without the camera.
 */
@Composable
internal fun CameraOff(
    onOpenSettings: () -> Unit,
    onEnterCode: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier.fillMaxSize().background(LpmTheme.colors.systemBackground),
        contentAlignment = Alignment.Center
    ) {
        EmptyState(
            title = stringResource(R.string.scanner_denied),
            icon = painterResource(DesignR.drawable.ic_no_photography),
            modifier = Modifier.verticalScroll(rememberScrollState()).padding(vertical = 76.dp),
            description = {
                Text(
                    stringResource(R.string.scanner_denied_detail),
                    style = LpmTheme.typography.subheadline,
                    color = LpmTheme.colors.secondaryLabel,
                    textAlign = TextAlign.Center
                )
            },
            actions = {
                Column(
                    Modifier.widthIn(max = 320.dp).padding(top = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    PrimaryButton(
                        text = stringResource(R.string.scanner_open_settings),
                        onClick = onOpenSettings,
                        shape = CircleShape
                    )
                    SecondaryButton(
                        text = stringResource(R.string.scanner_enter_code),
                        onClick = onEnterCode,
                        shape = CircleShape
                    )
                }
            }
        )
    }
}
