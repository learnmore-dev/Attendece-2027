from rest_framework.response import Response
from rest_framework import status


def success_response(data=None, message="Success", status_code=status.HTTP_200_OK, pagination=None):
    response = {
        "success": True,
        "message": message,
        "data": data,
    }
    if pagination:
        response["pagination"] = pagination
    return Response(response, status=status_code)


def created_response(data=None, message="Created successfully"):
    return success_response(data=data, message=message, status_code=status.HTTP_201_CREATED)


def error_response(message="An error occurred", error_code="ERROR", details=None,
                   status_code=status.HTTP_400_BAD_REQUEST):
    response = {
        "success": False,
        "error": error_code,
        "message": message,
    }
    if details:
        response["details"] = details
    return Response(response, status=status_code)
