"""
Leave management service — balances, apply/approve rules, and admin adjust.
"""
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from attendance.models import Attendance
from .models import LeaveBalance, LeaveApplication, LeaveTransaction, LeaveType

# ─── Constants ────────────────────────────────────────────────────────────────
CL_PER_MONTH = Decimal('1.0')       # CL credited per month
WEEK_OFF_PER_MONTH = Decimal('4.0') # Week offs credited per month
WEEK_OFF_ANNUAL_CAP = Decimal('52.0')
MANDATORY_HOLIDAY_ANNUAL = Decimal('5.0')
OPTIONAL_HOLIDAY_ANNUAL = Decimal('5.0')

WEEK_OFF_MAX_PER_MONTH = Decimal('4.0')  # max week offs allowed in one calendar month
CL_MAX_PER_MONTH = Decimal('1.0')        # max CL in one calendar month


def _annual_entitlement(leave_type_code, year):
    """Fixed yearly pool per type (52 / 12 / 5 / 5 — cannot exceed cap)."""
    code = (leave_type_code or '').upper()
    if code == 'CL':
        return CL_PER_MONTH * Decimal('12')
    if code == 'WEEK_OFF':
        return WEEK_OFF_ANNUAL_CAP
    if code == 'OPTIONAL_HOLIDAY':
        return OPTIONAL_HOLIDAY_ANNUAL
    if code == 'MANDATORY_HOLIDAY':
        from holidays.models import Holiday

        n = Holiday.objects.filter(
            category=Holiday.CATEGORY_MANDATORY,
            date__year=year,
            is_active=True,
        ).count()
        if n > 0:
            return min(Decimal(str(n)), MANDATORY_HOLIDAY_ANNUAL)
        return MANDATORY_HOLIDAY_ANNUAL
    return Decimal('0')


# ─── Balance helpers ──────────────────────────────────────────────────────────

def get_or_create_balance(employee, leave_type_code, year):
    """
    Get balance record for employee+leave_type+year.
    Creates with correct initial allocation if missing.
    """
    lt = LeaveType.objects.get(code=leave_type_code)
    balance, created = LeaveBalance.objects.get_or_create(
        employee=employee,
        leave_type=lt,
        year=year,
        defaults={'allocated': Decimal('0.0'), 'consumed': Decimal('0.0')},
    )
    return balance


def _record_transaction(employee, leave_type, application, tx_type, amount,
                        balance_before, balance_after, description, created_by):
    LeaveTransaction.objects.create(
        employee=employee,
        leave_type=leave_type,
        application=application,
        transaction_type=tx_type,
        amount=amount,
        balance_before=balance_before,
        balance_after=balance_after,
        description=description,
        created_by=created_by,
    )


def _used_in_month(employee, leave_type_code, year, month):
    """Active (pending+approved) days used in a specific month."""
    lt = LeaveType.objects.filter(code=leave_type_code).first()
    if not lt:
        return Decimal('0')
    result = LeaveApplication.objects.filter(
        employee=employee,
        leave_type=lt,
        status__in=[LeaveApplication.STATUS_PENDING, LeaveApplication.STATUS_APPROVED],
        start_date__year=year,
        start_date__month=month,
    ).aggregate(s=Sum('days'))['s']
    return result or Decimal('0')


def _used_in_year(employee, leave_type_code, year):
    """Active (pending+approved) days used in a specific year."""
    lt = LeaveType.objects.filter(code=leave_type_code).first()
    if not lt:
        return Decimal('0')
    result = LeaveApplication.objects.filter(
        employee=employee,
        leave_type=lt,
        status__in=[LeaveApplication.STATUS_PENDING, LeaveApplication.STATUS_APPROVED],
        start_date__year=year,
    ).aggregate(s=Sum('days'))['s']
    return result or Decimal('0')


def _pending_days_year(employee, leave_type_code, year):
    lt = LeaveType.objects.filter(code=leave_type_code).first()
    if not lt:
        return Decimal('0')
    result = LeaveApplication.objects.filter(
        employee=employee,
        leave_type=lt,
        status=LeaveApplication.STATUS_PENDING,
        start_date__year=year,
    ).aggregate(s=Sum('days'))['s']
    return result or Decimal('0')


def _holiday_slots_used(employee, code, year):
    """Pending + approved mandatory/optional picks (by holiday calendar year)."""
    return LeaveApplication.objects.filter(
        employee=employee,
        leave_type__code=code,
        status__in=[LeaveApplication.STATUS_PENDING, LeaveApplication.STATUS_APPROVED],
        holiday__date__year=year,
    ).count()


