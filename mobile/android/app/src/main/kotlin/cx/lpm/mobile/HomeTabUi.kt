package cx.lpm.mobile

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.navigation.HomeTab

internal val HomeTab.title: String
    @Composable get() = stringResource(
        when (this) {
            HomeTab.Projects -> R.string.tab_projects
            HomeTab.Automations -> R.string.tab_automations
            HomeTab.Todos -> R.string.tab_todos
        }
    )

@Composable
internal fun HomeTab.icon(selected: Boolean = false): Painter = painterResource(
    when (this) {
        HomeTab.Projects if selected -> DesignR.drawable.ic_folder_fill
        HomeTab.Projects -> DesignR.drawable.ic_folder
        HomeTab.Automations -> DesignR.drawable.ic_history
        HomeTab.Todos -> DesignR.drawable.ic_checklist
    }
)
