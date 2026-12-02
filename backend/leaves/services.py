"""
Leave balance management service.
Uses transaction.atomic() to prevent double deductions.
"""
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from attendance.models import Attendance
from .models import LeaveBalance, LeaveApplication, LeaveTransaction, LeaveType


def get_or_create_balance(employee, leave_type_code, year, month=None):
    leave_type = LeaveType.objects.get(code=leave_type_code)
    defaults_map = {
        'WEEK_OFF': Decimal('4.0'),
        'CL': Decimal('1.0'),
        'LOP': Decimal('0.0'),
        'OPTIONAL_HOLIDAY': Decimal('0.0'),
    }
    allocated = defaults_map.get(leave_type_code, Decimal('0.0'))
    balance, _ = LeaveBalance.objects.get_or_create(
        employee=employee,
        leave_type=leave_type,
        year=year,
        month=month,
        defaults={'allocated': allocated, 'consumed': Decimal('0.0')},
    )
    return balance


def _daterange(start, end):
    day = start
    while day <= end:
        yield day
        day += timedelta(days=1)


def _week_off_days_in_month(employee, year, month, exclude_id=None):
    qs = LeaveApplication.objects.filter(
        employee=employee,
        leave_type__code='WEEK_OFF',
        status__in=[LeaveApplication.STATUS_PENDING, LeaveApplication.STATUS_APPROVED],
        start_date__year=year,
        start_date__month=month,
    )
    if exclude_id:
        qs = qs.exclude(pk=exclude_id)
    total = qs.aggregate(s=Sum('days'))['s'] or Decimal('0')
    return total


@transaction.atomic
def sync_leave_to_attendance(application):
    """Reflect approved leave on attendance without overwriting real check-ins."""
    status_map = {
        'WEEK_OFF': Attendance.STATUS_WEEK_OFF,
        'CL': Attendance.STATUS_LEAVE,
        'LOP': Attendance.STATUS_LEAVE,
    }
    st = status_map.get(application.leave_type.code, Attendance.STATUS_LEAVE)
    for day in _daterange(application.start_date, application.end_date):
        record, _ = Attendance.objects.get_or_create(
            employee=application.employee,
            date=day,
            defaults={'status': st},
        )
        if record.check_in and not record.is_manual:
            continue
        record.status = st
        record.notes = (record.notes or '')[:200]
        record.save()


@transaction.atomic
def apply_leave(employee, leave_type_id, start_date, end_date, reason):
    leave_type = LeaveType.objects.get(pk=leave_type_id)
    days = Decimal(str((end_date - start_date).days + 1))

    overlap = LeaveApplication.objects.filter(
        employee=employee,
        status__in=[LeaveApplication.STATUS_PENDING, LeaveApplication.STATUS_APPROVED],
        start_date__lte=end_date,
        end_date__gte=start_date,
    ).exists()
    if overlap:
        return None, 'Overlapping leave application already exists for this period.'

    if leave_type.code == 'WEEK_OFF':
        month_days = _week_off_days_in_month(employee, start_date.year, start_date.month)
        if month_days + days > 4:
            return None, 'Maximum 4 week-off days allowed per calendar month.'

    if leave_type.code == 'CL':
        balance = get_or_create_balance(
            employee, 'CL', start_date.year, start_date.month
        )
        if balance.balance < days and balance.balance <= 0:
            return None, 'Casual leave balance is zero for this month.'

    application = LeaveApplication.objects.create(
        employee=employee,
        leave_type=leave_type,
        start_date=start_date,
        end_date=end_date,
        days=days,
        reason=reason,
        status=LeaveApplication.STATUS_PENDING,
    )
    return application, None