def _display_remaining(allocated, consumed, pending_reserve):
    remaining = max(Decimal(str(allocated)) - Decimal(str(consumed)) - Decimal(str(pending_reserve)), Decimal('0'))
    alloc = Decimal(str(allocated))
    return float(remaining), f'{int(remaining)}/{int(alloc)}'


# ─── Monthly credit (called when employee is created or month changes) ────────

@transaction.atomic
def credit_cl_for_month(employee, year, month):
    """
    CL year pool = 12 days on day 1 (shown as 12/12).
    Still max 1 application per calendar month on apply/approve.
    """
    lt = LeaveType.objects.filter(code='CL', is_active=True).first()
    if not lt:
        return

    balance, _ = LeaveBalance.objects.get_or_create(
        employee=employee,
        leave_type=lt,
        year=year,
        defaults={'allocated': Decimal('0.0'), 'consumed': Decimal('0.0')},
    )
    entitlement = _annual_entitlement('CL', year)
    if balance.pool_locked:
        if balance.allocated != entitlement:
            balance.allocated = entitlement
            balance.save(update_fields=['allocated'])
        return
    if balance.allocated != entitlement:
        balance.allocated = entitlement
        balance.save(update_fields=['allocated'])


@transaction.atomic
def credit_week_off_for_month(employee, year, month):
    """
    Week off year pool = 52 on day 1 (shown as 52/52).
    Still max 4 days per calendar month on apply/approve.
    """
    lt = LeaveType.objects.filter(code='WEEK_OFF', is_active=True).first()
    if not lt:
        return

    balance, _ = LeaveBalance.objects.get_or_create(
        employee=employee,
        leave_type=lt,
        year=year,
        defaults={'allocated': Decimal('0.0'), 'consumed': Decimal('0.0')},
    )
    entitlement = _annual_entitlement('WEEK_OFF', year)
    if balance.pool_locked:
        if balance.allocated != entitlement:
            balance.allocated = entitlement
            balance.save(update_fields=['allocated'])
        return
    if balance.allocated != entitlement:
        balance.allocated = entitlement
        balance.save(update_fields=['allocated'])


def _pending_reserve(employee, leave_type_code, year):
    """Days/slots reserved by pending applications (same rules as dashboard)."""
    code = leave_type_code.upper()
    if code in ('MANDATORY_HOLIDAY', 'OPTIONAL_HOLIDAY'):
        return Decimal(str(LeaveApplication.objects.filter(
            employee=employee,
            leave_type__code=code,
            status=LeaveApplication.STATUS_PENDING,
            holiday__date__year=year,
        ).count()))
    return _pending_days_year(employee, code, year)


@transaction.atomic
def admin_set_leave_balance(
    employee, leave_type_code, year, allocated=None, consumed=None, available=None
):
    """
    Admin manual balance change. Locks pool so auto credit does not undo allocation.
    Prefer `available`: set remaining balance shown in UI.
    """
    code = (leave_type_code or '').strip().upper()
    allowed = {'CL', 'WEEK_OFF', 'MANDATORY_HOLIDAY', 'OPTIONAL_HOLIDAY'}
    if code not in allowed:
        return None, f'Adjust allowed only for: {", ".join(sorted(allowed))}'

    lt = LeaveType.objects.filter(code=code, is_active=True).first()
    if not lt:
        return None, 'Leave type not found.'

    # Load balance row only — do not run full sync (WO/CL sync was undoing admin adjust).
    if code in ('MANDATORY_HOLIDAY', 'OPTIONAL_HOLIDAY'):
        ensure_holiday_balance(employee, year)
    balance = get_or_create_balance(employee, code, year)

    if available is not None:
        available = Decimal(str(available))
        if available < 0:
            return None, 'Available cannot be negative.'
        entitlement = _annual_entitlement(code, year)
        pending = _pending_reserve(employee, code, year)
        max_available = entitlement - pending
        if available > max_available:
            return None, (
                f'Yearly total is fixed at {int(entitlement)}. '
                f'Maximum available you can set for this employee is {int(max_available)}'
                f'{f" ({int(pending)} pending)" if pending else ""}.'
            )
        balance.allocated = entitlement
        balance.consumed = max(Decimal('0'), entitlement - pending - available)
        balance.pool_locked = True
    else:
        if allocated is not None:
            allocated = Decimal(str(allocated))
            if allocated < 0:
                return None, 'Allocated cannot be negative.'
            balance.allocated = allocated
            balance.pool_locked = True

        if consumed is not None:
            consumed = Decimal(str(consumed))
            if consumed < 0:
                return None, 'Consumed cannot be negative.'
            if consumed > balance.allocated:
                return None, 'Consumed cannot exceed allocated.'
            balance.consumed = consumed
            balance.pool_locked = True

        if allocated is None and consumed is None:
            return None, 'Send available, allocated, and/or consumed to update.'

    balance.save()
    return balance, None


