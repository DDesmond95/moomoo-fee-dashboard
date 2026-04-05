import csv

from decimal import Decimal, ROUND_HALF_UP

# Constants
COMMISSION_RATE = 0.0003  # 0.03%
PLATFORM_FEE = 0.99  # USD
SETTLEMENT_FEE_PER_SHARE = 0.003  # USD
SETTLEMENT_FEE_CAP_RATE = 0.01  # 1% of transaction amount
SEC_FEE_RATE = 0.0000278  # Applicable on sell, per transaction amount
SEC_FEE_MIN = 0.01  # Minimum SEC Fee
TAF_RATE = 0.000166  # Applicable on sell, per share
TAF_MIN = 0.01  # Minimum TAF
TAF_MAX = 7.27  # Maximum TAF
STAMP_DUTY_PER_1000 = 1  # RM 1 for every RM 1000
STAMP_DUTY_CAP = 1000  # RM

def calculate_stamp_duty(transaction_amount):
    stamp_duty = (transaction_amount // 1000) * STAMP_DUTY_PER_1000
    if transaction_amount % 1000 > 0:
        stamp_duty += STAMP_DUTY_PER_1000  # Add for the fractional part
    return stamp_duty # Cap at RM 1000


def calculate_fees(price, quantity):

    # Calculate transaction amount
    transaction_amount = price * quantity

    # Buying fees
    commission = round(transaction_amount * COMMISSION_RATE, 2)
    platform_fee = PLATFORM_FEE
    settlement_fee = float(Decimal(str(quantity * SETTLEMENT_FEE_PER_SHARE)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
    
    stamp_duty = calculate_stamp_duty(transaction_amount)
    
    total_buying_fee = commission + platform_fee + settlement_fee + stamp_duty

    

    # Selling fees
    sec_fee = max(round(transaction_amount * SEC_FEE_RATE, 4), SEC_FEE_MIN)
    taf_fee = max(min(round(quantity * TAF_RATE, 4), TAF_MAX), TAF_MIN)

    total_selling_fee = sec_fee + taf_fee + total_buying_fee  # Includes buying fees for selling calculation.

    return transaction_amount, total_buying_fee, total_selling_fee

def save_to_csv(price):
    filename = "etf_fees.csv"
    with open(filename, mode="w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["Quantity", "Transaction Fee", "Buying Fee (USD)", "Selling Fee (USD)"])

        for quantity in range(1, 800):
            transaction_amount, buying_fee, selling_fee = calculate_fees(price, quantity)
            writer.writerow([quantity,transaction_amount, buying_fee, buying_fee / transaction_amount])

    print(f"Fee data has been saved to {filename}")

def main():
    price = 96.830
    save_to_csv(price)

if __name__ == "__main__":
    main()
