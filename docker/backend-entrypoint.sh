#!/bin/sh
set -e
python manage.py migrate --noinput
python manage.py setup_smartattend
exec python manage.py runserver 0.0.0.0:8000