from rest_framework.response import Response


def success_response(data, status=200):
    return Response({'success': True, 'data': data}, status=status)


def success_list_response(data, status=200):
    return Response({'success': True, 'data': data, 'count': len(data)}, status=status)


def error_response(message, status=400):
    if not isinstance(message, str):
        message = str(message)
    return Response({'success': False, 'error': message}, status=status)
