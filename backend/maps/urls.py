from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("pois", views.PointInteretViewSet, basename="poi")
router.register("regions", views.RegionViewSet, basename="region")
router.register("provinces", views.ProvinceViewSet, basename="province")
router.register("communes", views.CommuneViewSet, basename="commune")

urlpatterns = router.urls
