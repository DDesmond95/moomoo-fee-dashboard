import csv
from decimal import Decimal, ROUND_HALF_UP, ROUND_CEILING


# Constants
COMMISSION_RATE = Decimal("0.0003")          # 0.03%
PLATFORM_FEE = Decimal("0.99")               # USD
SETTLEMENT_FEE_PER_SHARE = Decimal("0.003")  # USD per share
SETTLEMENT_FEE_CAP_RATE = Decimal("0.01")    # 1% of transaction amount
SEC_FEE_RATE = Decimal("0.0000278")          # Sell-side, per transaction amount
SEC_FEE_MIN = Decimal("0.01")                # Minimum SEC fee
TAF_RATE = Decimal("0.000166")               # Sell-side, per share
TAF_MIN = Decimal("0.01")                    # Minimum TAF
TAF_MAX = Decimal("7.27")                    # Maximum TAF
STAMP_DUTY_PER_1000 = Decimal("1")           # 1 per 1000 of transaction amount
STAMP_DUTY_CAP = Decimal("1000")             # Cap


def money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def calculate_stamp_duty(transaction_amount: Decimal) -> Decimal:
    if transaction_amount <= 0:
        return Decimal("0.00")

    units = (transaction_amount / Decimal("1000")).quantize(
        Decimal("1"), rounding=ROUND_CEILING
    )
    stamp_duty = units * STAMP_DUTY_PER_1000
    return min(stamp_duty, STAMP_DUTY_CAP)


def calculate_commission(transaction_amount: Decimal) -> Decimal:
    return money(transaction_amount * COMMISSION_RATE)


def calculate_settlement_fee(quantity: int, transaction_amount: Decimal) -> Decimal:
    raw_fee = Decimal(quantity) * SETTLEMENT_FEE_PER_SHARE
    capped_fee = min(raw_fee, transaction_amount * SETTLEMENT_FEE_CAP_RATE)
    return money(capped_fee)


def calculate_buying_fee(price: Decimal, quantity: int) -> tuple[Decimal, Decimal]:
    transaction_amount = price * Decimal(quantity)

    commission = calculate_commission(transaction_amount)
    settlement_fee = calculate_settlement_fee(quantity, transaction_amount)
    stamp_duty = calculate_stamp_duty(transaction_amount)

    total_buying_fee = commission + PLATFORM_FEE + settlement_fee + stamp_duty

    return money(transaction_amount), money(total_buying_fee)


def calculate_selling_fee(price: Decimal, quantity: int) -> tuple[Decimal, Decimal]:
    transaction_amount = price * Decimal(quantity)

    commission = calculate_commission(transaction_amount)
    settlement_fee = calculate_settlement_fee(quantity, transaction_amount)
    stamp_duty = calculate_stamp_duty(transaction_amount)

    sec_fee = max(money(transaction_amount * SEC_FEE_RATE), SEC_FEE_MIN)
    taf_fee = min(max(money(Decimal(quantity) * TAF_RATE), TAF_MIN), TAF_MAX)

    total_selling_fee = (
        commission
        + PLATFORM_FEE
        + settlement_fee
        + stamp_duty
        + sec_fee
        + taf_fee
    )

    return money(transaction_amount), money(total_selling_fee)


def calculate_fees(price: Decimal, quantity: int) -> tuple[Decimal, Decimal, Decimal]:
    transaction_amount, buying_fee = calculate_buying_fee(price, quantity)
    _, selling_fee = calculate_selling_fee(price, quantity)
    return transaction_amount, buying_fee, selling_fee


def save_to_csv(price: Decimal, max_quantity: int = 799) -> None:
    filename = "etf_fees.csv"

    with open(filename, mode="w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow([
            "Quantity",
            "Transaction Amount (USD)",
            "Buying Fee (USD)",
            "Selling Fee (USD)",
            "Round Trip Fee (USD)",
            "Buying Fee (%)",
            "Selling Fee (%)",
            "Round Trip Fee (%)",
        ])

        for quantity in range(1, max_quantity + 1):
            transaction_amount, buying_fee, selling_fee = calculate_fees(price, quantity)
            round_trip_fee = buying_fee + selling_fee

            writer.writerow([
                quantity,
                float(transaction_amount),
                float(buying_fee),
                float(selling_fee),
                float(money(round_trip_fee)),
                float(money((buying_fee / transaction_amount) * Decimal("100"))),
                float(money((selling_fee / transaction_amount) * Decimal("100"))),
                float(money((round_trip_fee / transaction_amount) * Decimal("100"))),
            ])

    print(f"Fee data has been saved to {filename}")


def main():
    price = Decimal("96.830")
    save_to_csv(price)


if __name__ == "__main__":
    main()