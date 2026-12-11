from django.db import models
from django.conf import settings
from django.core.validators import MinValueValidator
from accounts.models import EmployeeProfile


class AttendanceSettings(models.Model):
    """Singleton model for attendance calculation thresholds."""
    half_day_min_hours = models.DecimalField(
        max_digits=4, decimal_places=2, default=5.00,
        validators=[MinValueValidator(0)]
    )
    full_day_min_hours = models.DecimalField(
        max_digits=4, decimal_places=2, default=9.00,
        validators=[MinValueValidator(0)]
    )
    grace_period_mins = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Attendance Settings'
        verbose_name_plural = 'Attendance Settings'

    def __str__(self):
        return f'Settings: Full={self.full_day_min_hours}h, Half={self.half_day_min_hours}h'

    @classmethod
    def get_settings(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class Attendance(models.Model):
    STATUS_PRESENT = 'PRESENT'
    STATUS_HALF_DAY = 'HALF_DAY'
    STATUS_LEAVE = 'LEAVE'
    STATUS_PENDING = 'PENDING'
    STATUS_ABSENT = 'ABSENT'
    STATUS_WEEK_OFF = 'WEEK_OFF'
    STATUS_HOLIDAY = 'HOLIDAY'

    STATUS_CHOICES = [
        (STATUS_PRESENT, 'Present'),
        (STATUS_HALF_DAY, 'Half Day'),
        (STATUS_LEAVE, 'Leave'),
        (STATUS_PENDING, 'Pending'),
        (STATUS_ABSENT, 'Absent'),
        (STATUS_WEEK_OFF, 'Week Off'),
        (STATUS_HOLIDAY, 'Holiday'),
    ]

    employee = models.ForeignKey(
        EmployeeProfile, on_delete=models.CASCADE, related_name='attendances'
    )
    date = models.DateField(db_index=True)
    check_in = models.DateTimeField(null=True, blank=True)
    check_in_latitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    check_in_longitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    check_in_accuracy_m = models.FloatField(null=True, blank=True)
    check_in_address = models.TextField(blank=True, default='')
    check_out = models.DateTimeField(null=True, blank=True)
    check_out_latitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    check_out_longitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    check_out_accuracy_m = models.FloatField(null=True, blank=True)
    check_out_address = models.TextField(blank=True, default='')
    working_hours = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True
    )
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_PENDING)
    is_manual = models.BooleanField(default=False)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Attendance'
        verbose_name_plural = 'Attendance Records'
        unique_together = ('employee', 'date')
        ordering = ['-date']
        indexes = [
            models.Index(fields=['employee', 'date']),
            models.Index(fields=['date', 'status']),
        ]

    def __str__(self):
        return f"{self.employee.employee_id} | {self.date} | {self.status}"

    def calculate_working_hours(self):
        if self.check_in and self.check_out:
            delta = self.check_out - self.check_in
            return round(delta.total_seconds() / 3600, 2)
        return None

    def calculate_status(self):
        """Determine status based on working hours using AttendanceSettings."""
        if self.check_in and not self.check_out:
            return self.STATUS_PENDING

        hours = self.calculate_working_hours()
        if hours is None:
            return self.STATUS_ABSENT

        settings = AttendanceSettings.get_settings()
        if hours >= float(settings.full_day_min_hours):
            return self.STATUS_PRESENT
        elif hours >= float(settings.half_day_min_hours):
            return self.STATUS_HALF_DAY
        else:
            return self.STATUS_LEAVE


class AttendanceCorrectionLog(models.Model):
    attendance = models.ForeignKey(
        Attendance, on_delete=models.CASCADE, related_name='correction_logs'
    )
    corrected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True
    )
    old_check_in = models.DateTimeField(null=True, blank=True)
    old_check_out = models.DateTimeField(null=True, blank=True)
    new_check_in = models.DateTimeField(null=True, blank=True)
    new_check_out = models.DateTimeField(null=True, blank=True)
    old_status = models.CharField(max_length=20, blank=True)
    new_status = models.CharField(max_length=20, blank=True)
    reason = models.TextField(blank=True)
    corrected_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Correction Log'
        verbose_name_plural = 'Correction Logs'
        ordering = ['-corrected_at']

    def __str__(self):
        return f"Correction: {self.attendance} by {self.corrected_by}"
