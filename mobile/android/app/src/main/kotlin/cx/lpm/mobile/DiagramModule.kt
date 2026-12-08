package cx.lpm.mobile

import android.content.Context
import cx.lpm.mobile.core.data.di.ApplicationScope
import cx.lpm.mobile.core.designsystem.component.DiagramDrawer
import cx.lpm.mobile.core.web.WebDiagramDrawer
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope

@Module
@InstallIn(SingletonComponent::class)
object DiagramModule {
    /** The app's one, so a screen that's turned or resized keeps what's drawn. */
    @Provides
    @Singleton
    fun diagramDrawer(
        @ApplicationContext context: Context,
        @ApplicationScope scope: CoroutineScope
    ): DiagramDrawer = WebDiagramDrawer(context, scope)
}
