"""Platform ids must match mobile/constants/socialLinks.js `id` fields."""

SOCIAL_PLATFORMS = [
    {'id': 'website', 'label': 'Website'},
    {'id': 'facebook', 'label': 'Facebook'},
    {'id': 'linkedin', 'label': 'LinkedIn'},
    {'id': 'instagram', 'label': 'Instagram'},
    {'id': 'youtube', 'label': 'YouTube'},
    {'id': 'twitter', 'label': 'X (Twitter)'},
]

VALID_PLATFORM_IDS = frozenset(p['id'] for p in SOCIAL_PLATFORMS)