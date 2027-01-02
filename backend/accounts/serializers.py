from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers
from rest_framework.fields import empty
from .models import User, EmployeeProfile


class UserBasicSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source='full_name', read_only=True)

    class Meta:
        model = User
        fields = ['id', 'email', 'first_name', 'last_name', 'full_name', 'is_staff']


class EmployeeProfileSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source='user.email', read_only=True)
    first_name = serializers.CharField(source='user.first_name', read_only=True)
    last_name = serializers.CharField(source='user.last_name', read_only=True)
    full_name = serializers.CharField(source='user.full_name', read_only=True)
    is_staff = serializers.BooleanField(source='user.is_staff', read_only=True)
    is_active_account = serializers.BooleanField(source='user.is_active', read_only=True)
    profile_photo_url = serializers.SerializerMethodField()

    class Meta:
        model = EmployeeProfile
        fields = [
            'id', 'employee_id', 'email', 'first_name', 'last_name', 'full_name',
            'mobile', 'department', 'designation', 'joining_date', 'employment_type', 'is_staff',
            'profile_photo', 'profile_photo_url', 'is_active', 'is_active_account',
            'work_from_home',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'employee_id', 'created_at', 'updated_at']

    def get_profile_photo_url(self, obj):
        if obj.profile_photo:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.profile_photo.url)
            return obj.profile_photo.url
        return None


class LoginSerializer(serializers.Serializer):
    """Accept `login` (email or mobile) or legacy `email` field."""
    login = serializers.CharField(required=False)
    email = serializers.EmailField(required=False)
    password = serializers.CharField(write_only=True)

    def validate(self, data):
        identifier = (data.get('login') or data.get('email') or '').strip()
        password = data.get('password', '')
        if not identifier:
            raise serializers.ValidationError({'login': 'Email or mobile is required.'})

        user = None
        id_upper = identifier.upper()
        if '@' in identifier:
            email = identifier.lower()
            user = User.objects.filter(email=email).first()
        elif id_upper.startswith('LMT') or id_upper.startswith('EMP'):
            profile = EmployeeProfile.objects.select_related('user').filter(
                employee_id__iexact=identifier.strip()
            ).first()
            if profile:
                user = profile.user
        else:
            profile = EmployeeProfile.objects.select_related('user').filter(mobile=identifier).first()
            if profile:
                user = profile.user
            if not user:
                profile = EmployeeProfile.objects.select_related('user').filter(
                    employee_id__iexact=identifier.strip()
                ).first()
                if profile:
                    user = profile.user

        if not user:
            raise serializers.ValidationError('Invalid email, employee ID or password')

        authenticated = authenticate(username=user.email, password=password)
        if not authenticated:
            raise serializers.ValidationError('Invalid email/mobile or password')
        if not authenticated.is_active:
            raise serializers.ValidationError('Account is deactivated. Contact admin.')
        try:
            profile = authenticated.employee_profile
            if not profile.is_active:
                raise serializers.ValidationError('Account is deactivated. Contact admin.')
        except EmployeeProfile.DoesNotExist:
            pass
        data['user'] = authenticated
        return data


class EmployeeCreateSerializer(serializers.Serializer):
    # User fields
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    # Profile fields
    mobile = serializers.CharField(max_length=15, required=False, allow_blank=True)
    department = serializers.CharField(max_length=100, required=False, allow_blank=True)
    designation = serializers.CharField(max_length=100, required=False, allow_blank=True)
    joining_date = serializers.DateField(required=False, allow_null=True)
    employment_type = serializers.ChoiceField(
        choices=EmployeeProfile.EMPLOYMENT_CHOICES, default=EmployeeProfile.FULL_TIME
    )
    work_from_home = serializers.BooleanField(required=False, default=False)
    profile_photo = serializers.ImageField(required=False, allow_null=True)
    employee_id = serializers.CharField(max_length=20, required=False, allow_blank=True)

    def run_validation(self, data=empty):
        if isinstance(data, dict):
            data = {**data}
            if data.get('joining_date') in ('', None):
                data.pop('joining_date', None)
        return super().run_validation(data)

    def validate_email(self, value):
        value = value.lower().strip()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError('A user with this email already exists.')
        return value

    def validate_mobile(self, value):
        if value and EmployeeProfile.objects.filter(mobile=value).exists():
            raise serializers.ValidationError('Mobile number already in use.')
        return value

    def validate_employee_id(self, value):
        if value and EmployeeProfile.objects.filter(employee_id=value).exists():
            raise serializers.ValidationError('Employee ID already exists.')
        return value

    @transaction.atomic
    def create(self, validated_data):
        emp_id = validated_data.pop('employee_id', None) or EmployeeProfile.generate_employee_id()
        password = validated_data.pop('password')
        photo = validated_data.pop('profile_photo', None)

        user = User.objects.create_user(
            email=validated_data.pop('email'),
            password=password,
            first_name=validated_data.pop('first_name'),
            last_name=validated_data.pop('last_name'),
        )

        profile = EmployeeProfile.objects.create(
            user=user,
            employee_id=emp_id,
            mobile=validated_data.get('mobile') or None,
            department=validated_data.get('department', ''),
            designation=validated_data.get('designation', ''),
            joining_date=validated_data.get('joining_date'),
            employment_type=validated_data.get('employment_type', EmployeeProfile.FULL_TIME),
            work_from_home=bool(validated_data.get('work_from_home', False)),
        )

        if photo:
            profile.profile_photo = photo
            profile.save()

        from leaves.services import initialize_employee_balances

        initialize_employee_balances(profile)

        return profile


class EmployeeUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150, required=False)
    last_name = serializers.CharField(max_length=150, required=False)
    email = serializers.EmailField(required=False)
    password = serializers.CharField(write_only=True, min_length=8, required=False)
    mobile = serializers.CharField(max_length=15, required=False, allow_blank=True, allow_null=True)
    department = serializers.CharField(max_length=100, required=False, allow_blank=True)
    designation = serializers.CharField(max_length=100, required=False, allow_blank=True)
    joining_date = serializers.DateField(required=False, allow_null=True)
    profile_photo = serializers.ImageField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False)
    employment_type = serializers.ChoiceField(
        choices=EmployeeProfile.EMPLOYMENT_CHOICES, required=False
    )
    work_from_home = serializers.BooleanField(required=False)
    employee_id = serializers.CharField(max_length=20, required=False)

    def validate_email(self, value):
        value = value.lower().strip()
        instance = self.context.get('instance')
        if instance and User.objects.filter(email=value).exclude(pk=instance.user.pk).exists():
            raise serializers.ValidationError('A user with this email already exists.')
        return value

    def validate_mobile(self, value):
        if not value:
            return value
        instance = self.context.get('instance')
        qs = EmployeeProfile.objects.filter(mobile=value)
        if instance:
            qs = qs.exclude(pk=instance.pk)
        if qs.exists():
            raise serializers.ValidationError('Mobile number already in use.')
        return value

    @transaction.atomic
    def update(self, instance, validated_data):
        user = instance.user
        if 'first_name' in validated_data:
            user.first_name = validated_data['first_name']
        if 'last_name' in validated_data:
            user.last_name = validated_data['last_name']
        if 'email' in validated_data:
            user.email = validated_data['email']
            user.username = validated_data['email']
        if 'password' in validated_data:
            user.set_password(validated_data['password'])
        if 'is_active' in validated_data:
            active = bool(validated_data['is_active'])
            user.is_active = active
            instance.is_active = active
        user.save()

        profile_fields = [
            'mobile', 'department', 'designation', 'joining_date',
            'employee_id', 'employment_type', 'work_from_home',
        ]
        if 'is_active' not in validated_data:
            profile_fields.append('is_active')
        for field in profile_fields:
            if field in validated_data:
                val = validated_data[field]
                if field == 'mobile' and not val:
                    val = None
                setattr(instance, field, val)

        if 'profile_photo' in validated_data:
            instance.profile_photo = validated_data['profile_photo']

        instance.save()
        return instance


class ProfileUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150, required=False)
    last_name = serializers.CharField(max_length=150, required=False)
    mobile = serializers.CharField(max_length=15, required=False, allow_blank=True)
    profile_photo = serializers.ImageField(required=False, allow_null=True)

    @transaction.atomic
    def update(self, instance, validated_data):
        user = instance.user
        if 'first_name' in validated_data:
            user.first_name = validated_data['first_name']
        if 'last_name' in validated_data:
            user.last_name = validated_data['last_name']
        user.save()

        profile = instance
        if 'mobile' in validated_data:
            profile.mobile = validated_data['mobile'] or None
        if 'profile_photo' in validated_data:
            profile.profile_photo = validated_data['profile_photo']
        profile.save()
        return profile


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, data):
        if data['new_password'] != data['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        try:
            validate_password(data['new_password'])
        except Exception as e:
            raise serializers.ValidationError({'new_password': list(e.messages)})
        return data


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, data):
        if data['new_password'] != data['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})
        try:
            validate_password(data['new_password'])
        except Exception as e:
            raise serializers.ValidationError({'new_password': list(e.messages)})
        return data
