package cx.lpm.mobile

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.navigation.Navigator
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map

/** Leaves a copy removed from this device for its original (iOS `HomePlace.projectsChanged`). */
@Composable
internal fun RemovedCopyHost(session: MacSession, navigator: Navigator) {
    LaunchedEffect(session, navigator) {
        session.store<ProjectsStore>().state
            .map { s -> s.projects.map { it.name } to s.removedHere }
            .distinctUntilChanged()
            .collect { (names, removedHere) -> navigator.projectsChanged(names, removedHere) }
    }
}
