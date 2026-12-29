from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path, re_path
from apps.accounts.views import Login, Logout, Refresh
from apps.accounts.connexion import limiter_connexion_admin

urlpatterns = [
    path("admin/login/", limiter_connexion_admin(admin.site.login)),
    path("admin/", admin.site.urls),
    path("api/auth/token/", Login.as_view(), name="token_obtain_pair"),
    path("api/auth/token/refresh/", Refresh.as_view(), name="token_refresh"),
    path("api/auth/logout/", Logout.as_view()),
    path("api/users/", include("apps.accounts.urls")),
    path("api/teams/", include("apps.structures.urls")),
    path("api/maps/", include("apps.cartographie.urls")),
    path("api/missions/", include("apps.missions.urls")),
]

if settings.DEBUG:
    from django.views.static import serve

    urlpatterns.append(
        re_path(
            r"^(?P<path>logo_far_3d\.(?:html|png)|three\.min\.js)$",
            serve,
            {"document_root": settings.FRONTEND_DIST_DIR},
        )
    )
    urlpatterns += static(
        settings.STATIC_URL, document_root=settings.FRONTEND_DIST_DIR / "assets"
    )


def frontend(request):
    # Serve the current Vite manifest entry after a rebuild, even under --noreload.
    from django.http import FileResponse
    from django.utils.cache import add_never_cache_headers

    response = FileResponse(
        (settings.FRONTEND_DIST_DIR / "index.html").open("rb"),
        content_type="text/html; charset=utf-8",
    )
    add_never_cache_headers(response)
    return response


urlpatterns += [
    path("", frontend, name="frontend"),
    re_path(r"^(?!api/|admin/|assets/).*$", frontend),
]
