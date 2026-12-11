from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from django.db import transaction
from django.shortcuts import get_object_or_404

from .models import EmployeeProfile
from .serializers import (
    EmployeeProfileSerializer, EmployeeCreateSerializer, EmployeeUpdateSerializer
)
from .permissions import IsAdminUser
from utils.response import success_response, created_response, error_response
from utils.pagination import StandardPagination

User = get_user_model()


class EmployeeListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        queryset = EmployeeProfile.objects.select_related('user').all()

        # Search
        search = request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                user__first_name__icontains=search
            ) | queryset.filter(
                user__last_name__icontains=search
            ) | queryset.filter(
                user__email__icontains=search
            ) | queryset.filter(
                employee_id__icontains=search
            )

        # Department filter
        department = request.query_params.get('department', '').strip()
        if department:
            queryset = queryset.filter(department__icontains=department)

        # Active filter
        is_active = request.query_params.get('is_active', '')
        if is_active.lower() == 'true':
            queryset = queryset.filter(is_active=True)
        elif is_active.lower() == 'false':
            queryset = queryset.filter(is_active=False)

        queryset = queryset.order_by('employee_id')

        paginator = StandardPagination()
        page = paginator.paginate_queryset(queryset, request)
        serializer = EmployeeProfileSerializer(page, many=True, context={'request': request})
        return paginator.get_paginated_response(serializer.data)

    def post(self, request):
        serializer = EmployeeCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return error_response(
                message='Validation failed',
                details=serializer.errors
            )
        profile = serializer.save()
        return created_response(
            data=EmployeeProfileSerializer(profile, context={'request': request}).data,
            message='Employee created successfully'
        )


class EmployeeDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get_object(self, pk):
        return get_object_or_404(EmployeeProfile.objects.select_related('user'), pk=pk)

    def get(self, request, pk):
        profile = self.get_object(pk)
        serializer = EmployeeProfileSerializer(profile, context={'request': request})
        return success_response(data=serializer.data)

    def put(self, request, pk):
        profile = self.get_object(pk)
        serializer = EmployeeUpdateSerializer(data=request.data, context={'instance': profile})
        if not serializer.is_valid():
            return error_response(message='Validation failed', details=serializer.errors)
        updated = serializer.update(profile, serializer.validated_data)
        return success_response(
            data=EmployeeProfileSerializer(updated, context={'request': request}).data,
            message='Employee updated successfully'
        )

    def patch(self, request, pk):
        return self.put(request, pk)

    def delete(self, request, pk):
        profile = self.get_object(pk)
        confirm = request.query_params.get('confirm', 'false').lower() == 'true'

        if confirm:
            name = profile.user.full_name
            profile.user.delete()  # cascades to profile
            return success_response(message=f'Employee {name} deleted permanently')
        else:
            with transaction.atomic():
                profile.is_active = False
                profile.user.is_active = False
                profile.user.save(update_fields=['is_active'])
                profile.save(update_fields=['is_active'])
            return success_response(
                data=EmployeeProfileSerializer(profile, context={'request': request}).data,
                message='Employee deactivated successfully',
            )


class EmployeeReactivateView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def post(self, request, pk):
        profile = get_object_or_404(EmployeeProfile, pk=pk)
        profile.is_active = True
        profile.user.is_active = True
        profile.save()
        profile.user.save()
        return success_response(message='Employee reactivated successfully')


class DepartmentListView(APIView):
    """Return distinct departments for filter dropdown."""
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request):
        departments = (
            EmployeeProfile.objects
            .exclude(department='')
            .values_list('department', flat=True)
            .distinct()
            .order_by('department')
        )
        return success_response(data=list(departments))
