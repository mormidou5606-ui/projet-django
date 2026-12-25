from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import RescueTeamViewSet

router = DefaultRouter()
router.register('', RescueTeamViewSet, basename='team')

urlpatterns = [path('', include(router.urls))]
