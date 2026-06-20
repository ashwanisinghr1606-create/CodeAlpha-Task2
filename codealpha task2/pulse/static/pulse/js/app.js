/* ==========================================================================
   PULSE CORE JAVASCRIPT ACTIONS
   ========================================================================== */

// Retrieve CSRF Token from meta tags
function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') : '';
}

// Helper to make AJAX fetch requests
async function makeRequest(url, data = null, isMultipart = false) {
    const headers = {
        'X-CSRFToken': getCsrfToken()
    };
    
    if (!isMultipart) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }

    const options = {
        method: 'POST',
        headers: headers
    };

    if (data) {
        options.body = data;
    }

    try {
        const response = await fetch(url, options);
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.error || `HTTP error! Status: ${response.status}`);
        }
        return result;
    } catch (error) {
        console.error("Pulse Request Error:", error);
        alert(error.message || "Something went wrong. Please try again.");
        return null;
    }
}

/* --- Feed Switcher Tabs Logic --- */
function switchFeedTab(button) {
    const targetId = button.getAttribute('data-target');
    
    // Deactivate all tabs
    document.querySelectorAll('.feed-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Hide all feed containers
    document.querySelectorAll('.feed-container').forEach(container => {
        container.classList.add('hidden');
    });
    
    // Activate clicked tab and target feed container
    button.classList.add('active');
    const targetContainer = document.getElementById(targetId);
    if (targetContainer) {
        targetContainer.classList.remove('hidden');
    }
}

/* --- Dynamic Like Toggle Logic --- */
async function toggleLike(button, postId) {
    // Add temporary visual bounce effect
    button.style.transform = 'scale(0.85)';
    setTimeout(() => button.style.transform = '', 150);

    const url = `/api/post/${postId}/like/`;
    const result = await makeRequest(url);
    
    if (result) {
        const countSpan = button.querySelector('.count');
        const heartIcon = button.querySelector('.icon-heart');
        
        // Update count
        countSpan.textContent = result.likes_count;
        
        // Update styling classes
        if (result.liked) {
            button.classList.add('active');
            heartIcon.className = 'fa-solid fa-heart icon-heart';
            heartIcon.style.animation = 'heartPulse 0.4s ease-out';
            setTimeout(() => heartIcon.style.animation = '', 400);
        } else {
            button.classList.remove('active');
            heartIcon.className = 'fa-regular fa-heart icon-heart';
        }
    }
}

/* --- Comments Toggle Drawer --- */
function toggleCommentsDrawer(postId) {
    const drawer = document.getElementById(`comments-drawer-${postId}`);
    if (drawer) {
        drawer.classList.toggle('hidden');
        if (!drawer.classList.contains('hidden')) {
            drawer.querySelector('input[type="text"]').focus();
        }
    }
}

/* --- Submit Comment Action --- */
async function submitComment(event, postId) {
    event.preventDefault();
    const form = event.target;
    const input = form.querySelector('input[name="content"]');
    const content = input.value.trim();

    if (!content) return;

    const url = `/api/post/${postId}/comment/`;
    const bodyData = `content=${encodeURIComponent(content)}`;
    
    const result = await makeRequest(url, bodyData);
    
    if (result) {
        // Build new comment item node
        const commentList = document.getElementById(`comments-list-${postId}`);
        const noCommentsMsg = document.getElementById(`no-comments-${postId}`);
        
        if (noCommentsMsg) {
            noCommentsMsg.remove();
        }

        const commentDiv = document.createElement('div');
        commentDiv.className = 'comment-item animate-fade-in';
        commentDiv.innerHTML = `
            <img src="${result.author_avatar_url}" alt="${result.author_username}" class="user-avatar-xs">
            <div class="comment-bubble">
                <div class="comment-meta">
                    <span class="comment-author">@${result.author_username}</span>
                    <span class="comment-time">${result.created_at}</span>
                </div>
                <p class="comment-text">${escapeHtml(result.content)}</p>
            </div>
        `;
        
        commentList.appendChild(commentDiv);
        commentList.scrollTop = commentList.scrollHeight; // Scroll to bottom
        
        // Clear input
        input.value = '';
        
        // Update comments count on both post buttons
        const commentCountSpan = document.getElementById(`comment-count-${postId}`);
        if (commentCountSpan) {
            commentCountSpan.textContent = parseInt(commentCountSpan.textContent || '0') + 1;
        }
    }
}

/* --- Submit Post Action --- */
async function submitPost(event) {
    event.preventDefault();
    const form = event.target;
    const formData = new FormData(form);
    
    const url = '/api/post/create/';
    const result = await makeRequest(url, formData, true);
    
    if (result) {
        // Render new post card at the top of the feed list
        const feeds = ['global-feed-container', 'following-feed-container'];
        
        feeds.forEach(feedId => {
            const feedContainer = document.getElementById(feedId);
            if (!feedContainer) return;
            
            // Remove empty placeholder if it exists
            const emptyState = feedContainer.querySelector('.empty-state');
            if (emptyState) {
                emptyState.remove();
            }

            const postCard = document.createElement('div');
            postCard.className = 'post-card glass-card animate-fade-in';
            postCard.id = `post-${result.id}`;
            
            let imageMarkup = '';
            if (result.image_url) {
                imageMarkup = `
                    <div class="post-media-container">
                        <img src="${result.image_url}" alt="Post attachment" class="post-media-img" onclick="openMediaModal(this.src)">
                    </div>
                `;
            }

            postCard.innerHTML = `
                <!-- Post Header -->
                <div class="post-card-header">
                    <a href="/profile/${result.author_username}/" class="author-link">
                        <img src="${result.author_avatar_url}" alt="${result.author_username}" class="user-avatar-md">
                        <div class="author-meta">
                            <span class="author-name">@${result.author_username}</span>
                            <span class="post-time">${result.created_at}</span>
                        </div>
                    </a>
                </div>

                <!-- Post Body -->
                <div class="post-card-body">
                    <p class="post-text-content">${escapeHtml(result.content).replace(/\n/g, '<br>')}</p>
                    ${imageMarkup}
                </div>

                <!-- Post Action Buttons -->
                <div class="post-card-footer">
                    <button class="btn-action btn-like" onclick="toggleLike(this, ${result.id})">
                        <i class="fa-regular fa-heart icon-heart"></i>
                        <span class="count">${result.likes_count}</span>
                    </button>
                    
                    <button class="btn-action btn-comment" onclick="toggleCommentsDrawer(${result.id})">
                        <i class="fa-regular fa-comment icon-comment"></i>
                        <span class="count" id="comment-count-${result.id}">${result.comments_count}</span>
                    </button>
                </div>

                <!-- Post Comments Drawer -->
                <div class="post-comments-drawer hidden" id="comments-drawer-${result.id}">
                    <hr class="divider">
                    <div class="comments-list" id="comments-list-${result.id}">
                        <p class="no-comments-placeholder" id="no-comments-${result.id}">No comments yet. Start the conversation!</p>
                    </div>
                    <form class="comment-composer-form" data-post-id="${result.id}" onsubmit="submitComment(event, ${result.id})">
                        <img src="${result.author_avatar_url}" alt="${result.author_username}" class="user-avatar-xs">
                        <input type="text" name="content" placeholder="Write a comment..." required autocomplete="off">
                        <button type="submit" class="btn-comment-submit"><i class="fa-solid fa-paper-plane"></i></button>
                    </form>
                </div>
            `;
            
            feedContainer.insertBefore(postCard, feedContainer.firstChild);
        });

        // Clean up post composer
        form.reset();
        clearImageUpload();
    }
}

/* --- Follow/Unfollow Toggle Logic --- */
async function toggleFollow(button) {
    const username = button.getAttribute('data-username');
    if (!username) return;

    const url = `/api/user/${username}/follow/`;
    const result = await makeRequest(url);
    
    if (result) {
        // Find all follow buttons targeting this user across the page and update them
        const followButtons = document.querySelectorAll(`.btn-follow-toggle[data-username="${username}"]`);
        
        followButtons.forEach(btn => {
            if (result.following) {
                btn.textContent = 'Following';
                btn.classList.add('following');
            } else {
                btn.textContent = 'Follow';
                btn.classList.remove('following');
            }
        });

        // Update follower count stats if we are on that profile page
        const profileFollowersSpan = document.getElementById('profile-followers-count');
        const activeProfileName = document.getElementById('profile-display-username');
        if (profileFollowersSpan && activeProfileName && activeProfileName.textContent.includes(username)) {
            profileFollowersSpan.textContent = result.followers_count;
        }

        // Update following count for current user
        const currentUserFollowingSpan = document.getElementById('current-user-following-count');
        if (currentUserFollowingSpan) {
            currentUserFollowingSpan.textContent = result.following_count;
        }

        // Remove from recommendations list if now following
        if (result.following) {
            const suggestionItem = document.getElementById(`suggestion-${username}`);
            if (suggestionItem) {
                suggestionItem.style.opacity = '0';
                suggestionItem.style.transform = 'translateX(-20px)';
                setTimeout(() => suggestionItem.remove(), 300);
            }
        }
    }
}

/* --- Profile Modal Controller Logic --- */
function openEditProfileModal() {
    const modal = document.getElementById('edit-profile-modal');
    if (modal) {
        modal.classList.remove('hidden');
    }
}

function closeEditProfileModal() {
    const modal = document.getElementById('edit-profile-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

function syncColorPicker(val) {
    const picker = document.getElementById('id_cover_color');
    if (picker && val.match(/^#[0-9A-F]{6}$/i)) {
        picker.value = val;
    }
}

// Sync hex input when color picker changes
document.addEventListener('DOMContentLoaded', () => {
    const picker = document.getElementById('id_cover_color');
    const hexInput = document.getElementById('id_cover_color_hex');
    if (picker && hexInput) {
        picker.addEventListener('input', (e) => {
            hexInput.value = e.target.value;
        });
    }
});

/* --- Submit Profile Edit Changes --- */
async function submitProfileEdit(event) {
    event.preventDefault();
    const form = event.target;
    const formData = new FormData(form);
    
    const url = '/api/profile/edit/';
    const result = await makeRequest(url, formData, true);
    
    if (result) {
        // Update DOM elements on the profile card instantly
        const bioEl = document.getElementById('profile-display-bio');
        const locEl = document.getElementById('profile-display-location');
        const webEl = document.getElementById('profile-display-website');
        const bannerEl = document.querySelector('.profile-cover');
        const avatarEl = document.getElementById('profile-avatar-img');

        if (bioEl) bioEl.textContent = result.bio || 'No bio yet.';
        
        if (locEl) {
            if (result.location) {
                locEl.innerHTML = `<i class="fa-solid fa-location-dot"></i> ${result.location}`;
            } else {
                locEl.innerHTML = '';
            }
        }
        
        if (webEl) {
            if (result.website) {
                webEl.innerHTML = `<i class="fa-solid fa-link"></i> <a href="${result.website}" target="_blank">${result.website}</a>`;
            } else {
                webEl.innerHTML = '';
            }
        }

        if (bannerEl) {
            bannerEl.style.background = result.cover_color;
        }

        if (avatarEl && result.avatar_url) {
            avatarEl.src = result.avatar_url;
            
            // Also update any header user avatars
            document.querySelectorAll('.user-avatar-sm, .user-avatar-xs').forEach(avatar => {
                // If it belongs to user, we can replace it (we can inspect alt tags if they hold the name)
                if (avatar.alt === result.username || avatar.classList.contains('user-avatar-sm') && !avatar.closest('.suggestion-item')) {
                    avatar.src = result.avatar_url;
                }
            });
        }

        // Close modal
        closeEditProfileModal();
    }
}

/* --- Composer Image Selector Helpers --- */
function previewPostImage(input) {
    const container = document.getElementById('post-image-preview-container');
    const preview = document.getElementById('post-image-preview');
    
    if (input.files && input.files[0] && container && preview) {
        const reader = new FileReader();
        
        reader.onload = function(e) {
            preview.src = e.target.result;
            container.classList.remove('hidden');
        };
        
        reader.readAsDataURL(input.files[0]);
    }
}

function clearImageUpload() {
    const container = document.getElementById('post-image-preview-container');
    const preview = document.getElementById('post-image-preview');
    const input = document.getElementById('post-image-input');
    
    if (input) input.value = '';
    if (preview) preview.src = '#';
    if (container) container.classList.add('hidden');
}

/* --- Image modal preview popup helper --- */
function openMediaModal(src) {
    // Create an inline transient photo viewer modal
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay animate-fade-in';
    overlay.style.zIndex = '9999';
    overlay.onclick = function() { overlay.remove(); };
    
    const wrapper = document.createElement('div');
    wrapper.style.maxWidth = '90%';
    wrapper.style.maxHeight = '90%';
    
    const img = document.createElement('img');
    img.src = src;
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'contain';
    img.style.borderRadius = '16px';
    img.style.boxShadow = '0 10px 40px rgba(0,0,0,0.8)';
    
    wrapper.appendChild(img);
    overlay.appendChild(wrapper);
    document.body.appendChild(overlay);
}

/* --- XSS Escape Helper --- */
function escapeHtml(text) {
    if (!text) return '';
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
