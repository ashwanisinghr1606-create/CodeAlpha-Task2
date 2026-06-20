from django.urls import path
from . import views

urlpatterns = [
    # Pages
    path('', views.feed_view, name='feed'),
    path('login/', views.login_view, name='login'),
    path('register/', views.register_view, name='register'),
    path('logout/', views.logout_view, name='logout'),
    path('profile/<str:username>/', views.profile_view, name='profile'),
    
    # API endpoints
    path('api/post/create/', views.create_post_api, name='create_post_api'),
    path('api/post/<int:post_id>/like/', views.toggle_like_api, name='toggle_like_api'),
    path('api/post/<int:post_id>/comment/', views.add_comment_api, name='add_comment_api'),
    path('api/user/<str:username>/follow/', views.toggle_follow_api, name='toggle_follow_api'),
    path('api/profile/edit/', views.edit_profile_api, name='edit_profile_api'),
]
