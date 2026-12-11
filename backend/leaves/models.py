from django.db import models
from django.conf import settings
from accounts.models import EmployeeProfile


class LeaveType(models.Model):
    """
    Leave types with their rules.
    Codes:
        CL               - Casual Leave    : 1/month, carry forward if unused
        WEEK_OFF         - Week Off        : 4/month added, max 52/year
        MANDATORY_HOLIDAY- Mandatory Holi. : 5 total/year (admin creates list)
        OPTIONAL_HOLIDAY - Optional Holi.  : 5 total/year (employee picks from list)
        LOP              - Loss of Pay     : No balance, tracks unpaid leave
    """
    name = models.CharField(max_length=50)
    code = models.CharField(max_length=30, unique=True)
    is_paid = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    employee_can_apply = models.BooleanField(default=True)
    applicable_to_intern = models.BooleanField(
        default=True,
        help_text='Interns can see and apply when employee_can_apply is on.',
    )
    applicable_to_full_time = models.BooleanField(
        default=True,
        help_text='Full-time staff can see and apply when employee_can_apply is on.',
    )
    description = models.TextField(blank=True)

    class Meta:
        verbose_name = 'Leave Type'
        verbose_name_plural = 'Leave Types'

    def __str__(self):
        return f"{self.name} ({self.code})"


class LeaveBalance(models.Model):
    """
    Tracks leave balance per employee, per leave type, per year.
    - CL      : year-level (month=None), allocated grows by 1 each month (carry forward)
    - WEEK_OFF: year-level (month=None), allocated grows by 4 each month, max 52/year
    - MANDATORY_HOLIDAY / OPTIONAL_HOLIDAY: year-level, fixed allocation (5 each)
    - LOP     : not tracked here (always available)
    """
    employee = models.ForeignKey(
        EmployeeProfile, on_delete=models.CASCADE, related_name='leave_balances'
    )
    leave_type = models.ForeignKey(
        LeaveType, on_delete=models.CASCADE, related_name='balances'
    )
    year = models.IntegerField()
    allocated = models.DecimalField(max_digits=5, decimal_places=1, default=0)
    consumed = models.DecimalField(max_digits=5, decimal_places=1, default=0)
    # When True, yearly auto top-up (52 WO / 12 CL) will not override admin allocation.
    pool_locked = models.BooleanField(default=False)

    class Meta:
        verbose_name = 'Leave Balance'
        verbose_name_plural = 'Leave Balances'
        unique_together = ('employee', 'leave_type', 'year')

    def __str__(self):
        return f"{self.employee.employee_id} | {self.leave_type.code} | {self.year} | bal={self.balance}"

    @property
    def balance(self):
        return max(self.allocated - self.consumed, 0)


class LeaveApplication(models.Model):
    STATUS_PENDING = 'PENDING'
    STATUS_APPROVED = 'APPROVED'
    STATUS_REJECTED = 'REJECTED'
    STATUS_CANCELLED = 'CANCELLED'

    STATUS_CHOICES = [
        (STATUS_PENDING, 'Pending'),
        (STATUS_APPROVED, 'Approved'),
        (STATUS_REJECTED, 'Rejected'),
        (STATUS_CANCELLED, 'Cancelled'),
    ]

    employee = models.ForeignKey(
        EmployeeProfile, on_delete=models.CASCADE, related_name='leave_applications'
    )
    leave_type = models.ForeignKey(
        LeaveType, on_delete=models.PROTECT, related_name='applications'
    )
    start_date = models.DateField()
    end_date = models.DateField()
    days = models.DecimalField(max_digits=4, decimal_places=1)
    reason = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_PENDING)
    applied_on = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='reviewed_leaves'
    )
    reviewed_on = models.DateTimeField(null=True, blank=True)
    admin_comment = models.TextField(blank=True)
    # For holiday-linked applications
    holiday = models.ForeignKey(
        'holidays.Holiday',
        on_delete=models.PROTECT,
        null=True, blank=True,
        related_name='leave_applications',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Leave Application'
        verbose_name_plural = 'Leave Applications'
        ordering = ['-applied_on']

    def __str__(self):
        return f"{self.employee.employee_id} | {self.leave_type.code} | {self.start_date} | {self.status}"


class LeaveTransaction(models.Model):
    """Audit trail for every balance change."""
    TYPE_CREDIT = 'CREDIT'
    TYPE_DEBIT = 'DEBIT'

    TYPE_CHOICES = [
        (TYPE_CREDIT, 'Credit'),
        (TYPE_DEBIT, 'Debit'),
    ]

    employee = models.ForeignKey(
        EmployeeProfile, on_delete=models.CASCADE, related_name='leave_transactions'
    )
    leave_type = models.ForeignKey(
        LeaveType, on_delete=models.PROTECT, related_name='transactions'
    )
    application = models.ForeignKey(
        LeaveApplication, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='transactions'
    )
    transaction_type = models.CharField(max_length=20, choices=TYPE_CHOICES)
    amount = models.DecimalField(max_digits=5, decimal_places=1)
    balance_before = models.DecimalField(max_digits=5, decimal_places=1)
    balance_after = models.DecimalField(max_digits=5, decimal_places=1)
    description = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Leave Transaction'
        verbose_name_plural = 'Leave Transactions'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.employee.employee_id} | {self.leave_type.code} | {self.transaction_type} {self.amount}"
