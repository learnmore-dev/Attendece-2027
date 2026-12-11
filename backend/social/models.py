from django.db import models

from accounts.models import EmployeeProfile


class SocialEngagement(models.Model):
    """Self-reported like/follow on a company social link (per day, IST)."""

    ACTION_LIKED = 'LIKED'
    ACTION_CHOICES = [(ACTION_LIKED, 'Liked / followed')]

    employee = models.ForeignKey(
        EmployeeProfile, on_delete=models.CASCADE, related_name='social_engagements'
    )
    platform_id = models.CharField(max_length=32, db_index=True)
    engagement_date = models.DateField(db_index=True)
    action = models.CharField(max_length=16, choices=ACTION_CHOICES, default=ACTION_LIKED)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-engagement_date', '-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['employee', 'platform_id', 'engagement_date'],
                name='uniq_social_engagement_per_day',
            ),
        ]
        verbose_name = 'Social engagement'
        verbose_name_plural = 'Social engagements'

    def __str__(self):
        return f'{self.employee.employee_id} · {self.platform_id} · {self.engagement_date}'