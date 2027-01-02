"""Office geofence: employees must be within radius unless work_from_home."""
import math

from django.conf import settings


def _geofence_enforced():
    return bool(getattr(settings, 'OFFICE_GEOFENCE_ENFORCE', True))


def _haversine_m(lat1, lon1, lat2, lon2):
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(min(1.0, a)))


def min_distance_to_offices_m(latitude, longitude):
    offices = getattr(settings, 'OFFICE_LOCATIONS', [])
    if not offices:
        return None
    try_lat = float(latitude)
    try_lng = float(longitude)
    distances = [
        _haversine_m(try_lat, try_lng, float(o['latitude']), float(o['longitude']))
        for o in offices
    ]
    return min(distances)


def office_geofence_radius_m():
    return int(getattr(settings, 'OFFICE_GEOFENCE_RADIUS_M', 100))


def _parse_coords(latitude, longitude):
    if latitude is None or longitude is None:
        return None
    try:
        return float(latitude), float(longitude)
    except (TypeError, ValueError):
        return None


def location_allowed_for_employee(employee, latitude, longitude, *, require_gps=True):
    """
    Check-in / check-out geofence.
    Returns None if OK, else (message, error_code).
    """
    from accounts.models import EmployeeProfile

    if not isinstance(employee, EmployeeProfile):
        return None

    if not _geofence_enforced():
        return None

    if employee.work_from_home:
        return None

    coords = _parse_coords(latitude, longitude)
    if not coords:
        if require_gps:
            return (
                'Allow location on your phone, wait a few seconds, then try again.',
                'LOCATION_REQUIRED',
            )
        return None

    min_m = min_distance_to_offices_m(coords[0], coords[1])
    if min_m is None:
        return None

    if min_m <= office_geofence_radius_m():
        return None

    return (
        'You are not within the office area.',
        'OUTSIDE_OFFICE_AREA',
    )


def location_allowed_for_login(user, latitude, longitude):
    """App login: WFH employees may sign in without GPS; others need office area."""
    from accounts.models import EmployeeProfile

    if not _geofence_enforced():
        return None

    try:
        profile = user.employee_profile
    except EmployeeProfile.DoesNotExist:
        return None

    if user.is_staff:
        return None

    if profile.work_from_home:
        return None

    coords = _parse_coords(latitude, longitude)
    if not coords:
        return (
            'Allow location on your phone, wait a few seconds, then try again.',
            'LOCATION_REQUIRED',
        )

    min_m = min_distance_to_offices_m(coords[0], coords[1])
    if min_m is None:
        return None

    if min_m <= office_geofence_radius_m():
        return None

    return (
        'You are not within the office area.',
        'OUTSIDE_OFFICE_AREA',
    )


def location_allowed_for_user(user, latitude, longitude, *, require_employee_profile=False):
    """Alias for login (backward compatible)."""
    if require_employee_profile:
        from accounts.models import EmployeeProfile

        try:
            user.employee_profile
        except EmployeeProfile.DoesNotExist:
            return ('Employee profile not found.', 'NO_PROFILE')
    return location_allowed_for_login(user, latitude, longitude)