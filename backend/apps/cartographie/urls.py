from rest_framework.routers import DefaultRouter

from apps.territoire.views import CommuneViewSet, ProvinceViewSet, RegionViewSet

from .views import PointInteretViewSet

router = DefaultRouter()
router.register("pois", PointInteretViewSet, basename="poi")
# Adresses historiques du découpage territorial.
router.register("regions", RegionViewSet, basename="region")
router.register("provinces", ProvinceViewSet, basename="province")
router.register("communes", CommuneViewSet, basename="commune")

urlpatterns = router.urls