@transaction.atomic
def approve_leave(application, admin_user, comment=''):
    if application.status != LeaveApplication.STATUS_PENDING:
        return False, f'Cannot approve. Application is already {application.status}.'

    employee = application.employee
    year = application.start_date.year
    month = application.start_date.month
    code = application.leave_type.code

    if code == 'WEEK_OFF':
        month_days = _week_off_days_in_month(employee, year, month, exclude_id=application.pk)
        if month_days + application.days > 4:
            return False, 'Approving would exceed monthly week-off limit (4 days).'

    balance_month = month if code in ('WEEK_OFF', 'CL') else None
    if code not in ('LOP', 'OPTIONAL_HOLIDAY'):
        balance = get_or_create_balance(employee, code, year, balance_month)
        available = balance.balance
        if available < application.days:
            if code == 'CL':
                cl_deduct = available
                lop_deduct = application.days - available
            else:
                return False, 'Insufficient leave balance for approval.'
        else:
            cl_deduct = application.days
            lop_deduct = Decimal('0.0')
    else:
        cl_deduct = Decimal('0.0')
        lop_deduct = application.days if code == 'LOP' else Decimal('0.0')

    if cl_deduct > 0:
        balance = get_or_create_balance(employee, code, year, balance_month)
        balance.consumed += cl_deduct
        balance.save()
        LeaveTransaction.objects.create(
            employee=employee,
            leave_type=application.leave_type,
            application=application,
            transaction_type=LeaveTransaction.TYPE_DEBIT,
            amount=cl_deduct,
            balance_after=balance.balance,
            description=f'Leave approved: {application.start_date} to {application.end_date}',
            created_by=admin_user,
        )

    if lop_deduct > 0:
        lop_type = LeaveType.objects.filter(code='LOP').first()
        if lop_type:
            lop_balance = get_or_create_balance(employee, 'LOP', year)
            lop_balance.consumed += lop_deduct
            lop_balance.save()
            LeaveTransaction.objects.create(
                employee=employee,
                leave_type=lop_type,
                application=application,
                transaction_type=LeaveTransaction.TYPE_DEBIT,
                amount=lop_deduct,
                balance_after=lop_balance.balance,
                description='LOP for insufficient casual leave balance',
                created_by=admin_user,
            )

    application.status = LeaveApplication.STATUS_APPROVED
    application.reviewed_by = admin_user
    application.reviewed_on = timezone.now()
    application.admin_comment = comment
    application.save()
    sync_leave_to_attendance(application)
    return True, 'Leave approved successfully'


@transaction.atomic
def reject_leave(application, admin_user, comment=''):
    if application.status != LeaveApplication.STATUS_PENDING:
        return False, f'Cannot reject. Application is already {application.status}.'
    application.status = LeaveApplication.STATUS_REJECTED
    application.reviewed_by = admin_user
    application.reviewed_on = timezone.now()
    application.admin_comment = comment
    application.save()
    return True, 'Leave rejected'


@transaction.atomic
def cancel_leave(application, admin_user, comment=''):
    if application.status not in (
        LeaveApplication.STATUS_PENDING,
        LeaveApplication.STATUS_APPROVED,
    ):
        return False, 'Cannot cancel this application.'

    if application.status == LeaveApplication.STATUS_APPROVED:
        # Restore balance for debited amount
        for tx in application.transactions.filter(transaction_type=LeaveTransaction.TYPE_DEBIT):
            bal = LeaveBalance.objects.filter(
                employee=application.employee,
                leave_type=tx.leave_type,
                year=application.start_date.year,
            ).first()
            if bal:
                bal.consumed = max(Decimal('0'), bal.consumed - tx.amount)
                bal.save()
            LeaveTransaction.objects.create(
                employee=application.employee,
                leave_type=tx.leave_type,
                application=application,
                transaction_type=LeaveTransaction.TYPE_CREDIT,
                amount=tx.amount,
                balance_after=bal.balance if bal else Decimal('0'),
                description='Leave cancelled — balance restored',
                created_by=admin_user,
            )

    application.status = LeaveApplication.STATUS_CANCELLED
    application.admin_comment = comment
    application.save()
    return True, 'Leave cancelled'


def credit_monthly_leaves(employee, year, month):
    get_or_create_balance(employee, 'WEEK_OFF', year, month)
    get_or_create_balance(employee, 'CL', year, month)