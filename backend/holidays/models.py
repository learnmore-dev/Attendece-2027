from django.db import models
from django.core.validators import MinValueValidator

from accounts.models import EmployeeProfile


class Holiday(models.Model):
    CATEGORY_MANDATORY = 'MANDATORY'
    CATEGORY_OPTIONAL = 'OPTIONAL'

    CATEGORY_CHOICES = [
        (CATEGORY_MANDATORY, 'Mandatory'),
        (CATEGORY_OPTIONAL, 'Optional'),
    ]

    name = models.CharField(max_length=200)
    date = models.DateField(db_index=True, unique=True)
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, default=CATEGORY_MANDATORY)
    description = models.TextField(blank=True)
    optional_entitlement = models.PositiveSmallIntegerField(
        default=1,
        validators=[MinValueValidator(0)],
        help_text='How many optional holidays an employee may pick per year (optional category).',
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Holiday'
        verbose_name_plural = 'Holidays'
        ordering = ['date']

    def __str__(self):
        return f'{self.date} — {self.name} ({self.category})'


class OptionalHolidaySelection(models.Model):
    employee = models.ForeignKey(
        EmployeeProfile, on_delete=models.CASCADE, related_name='optional_holiday_selections'
    )
    holiday = models.ForeignKey(
        Holiday, on_delete=models.CASCADE, related_name='selections',
        limit_choices_to={'category': Holiday.CATEGORY_OPTIONAL},
    )
    selected_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Optional Holiday Selection'
        verbose_name_plural = 'Optional Holiday Selections'
        unique_together = ('employee', 'holiday')

    def __str__(self):
        return f'{self.employee.employee_id} → {self.holiday.name}'