@transaction.atomic
def ensure_holiday_balance(employee, year):
    """
    Ensure mandatory and optional holiday balances exist for the year.
    Allocated = total holidays in admin calendar (or fallback constants).
    """
    from holidays.models import Holiday

    # Mandatory: count of admin-created mandatory holidays for the year
    mandatory_lt = LeaveType.objects.filter(code='MANDATORY_HOLIDAY', is_active=True).first()
    if mandatory_lt:
        allocated = _annual_entitlement('MANDATORY_HOLIDAY', year)
        balance, created = LeaveBalance.objects.get_or_create(
            employee=employee,
            leave_type=mandatory_lt,
            year=year,
            defaults={'allocated': allocated, 'consumed': Decimal('0.0')},
        )
        if balance.allocated != allocated:
            balance.allocated = allocated
            balance.save(update_fields=['allocated'])

    optional_lt = LeaveType.objects.filter(code='OPTIONAL_HOLIDAY', is_active=True).first()
    if optional_lt:
        opt_alloc = _annual_entitlement('OPTIONAL_HOLIDAY', year)
        balance, _ = LeaveBalance.objects.get_or_create(
            employee=employee,
            leave_type=optional_lt,
            year=year,
            defaults={'allocated': opt_alloc, 'consumed': Decimal('0.0')},
        )
        if balance.allocated != opt_alloc:
            balance.allocated = opt_alloc
            balance.save(update_fields=['allocated'])


@transaction.atomic
def sync_all_balances_for_employee(employee, year=None, month=None):
    """
    Sync all leave balances for an employee up to current month.
    Call on employee creation and at start of each month.
    """
    today = timezone.localdate()
    year = year or today.year
    month = month or today.month

    credit_cl_for_month(employee, year, month)
    credit_week_off_for_month(employee, year, month)
    ensure_holiday_balance(employee, year)


# ─── Balance summary (for dashboard display) ─────────────────────────────────

