from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import StructureViewSet

router = DefaultRouter()
router.register('', StructureViewSet, basename='team')

urlpatterns = [path('', include(router.urls))]
