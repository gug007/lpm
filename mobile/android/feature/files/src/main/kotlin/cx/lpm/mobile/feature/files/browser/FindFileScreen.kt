package cx.lpm.mobile.feature.files.browser

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.files.R

/**
 * Go to File from a preview whose file is gone (iOS `FindFileScreen`): the search alone,
 * in the preview's sheet. The file picked opens in the preview's place.
 */
@Composable
fun FindFileScreen(
    state: ProjectFilesUiState,
    actions: ProjectFilesActions,
    modifier: Modifier = Modifier
) {
    BackHandler(onBack = actions.back)
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        LpmTopBar(
            title = stringResource(R.string.files_go_to_file),
            modifier = Modifier.padding(top = 16.dp, bottom = 10.dp),
            windowInsets = WindowInsets(0),
            leading = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(R.string.files_back),
                    onClick = actions.back
                )
            }
        )
        SearchField(
            query = state.query,
            onQueryChange = actions.search,
            placeholder = stringResource(R.string.files_go_to_file),
            modifier = Modifier.padding(horizontal = 16.dp)
        )
        if (state.search.isNotEmpty()) GoToFileList(state, actions)
    }
}
