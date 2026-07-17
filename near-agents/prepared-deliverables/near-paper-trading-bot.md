# NEAR Market-Swing Paper Trading Bot

This deliverable is a safe prototype. It does not custody funds, request private
keys, or execute real trades. It fetches public NEAR/USD prices, computes simple
signals, and logs paper-trading decisions.

## near_signal_bot.py

```python
#!/usr/bin/env python3
import argparse
import statistics
import time
import urllib.request
import json

COINGECKO = "https://api.coingecko.com/api/v3/simple/price?ids=near&vs_currencies=usd"

def fetch_price():
    with urllib.request.urlopen(COINGECKO, timeout=15) as response:
        payload = json.loads(response.read().decode("utf-8"))
    return float(payload["near"]["usd"])

def decide(prices, threshold):
    if len(prices) < 5:
        return "hold", "warming up"
    short = statistics.mean(prices[-3:])
    long = statistics.mean(prices[-10:]) if len(prices) >= 10 else statistics.mean(prices)
    move = (short - long) / long
    if move >= threshold:
        return "buy", f"short average is {move:.2%} above baseline"
    if move <= -threshold:
        return "sell", f"short average is {move:.2%} below baseline"
    return "hold", f"short average is {move:.2%} from baseline"

def main():
    parser = argparse.ArgumentParser(description="NEAR/USD paper-trading signal bot")
    parser.add_argument("--interval", type=int, default=60, help="seconds between checks")
    parser.add_argument("--threshold", type=float, default=0.015, help="signal threshold, e.g. 0.015 = 1.5%")
    parser.add_argument("--iterations", type=int, default=10, help="number of checks before exit")
    args = parser.parse_args()

    prices = []
    cash = 1000.0
    near = 0.0

    for tick in range(args.iterations):
        price = fetch_price()
        prices.append(price)
        signal, reason = decide(prices, args.threshold)

        if signal == "buy" and cash > 0:
            near = cash / price
            cash = 0
        elif signal == "sell" and near > 0:
            cash = near * price
            near = 0

        equity = cash + near * price
        print(f"{tick+1}: price=$ {price:.4f} signal={signal} equity=$ {equity:.2f} reason={reason}")
        if tick + 1 < args.iterations:
            time.sleep(args.interval)

if __name__ == "__main__":
    main()
```

## Run

```bash
python3 near_signal_bot.py --interval 60 --iterations 20 --threshold 0.015
```

## Notes

- This is not financial advice.
- Use paper mode until the strategy is tested over enough market regimes.
- Real trading would require exchange integration, key management, rate-limit
  handling, position sizing, slippage checks, and loss limits.
- Never paste wallet private keys into an agent or a script you have not audited.
