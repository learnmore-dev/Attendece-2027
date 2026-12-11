"""Reverse geocode GPS → readable address (OpenStreetMap Nominatim, no API key)."""
import json
import urllib.error
import urllib.parse
import urllib.request


def _format_nominatim_address(addr):
    if not addr:
        return ''
    parts = []
    for key in (
        'house_number',
        'road',
        'neighbourhood',
        'suburb',
        'city',
        'town',
        'village',
        'state_district',
        'state',
        'postcode',
    ):
        val = addr.get(key)
        if val and str(val) not in parts:
            parts.append(str(val))
    return ', '.join(parts[:6])


def reverse_geocode(latitude, longitude, timeout=6):
    try:
        lat = float(latitude)
        lng = float(longitude)
    except (TypeError, ValueError):
        return ''

    params = urllib.parse.urlencode(
        {
            'lat': lat,
            'lon': lng,
            'format': 'json',
            'addressdetails': 1,
            'zoom': 18,
        }
    )
    url = f'https://nominatim.openstreetmap.org/reverse?{params}'
    req = urllib.request.Request(
        url,
        headers={
            'User-Agent': 'SmartAttend-Learnmore/1.0 (attendance@learnmore.local)',
            'Accept-Language': 'en',
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode('utf-8'))
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError):
        return ''

    display = (data.get('display_name') or '').strip()
    formatted = _format_nominatim_address(data.get('address'))
    if formatted and len(formatted) >= 10:
        return formatted[:500]
    return display[:500] if display else f'{lat:.6f}, {lng:.6f}'