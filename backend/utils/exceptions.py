from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)

    if response is not None:
        error_code = "ERROR"
        message = "An error occurred"
        details = None

        if response.status_code == status.HTTP_400_BAD_REQUEST:
            error_code = "VALIDATION_ERROR"
            message = "Validation failed"
            details = response.data
        elif response.status_code == status.HTTP_401_UNAUTHORIZED:
            error_code = "UNAUTHORIZED"
            message = "Authentication credentials were not provided or are invalid"
        elif response.status_code == status.HTTP_403_FORBIDDEN:
            error_code = "FORBIDDEN"
            message = "You do not have permission to perform this action"
        elif response.status_code == status.HTTP_404_NOT_FOUND:
            error_code = "NOT_FOUND"
            message = "The requested resource was not found"
        elif response.status_code == status.HTTP_405_METHOD_NOT_ALLOWED:
            error_code = "METHOD_NOT_ALLOWED"
            message = "Method not allowed"
        elif response.status_code >= 500:
            error_code = "SERVER_ERROR"
            message = "Internal server error"
        else:
            if isinstance(response.data, dict):
                details = response.data

        response.data = {
            "success": False,
            "error": error_code,
            "message": message,
        }
        if details:
            response.data["details"] = details

    return response
