from datetime import datetime

from app.services.pricing import daily_bonus, restaurant_settlement, rider_pay


def test_rider_pay_off_peak():
    pay = rider_pay(5, datetime(2026, 1, 1, 12))
    assert pay == {"b": 30, "d": 21, "p": 0, "tip": 0, "t": 51}


def test_rider_pay_peak_with_tip():
    pay = rider_pay(1.5, datetime(2026, 1, 1, 19), tip=10)
    assert pay["d"] == 0 and pay["p"] == 20 and pay["t"] == 60


def test_restaurant_settlement():
    s = restaurant_settlement(500, 20)
    assert s["commission"] == 100 and s["gst"] == 18 and s["net"] == 382


def test_daily_bonus():
    assert daily_bonus(8, 1) == 120
    assert daily_bonus(12, 2) == 0
    assert daily_bonus(3, 0) == 0
