import asyncio
import os
from playwright.async_api import async_playwright

VIEWPORTS = [(1440, 900), (1024, 768), (768, 1024), (390, 844)]
OUTPUT_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "docs", "screenshots")
APP_URL = os.environ.get("VIETBIZ_PREVIEW_URL", "http://127.0.0.1:5173/")

# Báo giá kiểm tra dành riêng cho ảnh chụp trên cơ sở dữ liệu cục bộ.
TEST_QUOTE = """Mã sản phẩm: QA-SCREENSHOT
Tên sản phẩm: Hộp giấy kiểm tra giao diện
Số lượng: 100 hộp
MOQ: 100
Đơn giá: 20.000 VND
Hạn báo giá: Ngày 14
Đợt 1 (Ngày 0): 1.000.000 VND
Đợt 2 (Ngày 7): 1.000.000 VND"""


async def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        for theme in ("light", "dark"):
            for width, height in VIEWPORTS:
                context = await browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce")
                await context.add_init_script(f"localStorage.setItem('vietbiz_theme', '{theme}');")
                page = await context.new_page()
                await page.goto(APP_URL)
                navigation = page.get_by_role("navigation", name="Quy trình thẩm định")

                async def capture(step):
                    await page.evaluate("document.fonts.ready")
                    await page.screenshot(path=os.path.join(OUTPUT_DIR, f"{theme}_{width}_{step}.png"))

                await page.get_by_role("heading", name="Hỏi đáp có dẫn nguồn").wait_for()
                await capture("step1_market")

                await navigation.get_by_role("button", name="Đối chiếu báo giá").click()
                await page.get_by_text("Chờ trích xuất báo giá").wait_for()
                await capture("step2_quote")

                await page.locator("#raw-quote-textarea").fill(TEST_QUOTE)
                await page.get_by_role("button", name="Trích xuất báo giá").click()
                await page.get_by_text("Tổng thanh toán khớp với tiền hàng").wait_for()
                await page.get_by_role("button", name="Xác nhận tất cả").click()
                await page.get_by_role("button", name="Xác nhận và thẩm định dòng tiền").click()
                await page.get_by_label("Tiền mặt đầu kỳ (VND)").fill("1400000")
                await page.get_by_role("button", name="Thêm khoản thu").click()
                await page.locator("input[name='day-0']").fill("5")
                await page.locator("input[name='amount-0']").fill("800000")
                await page.get_by_role("button", name="Chạy mô phỏng").click()
                await page.get_by_role("heading", name="Số dư thấp nhất", exact=False).wait_for()
                await page.get_by_role("button", name="Thu gọn", exact=True).click()
                await page.evaluate("window.scrollTo(0, 0)")
                await capture("step3_morphos")

                await navigation.get_by_role("button", name="Bộ kiểm chứng 20 tình huống").click()
                await page.get_by_role("button", name="Chạy 20 tình huống").click()
                await page.locator("summary").first.get_by_text("Đạt", exact=True).wait_for()
                await capture("step4_benchmark")
                await context.close()
                print(f"Captured {theme} at {width}px")
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