def get_leave_summary(employee, year=None, month=None):
    """
    Returns clean balance summary for the employee dashboard.
    Always syncs before returning.
    """
    today = timezone.localdate()
    year = year or today.year
    month = month or today.month

    # Sync first
    sync_all_balances_for_employee(employee, year, month)

    def _get_bal(code, bal_year=None):
        bal_year = bal_year if bal_year is not None else year
        try:
            lt = LeaveType.objects.get(code=code, is_active=True)
            bal = LeaveBalance.objects.get(employee=employee, leave_type=lt, year=bal_year)
            return bal
        except (LeaveType.DoesNotExist, LeaveBalance.DoesNotExist):
            return None

    # CL
    cl_bal = _get_bal('CL')
    cl_month_used = _used_in_month(employee, 'CL', year, month)
    cl_month_available = max(CL_MAX_PER_MONTH - cl_month_used, Decimal('0'))

    # Week Off
    wo_bal = _get_bal('WEEK_OFF')
    wo_month_used = _used_in_month(employee, 'WEEK_OFF', year, month)
    wo_month_available = max(WEEK_OFF_MAX_PER_MONTH - wo_month_used, Decimal('0'))

    mand_bal = _get_bal('MANDATORY_HOLIDAY')
    opt_bal = _get_bal('OPTIONAL_HOLIDAY')
    lop_bal = _get_bal('LOP')

    cl_pending = _pending_days_year(employee, 'CL', year)
    wo_pending = _pending_days_year(employee, 'WEEK_OFF', year)
    cl_ent = float(_annual_entitlement('CL', year))
    wo_ent = float(_annual_entitlement('WEEK_OFF', year))
    cl_avail, cl_display = _display_remaining(
        cl_ent, float(cl_bal.consumed) if cl_bal else 0, cl_pending
    )
    wo_avail, wo_display = _display_remaining(
        wo_ent, float(wo_bal.consumed) if wo_bal else 0, wo_pending
    )

    from holidays.models import Holiday

    mand_ent = float(_annual_entitlement('MANDATORY_HOLIDAY', year))
    mand_calendar_count = Holiday.objects.filter(
        category=Holiday.CATEGORY_MANDATORY,
        date__year=year,
        is_active=True,
    ).count()
    mand_pending = LeaveApplication.objects.filter(
        employee=employee,
        leave_type__code='MANDATORY_HOLIDAY',
        status=LeaveApplication.STATUS_PENDING,
        holiday__date__year=year,
    ).count()
    mand_avail, mand_display = _display_remaining(
        mand_ent, float(mand_bal.consumed) if mand_bal else 0, mand_pending
    )

    opt_ent = float(_annual_entitlement('OPTIONAL_HOLIDAY', year))
    opt_slots = _holiday_slots_used(employee, 'OPTIONAL_HOLIDAY', year)
    opt_pending = LeaveApplication.objects.filter(
        employee=employee,
        leave_type__code='OPTIONAL_HOLIDAY',
        status=LeaveApplication.STATUS_PENDING,
        holiday__date__year=year,
    ).count()
    opt_avail, opt_display = _display_remaining(
        opt_ent, float(opt_bal.consumed) if opt_bal else 0, opt_pending
    )

    lop_pending = float(_pending_days_year(employee, 'LOP', year))
    lop_taken = float(lop_bal.consumed) if lop_bal else 0.0
    if lop_taken == 0:
        # Fallback: approved applications (e.g. if balance row missing)
        from django.db.models import Sum
        agg = LeaveApplication.objects.filter(
            employee=employee,
            leave_type__code='LOP',
            status=LeaveApplication.STATUS_APPROVED,
            start_date__year=year,
        ).aggregate(s=Sum('days'))['s']
        lop_taken = float(agg or 0)

    from django.conf import settings

    extra_years = (year + 1,) if getattr(settings, 'LEAVE_INCLUDE_NEXT_CALENDAR_YEAR', False) else ()
    optional_by_year = {}
    for y in (year, *extra_years):
        sync_all_balances_for_employee(employee, y, month)
        ob = _get_bal('OPTIONAL_HOLIDAY', y)
        oa = float(_annual_entitlement('OPTIONAL_HOLIDAY', y))
        op = LeaveApplication.objects.filter(
            employee=employee,
            leave_type__code='OPTIONAL_HOLIDAY',
            status=LeaveApplication.STATUS_PENDING,
            holiday__date__year=y,
        ).count()
        orem, odisp = _display_remaining(oa, float(ob.consumed) if ob else 0, op)
        optional_by_year[str(y)] = {
            'available': int(orem),
            'entitlement': int(oa),
            'display': odisp,
            'used': _holiday_slots_used(employee, 'OPTIONAL_HOLIDAY', y),
            'pending': op,
        }

    return {
        'year': year,
        'month': month,
        'casual_leave': {
            'entitlement': cl_ent,
            'allocated': cl_ent,
            'consumed': float(cl_bal.consumed) if cl_bal else 0,
            'balance': float(cl_bal.balance) if cl_bal else 0,
            'available': cl_avail,
            'display': cl_display,
            'pending': float(cl_pending),
            'month_used': float(cl_month_used),
            'month_available': float(cl_month_available),
            'monthly_cap': float(CL_MAX_PER_MONTH),
            'can_apply_this_month': cl_month_available > 0 and cl_avail > 0,
            'subtitle': f'Max 1/month · {int(cl_month_available)} left this month',
            'note': f'1 per month carry forward • {float(cl_month_available)} left this month',
        },
        'week_off': {
            'entitlement': wo_ent,
            'allocated': wo_ent,
            'consumed': float(wo_bal.consumed) if wo_bal else 0,
            'balance': float(wo_bal.balance) if wo_bal else 0,
            'available': wo_avail,
            'display': wo_display,
            'pending': float(wo_pending),
            'month_used': float(wo_month_used),
            'month_available': float(wo_month_available),
            'monthly_cap': float(WEEK_OFF_MAX_PER_MONTH),
            'annual_cap': float(WEEK_OFF_ANNUAL_CAP),
            'can_apply_this_month': wo_month_available > 0 and wo_avail > 0,
            'subtitle': f'Max {int(WEEK_OFF_MAX_PER_MONTH)}/month · {int(wo_month_available)} left this month',
            'note': f'4/month • {float(wo_month_available)} left this month • {wo_avail} total left',
        },
        'mandatory_holiday': {
            'entitlement': mand_ent,
            'allocated': mand_ent,
            'consumed': float(mand_bal.consumed) if mand_bal else 0,
            'balance': float(mand_bal.balance) if mand_bal else 0,
            'available': mand_avail,
            'display': mand_display,
            'total_in_calendar': int(mand_calendar_count),
            'pending': int(mand_pending),
            'calendar_year': year,
            'subtitle': 'Pick from company list',
            'note': 'Company declared holidays',
        },
        'optional_holiday': {
            'entitlement': opt_ent,
            'allocated': opt_ent,
            'consumed': float(opt_bal.consumed) if opt_bal else 0,
            'balance': float(opt_bal.balance) if opt_bal else 0,
            'available': opt_avail,
            'display': opt_display,
            'used': opt_slots,
            'pending': opt_pending,
            'by_year': optional_by_year,
            'subtitle': 'Pick from company list',
            'note': f'{int(OPTIONAL_HOLIDAY_ANNUAL)}/year • pick from list',
        },
        'loss_of_pay': {
            'entitlement': None,
            'allocated': 0,
            'consumed': lop_taken,
            'balance': None,
            'available': None,
            'pending': lop_pending,
            'display': str(int(lop_taken)) if lop_taken == int(lop_taken) else str(lop_taken),
            'subtitle': (
                f'{int(lop_pending)} pending · unlimited'
                if lop_pending
                else 'Days taken (no limit)'
            ),
            'note': 'Loss of Pay — no balance pool; shows days taken only',
        },
    }


