from rest_framework.response import Response
from rest_framework.views import exception_handler


def _normalize_status_and_message(message, status):
    """Backward compat: success_response(data, 201) used status as 2nd positional arg."""
    if isinstance(message, int):
        return '', message
    return message, status


def success_response(data, message='', status=200, count=None):
    message, status = _normalize_status_and_message(message, status)
    payload = {'success': True, 'data': data, 'message': message}
    if count is not None:
        payload['count'] = count
    return Response(payload, status=status)


def success_list_response(data, status=200, message=''):
    message, status = _normalize_status_and_message(message, status)
    return success_response(data, message=message, status=status, count=len(data))


def _flatten_error_message(message):
    if isinstance(message, str):
        return message
    if isinstance(message, dict):
        parts = []
        for errors in message.values():
            if isinstance(errors, list):
                parts.extend(str(item) for item in errors)
            else:
                parts.append(str(errors))
        if parts:
            return ' '.join(parts)
    return str(message)


def error_response(message='Request failed', status=400):
    message = _flatten_error_message(message)
    return Response(
        {'success': False, 'error': message, 'message': message},
        status=status,
    )


def validation_error_response(errors, message='Validation failed', status=400):
    return Response(
        {
            'success': False,
            'error': message,
            'message': message,
            'errors': errors,
        },
        status=status,
    )


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return response

    body = response.data
    if isinstance(body, dict) and 'detail' in body:
        error_text = str(body['detail'])
    elif isinstance(body, dict):
        error_text = str(body)
    else:
        error_text = str(body)

    response.data = {
        'success': False,
        'error': error_text,
        'message': error_text,
    }
    return response
