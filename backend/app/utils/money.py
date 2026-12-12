"""Money helpers. All money is Decimal, rounded half-up to 2 places."""

from decimal import ROUND_HALF_UP, Decimal

TWO_PLACES = Decimal("0.01")


def q(value: Decimal) -> Decimal:
    """
    Round a Decimal to 2 places using ROUND_HALF_UP.

    Args:
        value: Amount to round

    Returns:
        Rounded Decimal
    """
    return value.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
