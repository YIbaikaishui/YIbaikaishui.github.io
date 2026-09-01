# -*- coding: utf-8 -*-
"""精确测速：多个源、多次采样、计算中位数"""
import time
import urllib.request

TARGETS = [
    ("腾讯微信CDN", "https://dldir1.qq.com/weixin/Windows/WeChatSetup.exe"),
    ("B站静态资源", "https://upos-sz-mirror08.bilivideo.com/"),
]

TIMEOUT = 20

def test_speed(name, url):
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    })
    start = time.time()
    received = 0
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            while True:
                chunk = resp.read(131072)
                if not chunk:
                    break
                received += len(chunk)
                if time.time() - start > TIMEOUT:
                    break
    except Exception as e:
        print(f"  {name}: 失败 - {e}")
        return None
    elapsed = time.time() - start
    speed_mbps = received * 8 / elapsed / 1_000_000
    print(f"  {name}: {received / 1024 / 1024:.1f} MB 用时 {elapsed:.1f}s → {speed_mbps:.2f} Mbps")
    return speed_mbps

print("=== 精确下行测速（每源 20 秒采样，3 轮）===")
all_results = []
for round_no in range(3):
    print(f"\n--- 第 {round_no + 1} 轮 ---")
    for name, url in TARGETS:
        r = test_speed(name, url)
        if r:
            all_results.append(r)

if all_results:
    all_results.sort()
    median = all_results[len(all_results) // 2]
    avg = sum(all_results) / len(all_results)
    print(f"\n采样数: {len(all_results)}")
    print(f"平均: {avg:.2f} Mbps | 中位数: {median:.2f} Mbps")