# ─── Apply Leave ──────────────────────────────────────────────────────────────

@transaction.atomic
def apply_leave(employee, leave_type_id, start_date, end_date, reason,
                holiday_id=None, admin_override=False):
    """
    Submit a leave application.
    Validates limits before creating — does NOT deduct balance yet (deduct on approval).
    Returns (application, error_string).
    """
    today = timezone.localdate()
    year = start_date.year
    month = start_date.month

    try:
        lt = LeaveType.objects.get(pk=leave_type_id, is_active=True)
    except LeaveType.DoesNotExist:
        return None, 'Invalid leave type.'

    if not admin_override:
        from .eligibility import employee_can_apply_leave_type
        if not employee_can_apply_leave_type(employee, lt):
            return None, 'This leave type is not available for you.'

    code = lt.code
    days = Decimal(str((end_date - start_date).days + 1))

    # Sync balances
    sync_all_balances_for_employee(employee, year, month)

    # ── CL validations ────────────────────────────────────────────────────────
    if code == 'CL':
        if days > Decimal('1'):
            return None, 'Casual leave: only one day per application.'
        if start_date != end_date:
            return None, 'Casual leave: single day only.'

        # Max 1 CL per month
        month_used = _used_in_month(employee, 'CL', year, month)
        if month_used >= CL_MAX_PER_MONTH:
            return None, f'Casual leave already used this month (max {int(CL_MAX_PER_MONTH)} per month).'

        # Check balance
        bal = get_or_create_balance(employee, 'CL', year)
        if bal.balance <= 0:
            return None, 'Casual leave balance is zero. Wait for balance to be credited.'

    # ── Week Off validations ───────────────────────────────────────────────────
    elif code == 'WEEK_OFF':
        # Max 4 per month
        month_used = _used_in_month(employee, 'WEEK_OFF', year, month)
        if month_used + days > WEEK_OFF_MAX_PER_MONTH:
            remaining = max(WEEK_OFF_MAX_PER_MONTH - month_used, Decimal('0'))
            return None, (
                f'Only {int(WEEK_OFF_MAX_PER_MONTH)} week offs per month. '
                f'{int(remaining)} remaining this month.'
            )

        # Annual cap check
        year_used = _used_in_year(employee, 'WEEK_OFF', year)
        if year_used + days > WEEK_OFF_ANNUAL_CAP:
            return None, f'Annual week off limit ({int(WEEK_OFF_ANNUAL_CAP)}/year) would be exceeded.'

        # Balance check
        bal = get_or_create_balance(employee, 'WEEK_OFF', year)
        if bal.balance < days:
            return None, f'Insufficient week off balance. Available: {float(bal.balance)}, required: {float(days)}.'

    # ── Mandatory Holiday ──────────────────────────────────────────────────────
    elif code == 'MANDATORY_HOLIDAY':
        if not holiday_id:
            return None, 'holiday_id is required for mandatory holiday.'
        from holidays.models import Holiday
        try:
            holiday = Holiday.objects.get(pk=holiday_id, category=Holiday.CATEGORY_MANDATORY, is_active=True)
        except Holiday.DoesNotExist:
            return None, 'This date is not on the holiday list.'

        # Check already applied for this holiday
        if LeaveApplication.objects.filter(
            employee=employee,
            holiday=holiday,
            status__in=[LeaveApplication.STATUS_PENDING, LeaveApplication.STATUS_APPROVED],
        ).exists():
            return None, 'An application already exists for this holiday.'

        start_date = end_date = holiday.date
        year = holiday.date.year
        month = holiday.date.month
        sync_all_balances_for_employee(employee, year, month)
        days = Decimal('1')
        reason = reason or holiday.name

        slots = _holiday_slots_used(employee, 'MANDATORY_HOLIDAY', year)
        bal = get_or_create_balance(employee, 'MANDATORY_HOLIDAY', year)
        if slots >= bal.allocated:
            return None, 'All mandatory holiday slots are used (pending + approved).'

    # ── Optional Holiday ───────────────────────────────────────────────────────
    elif code == 'OPTIONAL_HOLIDAY':
        if not holiday_id:
            return None, 'holiday_id is required for optional holiday.'
        from holidays.models import Holiday
        try:
            holiday = Holiday.objects.get(pk=holiday_id, category=Holiday.CATEGORY_OPTIONAL, is_active=True)
        except Holiday.DoesNotExist:
            return None, 'This date is not on the holiday list.'

        # Already applied?
        if LeaveApplication.objects.filter(
            employee=employee,
            holiday=holiday,
            status__in=[LeaveApplication.STATUS_PENDING, LeaveApplication.STATUS_APPROVED],
        ).exists():
            return None, 'An application already exists for this holiday.'

        start_date = end_date = holiday.date
        year = holiday.date.year
        month = holiday.date.month
        sync_all_balances_for_employee(employee, year, month)
        days = Decimal('1')
        reason = reason or holiday.name

        slots = _holiday_slots_used(employee, 'OPTIONAL_HOLIDAY', year)
        bal = get_or_create_balance(employee, 'OPTIONAL_HOLIDAY', year)
        if slots >= bal.allocated:
            return None, (
                f'Optional holiday limit reached ({int(bal.allocated)}/year, '
                'pending + approved).'
            )

    # ── LOP ───────────────────────────────────────────────────────────────────
    elif code == 'LOP':
        pass  # No balance check for LOP

    # ── Overlap check (all types) ─────────────────────────────────────────────
    overlap = LeaveApplication.objects.filter(
        employee=employee,
        status__in=[LeaveApplication.STATUS_PENDING, LeaveApplication.STATUS_APPROVED],
        start_date__lte=end_date,
        end_date__gte=start_date,
    ).exists()
    if overlap:
        return None, 'Leave or week off already pending or approved for this date range.'

    # ── Create application ────────────────────────────────────────────────────
    holiday_obj = None
    if code in ('MANDATORY_HOLIDAY', 'OPTIONAL_HOLIDAY') and holiday_id:
        from holidays.models import Holiday
        holiday_obj = Holiday.objects.filter(pk=holiday_id).first()

    application = LeaveApplication.objects.create(
        employee=employee,
        leave_type=lt,
        start_date=start_date,
        end_date=end_date,
        days=days,
        reason=reason,
        status=LeaveApplication.STATUS_PENDING,
        holiday=holiday_obj,
    )
    if not admin_override:
        from .email_notify import send_leave_applied_admin_email

        transaction.on_commit(lambda: send_leave_applied_admin_email(application.pk))
    return application, None


