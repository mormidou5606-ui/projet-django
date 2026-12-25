from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("agents", views.AgentViewSet, basename="agent")
router.register("vehicules", views.VehiculeViewSet, basename="vehicule")
router.register("sites", views.SiteViewSet, basename="site-protege")
router.register("", views.MissionViewSet, basename="mission")

urlpatterns = router.urls
