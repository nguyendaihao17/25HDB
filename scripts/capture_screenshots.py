import asyncio
import os
from playwright.async_api import async_playwright

VIEWPORTS = [
    {"name": "1440", "width": 1440, "height": 900},
    {"name": "1024", "width": 1024, "height": 768},
    {"name": "768", "width": 768, "height": 1024},
    {"name": "390", "width": 390, "height": 844},
]

STEPS = [
    {"id": "step1", "name": "step1_market", "tab_text": "Thị Trường & Ngách"},
    {"id": "step2", "name": "step2_quote", "tab_text": "Đối Chiếu Báo Giá"},
    {"id": "step3", "name": "step3_morphos", "tab_text": "Động Cơ MORPHOS"},
    {"id": "benchmark", "name": "step4_benchmark", "tab_text": "20 Ca Đối Chứng"},
]

OUTPUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "docs", "screenshots")

async def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)

        for theme in ["light", "dark"]:
            for vp in VIEWPORTS:
                context = await browser.new_context(
                    viewport={"width": vp["width"], "height": vp["height"]},
                    color_scheme="dark" if theme == "dark" else "light"
                )
                page = await context.new_page()

                # Open page and wait for loaded
                await page.goto("http://127.0.0.1:5173/", wait_until="networkidle")
                await asyncio.sleep(1)

                # Set theme if needed via html class
                if theme == "dark":
                    await page.evaluate("() => document.documentElement.classList.add('dark')")
                else:
                    await page.evaluate("() => document.documentElement.classList.remove('dark')")
                await asyncio.sleep(0.5)

                # Step 1: Market
                await page.screenshot(
                    path=os.path.join(OUTPUT_DIR, f"{theme}_{vp['name']}_step1_market.png"),
                    full_page=False
                )

                # Navigate to Step 2
                await page.click("text=Đối Chiếu Báo Giá")
                await asyncio.sleep(0.8)
                await page.screenshot(
                    path=os.path.join(OUTPUT_DIR, f"{theme}_{vp['name']}_step2_quote.png"),
                    full_page=False
                )

                # Load sample quote in Step 2 to unlock Step 3
                sample_btn = await page.query_selector("text=Nạp Dữ Liệu Mẫu")
                if sample_btn:
                    await sample_btn.click()
                    await asyncio.sleep(0.5)

                    extract_btn = await page.query_selector("text=Trích Xuất Bằng AI")
                    if extract_btn:
                        await extract_btn.click()
                        await asyncio.sleep(1.5)

                        confirm_btn = await page.query_selector("text=Xác Nhận & Nạp Vào MORPHOS")
                        if not confirm_btn:
                            confirm_all_btn = await page.query_selector("text=Xác nhận tất cả")
                            if confirm_all_btn:
                                await confirm_all_btn.click()
                                await asyncio.sleep(0.5)
                            confirm_btn = await page.query_selector("text=Xác Nhận & Nạp Vào MORPHOS")

                        if confirm_btn:
                            await confirm_btn.click()
                            await asyncio.sleep(1.5)

                # Step 3: MORPHOS
                await asyncio.sleep(1)
                await page.screenshot(
                    path=os.path.join(OUTPUT_DIR, f"{theme}_{vp['name']}_step3_morphos.png"),
                    full_page=False
                )

                # Navigate to Step 4: Benchmark
                await page.click("text=20 Ca Đối Chứng")
                await asyncio.sleep(0.8)

                # Click Run Benchmark
                run_btn = await page.query_selector("text=Chạy Toàn Bộ 20 Ca")
                if run_btn:
                    await run_btn.click()
                    await asyncio.sleep(1.2)

                await page.screenshot(
                    path=os.path.join(OUTPUT_DIR, f"{theme}_{vp['name']}_step4_benchmark.png"),
                    full_page=False
                )

                await context.close()
                print(f"Captured {theme} viewports for {vp['name']}px")

        await browser.close()
        print(f"All screenshots saved successfully in {OUTPUT_DIR}")

if __name__ == "__main__":
    asyncio.run(main())