# ─── Approve Leave ────────────────────────────────────────────────────────────

@transaction.atomic
def approve_leave(application, admin_user, comment=''):
    """
    Approve leave and deduct balance.
    If CL balance insufficient, remainder goes to LOP.
    """
    if application.status != LeaveApplication.STATUS_PENDING:
        return False, f'Cannot approve. Status is already {application.status}.'

    employee = application.employee
    code = application.leave_type.code
    days = application.days

    if code in ('MANDATORY_HOLIDAY', 'OPTIONAL_HOLIDAY') and application.holiday_id:
        application.start_date = application.holiday.date
        application.end_date = application.holiday.date
        application.days = Decimal('1')
        application.save(update_fields=['start_date', 'end_date', 'days'])

    year = application.start_date.year
    month = application.start_date.month

    sync_all_balances_for_employee(employee, year, month)

    # ── CL ────────────────────────────────────────────────────────────────────
    if code == 'CL':
        # Re-check month limit at approval time too
        month_used = _used_in_month(employee, 'CL', year, month)
        # Exclude this application from count
        excl_days = LeaveApplication.objects.filter(
            pk=application.pk,
            status=LeaveApplication.STATUS_PENDING,
        ).aggregate(s=Sum('days'))['s'] or Decimal('0')
        if (month_used - excl_days + days) > CL_MAX_PER_MONTH:
            return False, 'CL monthly limit (1/month) already reached.'

        bal = get_or_create_balance(employee, 'CL', year)
        available = bal.balance
        deduct = min(days, available)
        lop_days = days - deduct

        if deduct > 0:
            before = bal.balance
            bal.consumed += deduct
            bal.save()
            _record_transaction(employee, application.leave_type, application,
                                LeaveTransaction.TYPE_DEBIT, deduct, before, bal.balance,
                                f'CL approved: {application.start_date}', admin_user)

        if lop_days > 0:
            lop_lt = LeaveType.objects.filter(code='LOP', is_active=True).first()
            if lop_lt:
                lop_bal, _ = LeaveBalance.objects.get_or_create(
                    employee=employee, leave_type=lop_lt, year=year,
                    defaults={'allocated': Decimal('0'), 'consumed': Decimal('0')}
                )
                before = lop_bal.balance
                lop_bal.consumed += lop_days
                lop_bal.save()
                _record_transaction(employee, lop_lt, application,
                                    LeaveTransaction.TYPE_DEBIT, lop_days, before, lop_bal.balance,
                                    'LOP: CL balance insufficient', admin_user)

    # ── Week Off ──────────────────────────────────────────────────────────────
    elif code == 'WEEK_OFF':
        bal = get_or_create_balance(employee, 'WEEK_OFF', year)
        if bal.balance < days:
            return False, f'Week off balance insufficient. Available: {float(bal.balance)}, needed: {float(days)}.'
        before = bal.balance
        bal.consumed += days
        bal.save()
        _record_transaction(employee, application.leave_type, application,
                            LeaveTransaction.TYPE_DEBIT, days, before, bal.balance,
                            f'Week off approved: {application.start_date} to {application.end_date}',
                            admin_user)

    # ── Mandatory Holiday ─────────────────────────────────────────────────────
    elif code == 'MANDATORY_HOLIDAY':
        bal = get_or_create_balance(employee, 'MANDATORY_HOLIDAY', year)
        if bal.balance < days:
            return False, 'Mandatory holiday balance insufficient.'
        before = bal.balance
        bal.consumed += days
        bal.save()
        _record_transaction(employee, application.leave_type, application,
                            LeaveTransaction.TYPE_DEBIT, days, before, bal.balance,
                            f'Mandatory holiday approved: {application.start_date}', admin_user)

    # ── Optional Holiday ──────────────────────────────────────────────────────
    elif code == 'OPTIONAL_HOLIDAY':
        bal = get_or_create_balance(employee, 'OPTIONAL_HOLIDAY', year)
        if bal.balance < days:
            return False, f'Optional holiday limit {int(OPTIONAL_HOLIDAY_ANNUAL)}/year khatam.'
        before = bal.balance
        bal.consumed += days
        bal.save()
        _record_transaction(employee, application.leave_type, application,
                            LeaveTransaction.TYPE_DEBIT, days, before, bal.balance,
                            f'Optional holiday approved: {application.start_date}', admin_user)

    # ── LOP ───────────────────────────────────────────────────────────────────
    elif code == 'LOP':
        lop_lt = application.leave_type
        lop_bal, _ = LeaveBalance.objects.get_or_create(
            employee=employee, leave_type=lop_lt, year=year,
            defaults={'allocated': Decimal('0'), 'consumed': Decimal('0')}
        )
        before = lop_bal.balance
        lop_bal.consumed += days
        lop_bal.save()
        _record_transaction(employee, lop_lt, application,
                            LeaveTransaction.TYPE_DEBIT, days, before, lop_bal.balance,
                            f'LOP approved: {application.start_date} to {application.end_date}', admin_user)

    # ── Finalize ──────────────────────────────────────────────────────────────
    application.status = LeaveApplication.STATUS_APPROVED
    application.reviewed_by = admin_user
    application.reviewed_on = timezone.now()
    application.admin_comment = comment
    application.save()

    # Mark attendance
    _sync_attendance_for_leave(application)

    from .email_notify import send_leave_approved_email

    transaction.on_commit(lambda: send_leave_approved_email(application.pk))

    return True, 'Leave approved successfully'


