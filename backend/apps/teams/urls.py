from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import RescueTeamViewSet

router = DefaultRouter()
router.register('', RescueTeamViewSet, basename='team')

urlpatterns = [path('', include(router.urls))]
