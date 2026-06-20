from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.db.models import Q
from .models import UserProfile, Post, Comment, Follow
import json

def register_view(request):
    if request.user.is_authenticated:
        return redirect('feed')
    
    error = None
    if request.method == 'POST':
        username = request.POST.get('username', '').strip()
        email = request.POST.get('email', '').strip()
        password = request.POST.get('password', '')
        password_confirm = request.POST.get('password_confirm', '')

        if not username or not email or not password:
            error = "All fields are required."
        elif password != password_confirm:
            error = "Passwords do not match."
        elif User.objects.filter(username=username).exists():
            error = "Username is already taken."
        elif User.objects.filter(email=email).exists():
            error = "Email is already registered."
        else:
            # Create user (UserProfile is created automatically by signal)
            user = User.objects.create_user(username=username, email=email, password=password)
            user.save()
            # Log user in
            login(request, user)
            return redirect('feed')

    return render(request, 'pulse/register.html', {'error': error})


def login_view(request):
    if request.user.is_authenticated:
        return redirect('feed')

    error = None
    if request.method == 'POST':
        username = request.POST.get('username', '').strip()
        password = request.POST.get('password', '')

        if not username or not password:
            error = "Both username and password are required."
        else:
            user = authenticate(request, username=username, password=password)
            if user is not None:
                login(request, user)
                return redirect('feed')
            else:
                error = "Invalid username or password."

    return render(request, 'pulse/login.html', {'error': error})


def logout_view(request):
    logout(request)
    return redirect('login')


@login_required
def feed_view(request):
    user = request.user
    
    # Simple search handling for explore / filter
    search_query = request.GET.get('search', '').strip()
    search_users = []
    if search_query:
        search_users = User.objects.filter(
            Q(username__icontains=search_query) | Q(profile__bio__icontains=search_query)
        ).exclude(id=user.id)[:10]

    # Global Feed Posts
    global_posts = Post.objects.all().select_related('author', 'author__profile').prefetch_related('comments', 'comments__author', 'comments__author__profile', 'likes')
    
    # Following Feed Posts
    following_ids = Follow.objects.filter(follower=user).values_list('following_id', flat=True)
    following_posts = Post.objects.filter(
        Q(author_id__in=following_ids) | Q(author=user)
    ).select_related('author', 'author__profile').prefetch_related('comments', 'comments__author', 'comments__author__profile', 'likes')

    # People suggestions to follow (users current user doesn't follow yet, excluding self)
    suggestions = User.objects.exclude(id=user.id).exclude(id__in=following_ids).select_related('profile')[:5]

    context = {
        'global_posts': global_posts,
        'following_posts': following_posts,
        'suggestions': suggestions,
        'search_query': search_query,
        'search_users': search_users,
    }
    return render(request, 'pulse/feed.html', context)


@login_required
def profile_view(request, username):
    profile_user = get_object_or_404(User, username=username)
    posts = Post.objects.filter(author=profile_user).select_related('author', 'author__profile').prefetch_related('comments', 'comments__author', 'comments__author__profile', 'likes')
    
    is_following = Follow.objects.filter(follower=request.user, following=profile_user).exists()
    
    # Counts
    posts_count = posts.count()
    followers_count = Follow.objects.filter(following=profile_user).count()
    following_count = Follow.objects.filter(follower=profile_user).count()
    
    # Check if this is the user's own profile
    is_own_profile = (request.user == profile_user)

    context = {
        'profile_user': profile_user,
        'posts': posts,
        'is_following': is_following,
        'posts_count': posts_count,
        'followers_count': followers_count,
        'following_count': following_count,
        'is_own_profile': is_own_profile,
    }
    return render(request, 'pulse/profile.html', context)


# --- API ENDPOINTS (JSON responses) ---

@login_required
def create_post_api(request):
    if request.method == 'POST':
        content = request.POST.get('content', '').strip()
        image = request.FILES.get('image')

        if not content and not image:
            return JsonResponse({'error': 'Post cannot be empty.'}, status=400)

        post = Post.objects.create(author=request.user, content=content, image=image)
        
        # Prepare response data
        avatar_url = request.user.profile.avatar_url
        post_data = {
            'id': post.id,
            'content': post.content,
            'image_url': post.image.url if post.image else None,
            'created_at': post.created_at.strftime('%b %d, %Y, %I:%M %p'),
            'author_username': post.author.username,
            'author_avatar_url': avatar_url,
            'likes_count': 0,
            'comments_count': 0,
        }
        return JsonResponse(post_data)
    
    return JsonResponse({'error': 'POST request required.'}, status=400)


@login_required
def toggle_like_api(request, post_id):
    if request.method == 'POST':
        post = get_object_or_404(Post, id=post_id)
        user = request.user
        
        if post.likes.filter(id=user.id).exists():
            post.likes.remove(user)
            liked = False
        else:
            post.likes.add(user)
            liked = True
            
        return JsonResponse({
            'liked': liked,
            'likes_count': post.likes_count
        })
        
    return JsonResponse({'error': 'POST request required.'}, status=400)


@login_required
def add_comment_api(request, post_id):
    if request.method == 'POST':
        post = get_object_or_404(Post, id=post_id)
        content = request.POST.get('content', '').strip()
        
        if not content:
            return JsonResponse({'error': 'Comment content cannot be empty.'}, status=400)
            
        comment = Comment.objects.create(post=post, author=request.user, content=content)
        
        comment_data = {
            'id': comment.id,
            'content': comment.content,
            'author_username': comment.author.username,
            'author_avatar_url': comment.author.profile.avatar_url,
            'created_at': comment.created_at.strftime('%b %d, %Y, %I:%M %p')
        }
        return JsonResponse(comment_data)
        
    return JsonResponse({'error': 'POST request required.'}, status=400)


@login_required
def toggle_follow_api(request, username):
    if request.method == 'POST':
        target_user = get_object_or_404(User, username=username)
        if target_user == request.user:
            return JsonResponse({'error': 'You cannot follow yourself.'}, status=400)
            
        follow_rel = Follow.objects.filter(follower=request.user, following=target_user)
        
        if follow_rel.exists():
            follow_rel.delete()
            following = False
        else:
            Follow.objects.create(follower=request.user, following=target_user)
            following = True
            
        followers_count = Follow.objects.filter(following=target_user).count()
        following_count = Follow.objects.filter(follower=request.user).count()
        
        return JsonResponse({
            'following': following,
            'followers_count': followers_count,
            'following_count': following_count,
            'target_username': target_user.username
        })
        
    return JsonResponse({'error': 'POST request required.'}, status=400)


@login_required
def edit_profile_api(request):
    if request.method == 'POST':
        profile = request.user.profile
        bio = request.POST.get('bio', '').strip()
        location = request.POST.get('location', '').strip()
        website = request.POST.get('website', '').strip()
        cover_color = request.POST.get('cover_color', '').strip()
        avatar = request.FILES.get('avatar')

        profile.bio = bio
        profile.location = location
        profile.website = website
        if cover_color:
            profile.cover_color = cover_color
            
        if avatar:
            profile.avatar = avatar
            
        profile.save()
        
        return JsonResponse({
            'bio': profile.bio,
            'location': profile.location,
            'website': profile.website,
            'cover_color': profile.cover_color,
            'avatar_url': profile.avatar_url
        })
        
    return JsonResponse({'error': 'POST request required.'}, status=400)