# ─── Reject Leave ─────────────────────────────────────────────────────────────

@transaction.atomic
def reject_leave(application, admin_user, comment=''):
    """
    Reject leave. No balance was deducted on apply, so nothing to restore here.
    Balance only deducts on approve → restore only needed for cancel-after-approve.
    """
    if application.status != LeaveApplication.STATUS_PENDING:
        return False, f'Cannot reject. Status is already {application.status}.'

    application.status = LeaveApplication.STATUS_REJECTED
    application.reviewed_by = admin_user
    application.reviewed_on = timezone.now()
    application.admin_comment = comment
    application.save()
    return True, 'Leave rejected'


# ─── Cancel Leave (Restore Balance) ──────────────────────────────────────────

@transaction.atomic
def cancel_leave(application, admin_user, comment=''):
    """
    Cancel a leave.
    - If was PENDING: just cancel, nothing to restore (balance not deducted yet)
    - If was APPROVED: restore the balance (reverse all debit transactions)
    """
    if application.status not in (
        LeaveApplication.STATUS_PENDING,
        LeaveApplication.STATUS_APPROVED,
    ):
        return False, f'Cannot cancel. Status is {application.status}.'

    if application.status == LeaveApplication.STATUS_APPROVED:
        # Restore balance for every debit transaction linked to this application
        for tx in application.transactions.filter(transaction_type=LeaveTransaction.TYPE_DEBIT):
            try:
                bal = LeaveBalance.objects.get(
                    employee=application.employee,
                    leave_type=tx.leave_type,
                    year=application.start_date.year,
                )
                before = bal.balance
                bal.consumed = max(Decimal('0'), bal.consumed - tx.amount)
                bal.save()
                _record_transaction(
                    application.employee, tx.leave_type, application,
                    LeaveTransaction.TYPE_CREDIT, tx.amount, before, bal.balance,
                    f'Balance restored: leave cancelled ({application.start_date})',
                    admin_user,
                )
            except LeaveBalance.DoesNotExist:
                pass  # Balance record missing — skip gracefully

        # Undo attendance marks
        _undo_attendance_for_leave(application)

    application.status = LeaveApplication.STATUS_CANCELLED
    application.admin_comment = comment
    application.reviewed_by = admin_user
    application.reviewed_on = timezone.now()
    application.save()
    return True, 'Leave cancelled and balance restored'


