from django.shortcuts import get_object_or_404
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated

from accounts.permissions import IsAdminUser
from utils.response import success_response, created_response, error_response
from utils.pagination import StandardPagination
from .models import Holiday
from .serializers import HolidaySerializer


class AdminHolidayListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        qs = Holiday.objects.all().order_by('-date')
        category = request.query_params.get('category', '').upper()
        if category:
            qs = qs.filter(category=category)
        paginator = StandardPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = HolidaySerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    def post(self, request):
        serializer = HolidaySerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)
        try:
            holiday = serializer.save()
        except Exception as exc:
            from django.db import IntegrityError

            if isinstance(exc, IntegrityError):
                return error_response(
                    message='Is date par holiday pehle se hai. Doosri date choose karein.',
                )
            raise
        from holidays.services import apply_mandatory_holiday_to_all
        apply_mandatory_holiday_to_all(holiday)
        return created_response(
            data=HolidaySerializer(holiday).data,
            message='Holiday created successfully',
        )


class AdminHolidayDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request, pk):
        holiday = get_object_or_404(Holiday, pk=pk)
        return success_response(data=HolidaySerializer(holiday).data)

    def put(self, request, pk):
        holiday = get_object_or_404(Holiday, pk=pk)
        serializer = HolidaySerializer(holiday, data=request.data, partial=False)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)
        holiday = serializer.save()
        return success_response(data=HolidaySerializer(holiday).data, message='Holiday updated')

    def patch(self, request, pk):
        holiday = get_object_or_404(Holiday, pk=pk)
        serializer = HolidaySerializer(holiday, data=request.data, partial=True)
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)
        holiday = serializer.save()
        return success_response(data=HolidaySerializer(holiday).data, message='Holiday updated')

    def delete(self, request, pk):
        holiday = get_object_or_404(Holiday, pk=pk)
        holiday.delete()
        return success_response(message='Holiday deleted')