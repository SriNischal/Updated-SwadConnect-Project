from fastapi import HTTPException, status


def todo() -> None:
    """Placeholder for endpoints that are designed but not built yet."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, "Not implemented yet")