# ─── Attendance sync ──────────────────────────────────────────────────────────

def _sync_attendance_for_leave(application):
    """Mark attendance days for an approved leave."""
    from datetime import timedelta

    code = application.leave_type.code
    status_map = {
        'WEEK_OFF': Attendance.STATUS_WEEK_OFF,
        'CL': Attendance.STATUS_LEAVE,
        'LOP': Attendance.STATUS_LEAVE,
        'MANDATORY_HOLIDAY': Attendance.STATUS_HOLIDAY,
        'OPTIONAL_HOLIDAY': Attendance.STATUS_HOLIDAY,
    }
    att_status = status_map.get(code, Attendance.STATUS_LEAVE)

    day = application.start_date
    while day <= application.end_date:
        record, _ = Attendance.objects.get_or_create(
            employee=application.employee,
            date=day,
            defaults={'status': att_status},
        )
        # Only update if no real check-in exists
        if not record.check_in:
            record.status = att_status
            record.notes = f'{application.leave_type.name}: {application.reason[:100]}'
            record.save()
        day += timedelta(days=1)


def _undo_attendance_for_leave(application):
    """Revert attendance back to ABSENT when a leave is cancelled."""
    from datetime import timedelta

    day = application.start_date
    while day <= application.end_date:
        try:
            record = Attendance.objects.get(employee=application.employee, date=day)
            if not record.check_in:  # Only undo system-set records
                record.status = Attendance.STATUS_ABSENT
                record.notes = ''
                record.save()
        except Attendance.DoesNotExist:
            pass
        day += timedelta(days=1)


# ─── New employee initialization ─────────────────────────────────────────────

def initialize_employee_balances(employee):
    """Call when a new employee is created."""
    today = timezone.localdate()
    sync_all_balances_for_employee(employee, today.year, today.month)
