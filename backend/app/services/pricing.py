"""Pricing rules. Mirrors packages/shared/src/pricing.ts; the server is the source of truth.
Read the live values from platform_settings once Settings is wired up."""

import math
from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class RateCard:
    base: int = 30
    per_km: int = 7
    free_km: float = 2
    peak: int = 20
    peak_from_hour: int = 18


BONUS_SLABS: list[tuple[int, int]] = [(5, 50), (8, 120), (12, 250)]
GST_ON_COMMISSION = 18


def rider_pay(distance_km: float, at: datetime, tip: int = 0, rc: RateCard = RateCard()) -> dict[str, int]:
    # floor(x + 0.5) matches JavaScript Math.round (Python's round() rounds halves to even)
    distance = max(0, math.floor((distance_km - rc.free_km) * rc.per_km + 0.5))
    peak = rc.peak if at.hour >= rc.peak_from_hour else 0
    return {"b": rc.base, "d": distance, "p": peak, "tip": tip, "t": rc.base + distance + peak + tip}


def restaurant_settlement(order_value: float, commission_pct: float, gst_pct: float = GST_ON_COMMISSION):
    commission = order_value * commission_pct / 100
    gst = commission * gst_pct / 100
    return {"commission": commission, "gst": gst, "net": order_value - commission - gst}


def daily_bonus(deliveries: int, rejections: int) -> int:
    """Highest slab reached, only if the rider rejected at most one order that day."""
    if rejections > 1:
        return 0
    earned = [bonus for count, bonus in BONUS_SLABS if deliveries >= count]
    return max(earned, default=0)
