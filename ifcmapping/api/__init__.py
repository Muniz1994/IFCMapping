"""The local web API (FastAPI) that the React frontend in web/ talks to.

Import ``ifcmapping.api.app`` explicitly. This package imports nothing, so that
``python -m ifcmapping.api`` can load .env before the assistant reads its settings.
"""
