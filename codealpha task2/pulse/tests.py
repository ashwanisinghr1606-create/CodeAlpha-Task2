from django.test import TestCase, Client
from django.contrib.auth.models import User
from django.urls import reverse
from .models import UserProfile, Post, Comment, Follow

class PulseTestCase(TestCase):
    def setUp(self):
        self.client = Client()
        # Create test users
        self.user1 = User.objects.create_user(username='alice', email='alice@pulse.com', password='password123')
        self.user2 = User.objects.create_user(username='bob', email='bob@pulse.com', password='password123')
        
    def test_profile_creation_signal(self):
        """Verify user registration automatically instantiates UserProfile"""
        self.assertTrue(UserProfile.objects.filter(user=self.user1).exists())
        self.assertEqual(self.user1.profile.user.username, 'alice')
        self.assertEqual(self.user1.profile.bio, '')

    def test_feed_view_auth_redirect(self):
        """Unauthenticated feed accesses should redirect to login"""
        response = self.client.get(reverse('feed'))
        self.assertEqual(response.status_code, 302)
        self.assertIn('/login/', response.url)

    def test_feed_view_authenticated(self):
        """Authenticated feed accesses return 200 OK"""
        self.client.login(username='alice', password='password123')
        response = self.client.get(reverse('feed'))
        self.assertEqual(response.status_code, 200)

    def test_create_post_api(self):
        """Create post API creates post record successfully"""
        self.client.login(username='alice', password='password123')
        url = reverse('create_post_api')
        response = self.client.post(url, {'content': 'Hello Pulse World!'})
        
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['content'], 'Hello Pulse World!')
        self.assertEqual(data['author_username'], 'alice')
        
        # Verify db entry
        self.assertEqual(Post.objects.count(), 1)
        self.assertEqual(Post.objects.first().content, 'Hello Pulse World!')

    def test_toggle_like_api(self):
        """Likes API toggles likes count correctly"""
        post = Post.objects.create(author=self.user1, content='Vibing!')
        
        self.client.login(username='bob', password='password123')
        url = reverse('toggle_like_api', kwargs={'post_id': post.id})
        
        # First click: like
        response = self.client.post(url)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['liked'])
        self.assertEqual(response.json()['likes_count'], 1)
        self.assertTrue(post.likes.filter(username='bob').exists())

        # Second click: unlike
        response = self.client.post(url)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()['liked'])
        self.assertEqual(response.json()['likes_count'], 0)
        self.assertFalse(post.likes.filter(username='bob').exists())

    def test_add_comment_api(self):
        """Comments API stores comments for posts correctly"""
        post = Post.objects.create(author=self.user1, content='Check this out')
        
        self.client.login(username='bob', password='password123')
        url = reverse('add_comment_api', kwargs={'post_id': post.id})
        
        response = self.client.post(url, {'content': 'This is awesome!'})
        self.assertEqual(response.status_code, 200)
        
        data = response.json()
        self.assertEqual(data['content'], 'This is awesome!')
        self.assertEqual(data['author_username'], 'bob')
        
        # Verify DB comment
        self.assertEqual(Comment.objects.count(), 1)
        self.assertEqual(Comment.objects.first().content, 'This is awesome!')

    def test_toggle_follow_api(self):
        """Follow API sets and deletes follow relationships correctly"""
        self.client.login(username='alice', password='password123')
        url = reverse('toggle_follow_api', kwargs={'username': 'bob'})
        
        # First follow click
        response = self.client.post(url)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['following'])
        self.assertEqual(response.json()['followers_count'], 1) # bob's followers count
        self.assertEqual(response.json()['following_count'], 1) # alice's following count
        self.assertTrue(Follow.objects.filter(follower=self.user1, following=self.user2).exists())
        
        # Second follow click: unfollow
        response = self.client.post(url)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()['following'])
        self.assertEqual(response.json()['followers_count'], 0)
        self.assertFalse(Follow.objects.filter(follower=self.user1, following=self.user2).exists())
