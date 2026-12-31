"""在 node serve.js 上检查 Dusk 的选中态、弹窗和触屏交互。"""
import argparse
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def visit(page, base, route):
    response = page.goto(base + route, wait_until="networkidle")
    assert response.ok, route
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), route


def check_selection(track):
    """滑块应对齐实际选项，包含字体加载、换行和面板重新打开的情况。"""
    track.page.wait_for_function(
        """el => {
          const target = el.querySelector('[aria-selected=true],[aria-pressed=true],[aria-current=page],[aria-current=true]');
          if (!target || !target.offsetWidth || !el.hasAttribute('data-ready')) return false;
          const slider = getComputedStyle(el, '::before');
          const [x,y=0] = slider.translate.split(' ').map(parseFloat);
          return Math.abs(x-target.offsetLeft) < 1 && Math.abs(y-target.offsetTop) < 1
            && Math.abs(parseFloat(slider.width) - target.offsetWidth) < 1;
        }""", arg=track.element_handle(), timeout=2500
    )


def search_check(page, mobile):
    search = page.locator("#site-search")
    field = page.locator("#search-query")
    hits = page.locator("#search-results")
    if mobile:
        page.locator(".menu-button").click()
        drawer = page.locator("#site-drawer")
        expect(drawer).to_be_visible()
        for theme in ("dark", "light", "system"):
            choice = drawer.locator(f'[data-theme-set="{theme}"]')
            choice.click()
            expect(choice).to_have_attribute("aria-pressed", "true")
            check_selection(drawer.locator(".theme-switch"))
        drawer.locator(".drawer-search").click()
        expect(drawer).not_to_be_visible()
    else:
        page.locator(".search-pill").click()
    expect(field).to_be_focused()
    expect(search).to_be_visible()
    if mobile:
        assert search.evaluate("""el => Math.abs(el.getBoundingClientRect().left -
            (innerWidth - el.getBoundingClientRect().right)) < 2""")
    field.fill("西语")
    expect(hits.locator("a").first).to_be_visible()
    expect(field).to_have_attribute("aria-expanded", "true")
    assert "**" not in hits.inner_text()
    field.press("ArrowDown")
    expect(field).to_have_attribute("aria-activedescendant", "search-hit-1")
    # 模拟中文候选框发出的按键。上屏回车不能触发链接。
    field.evaluate("""el => {
      for (const key of ['ArrowDown', 'Enter']) el.dispatchEvent(
        new KeyboardEvent('keydown', { key, isComposing: true, bubbles: true, cancelable: true }));
    }""")
    expect(field).to_have_attribute("aria-activedescendant", "search-hit-1")
    field.fill("日报")
    expect(page.locator("#search-pages button").last).to_be_enabled()
    hits.evaluate("el => el.scrollTop = el.scrollHeight")
    page.locator("#search-pages button").last.click()
    expect(page.locator("#search-summary")).to_contain_text("第 2")
    assert hits.evaluate("el => el.scrollTop") == 0
    expect(field).to_be_focused()
    field.fill("巴萨")
    expect(hits.locator("a").first).to_contain_text("巴塞罗那")
    field.fill("找不到的内容" * 20)
    expect(hits).to_be_hidden()
    expect(field).to_have_attribute("aria-expanded", "false")
    assert search.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    search.locator("[data-search-clear]").click()
    expect(field).to_have_value("")
    expect(field).to_be_focused()
    expect(page.locator(".search-empty a")).to_have_count(6)
    field.fill("西语")
    field.press("Escape")
    expect(search).to_be_hidden()
    expect(page.locator(".menu-button" if mobile else ".search-pill")).to_be_focused()
    page.keyboard.press("Control+k")
    expect(field).to_be_focused()
    search.locator(".search-close").click()
    expect(search).to_be_hidden()


def home_check(page, base, mobile):
    visit(page, base, "/?riverStatic")
    if page.evaluate("""typeof Worker === 'function' && CSS.supports('filter', 'url("#lens")')
        && !matchMedia('(forced-colors: active), (prefers-reduced-transparency: reduce), (prefers-contrast: more)').matches"""):
        page.wait_for_function("""() => document.querySelector('.today-card')
            .style.getPropertyValue('--rim-filter').startsWith('url(')""")
    expect(page.locator('.today-light, .valley-mark')).to_have_count(0)
    tabs = page.locator(".today-tabs")
    card = page.locator("[data-today]")
    height = card.bounding_box()["height"]
    page.mouse.move(1, 1)
    tabs.locator("[aria-selected=true]").focus()
    for key, choice in (("Home", "morning"), ("ArrowRight", "evening"),
                        ("End", "github"), ("ArrowRight", "morning")):
        page.keyboard.press(key)
        expect(page.locator(f"#today-{choice}")).to_be_focused()
        panel = page.locator(f"#today-panel-{choice}")
        expect(panel).to_be_visible()
        expect(card.locator("[data-today-label]")).to_have_text(panel.get_attribute("data-label"))
        expect(card.locator("[data-today-label]")).to_have_attribute("datetime", panel.get_attribute("data-iso"))
        check_selection(tabs)
        assert abs(card.bounding_box()["height"] - height) < 1
        assert panel.evaluate("""el => {
          const title = el.querySelector('.today-title');
          return title.clientHeight > 0 && el.scrollWidth <= el.clientWidth + 1;
        }""")
        if panel.locator(".today-match").count():
            expect(panel.locator(".today-team")).to_have_count(2)
            expect(panel.locator(".today-team > :is(img, .today-kit)")).to_have_count(2)
            expect(panel.locator(".today-result .today-score")).to_be_visible()
        if panel.locator(".today-log").count():
            assert panel.locator(".today-log a").evaluate_all("""links =>
              links.length > 0 && links.length <= 7 && links.every(link =>
                link.pathname.includes('github-daily-') && link.getAttribute('aria-label')
                && link.scrollWidth <= link.clientWidth + 1)
            """)
    expect(page.locator(".home-column .ds-etching")).to_have_count(4)
    # Each moving lens must reference a real scene, without duplicating SVG ids.
    assert page.locator(".home-column .ds-lens use").evaluate_all("""lenses =>
      lenses.length === 4 && lenses.every(lens => {
        const scene = document.querySelectorAll(lens.getAttribute('href'));
        return scene.length === 1 && lens.closest('.ds-etching').contains(scene[0]);
      })
    """)
    grid = page.locator(".river-grid")
    grid.scroll_into_view_if_needed()
    first = grid.locator("i:visible").first
    if mobile:
        first.tap()
    else:
        first.hover()
    expect(grid).to_have_attribute("aria-valuenow", "1")
    grid.press("ArrowRight")
    expect(grid).to_have_attribute("aria-valuenow", "8")
    grid.press("End")
    expect(grid).to_have_attribute("aria-valuenow", grid.get_attribute("aria-valuemax"))
    expect(page.locator(".river-tip")).to_have_text(grid.get_attribute("aria-valuetext"))
    grid.press("Escape")
    expect(page.locator(".river-tip")).to_be_hidden()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def calendar_check(page, base):
    for route in ("/football/", "/football/teams/barcelona.html"):
        visit(page, base, route)
        calendar = page.locator(".fb-cal")
        summary = calendar.locator("summary")
        summary.click()
        panel = calendar.locator(".fb-cal-panel")
        expect(panel).to_be_in_viewport(ratio=.99)
        panel.locator("input").focus()
        page.keyboard.press("Escape")
        expect(panel).not_to_be_visible()
        expect(summary).to_be_focused()
        summary.click()
        page.locator(".site-nav .wordmark").focus()
        expect(panel).not_to_be_visible()


def sections_check(page, base):
    visit(page, base, "/espanol/")
    for name in ("b1", "c1", "a1"):
        trigger = page.locator(f'[data-es-level="{name}"]')
        trigger.click()
        expect(trigger).to_have_attribute("aria-current", "true")
        check_selection(page.locator(".es-levels ol"))
        top = page.locator("#level-" + name).bounding_box()["y"]
        bar = page.locator(".es-levels").bounding_box()
        assert top >= bar["y"] + bar["height"] - 1, (name, top, bar)
    page.locator("#level-b1 .es-unit-row > a").nth(3).focus()
    for _ in range(6):
        page.keyboard.press("Shift+Tab")
        page.wait_for_function("""() => {
          const link = document.activeElement;
          const box = link.getBoundingClientRect();
          return link.matches('.es-unit-row > a')
            && box.top >= document.querySelector('.es-levels').getBoundingClientRect().bottom - 1
            && link.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
        }""")
    # 一个视口阻止持久化，验证番茄钟不能让后续工具停止初始化。
    if page.viewport_size["width"] == 320:
        page.add_init_script("""Object.defineProperty(window, 'localStorage', {
          get() { throw new DOMException('Storage disabled', 'SecurityError'); }
        });""")
    visit(page, base, "/tools/")
    assert page.locator("[data-conv-from] option").count() > 1
    page.locator('[data-tool-link="pomodoro"]').click()
    page.locator("[data-pomo-toggle]").click()
    expect(page.locator("[data-pomo-toggle]")).to_have_text("暂停")
    page.locator("[data-pomo-reset]").click()
    page.locator('[data-tool-link="gpa"]').click()
    page.locator("[data-gpa-grade]").first.fill("90")
    page.locator('[data-tool-link="json"]').click()
    expect(page.locator("#json .tool-head")).to_be_in_viewport(ratio=.99)
    field = page.locator("[data-json-in]")
    field.fill('{"n": 3}')
    page.locator('[data-json="compact"]').click()
    expect(page.locator("[data-json-out]")).to_have_text('{"n":3}')
    field.fill('{"n":')
    expect(page.locator('#json [data-copy-from]')).to_be_disabled()
    page.locator('[data-json="pretty"]').click()
    expect(page.locator("[data-json-error]")).to_be_visible()
    page.locator('[data-tool-link="gpa"]').click()
    expect(page.locator("[data-gpa-value]")).to_have_text("4.00")


def run(browser, base, width, height, scheme, motion):
    mobile = width < 768
    errors = []
    page = browser.new_page(viewport={"width": width, "height": height},
                            color_scheme=scheme, reduced_motion=motion,
                            has_touch=mobile, is_mobile=mobile and browser.browser_type.name != "firefox",
                            locale="zh-CN")
    page.set_default_timeout(7000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if
               urlsplit(route.request.url).netloc == urlsplit(base).netloc else route.abort())
    try:
        visit(page, base, "/articles/")
        if not mobile:
            check_selection(page.locator(".nav-links"))
        search_check(page, mobile)
        for button in page.locator("[data-chip]").all():
            button.click()
            check_selection(page.locator("[data-list-chips]"))
            for year in page.locator("[data-article-year]:visible").all():
                count = year.locator("[data-list-post]:visible").count()
                expect(year.locator(".article-year-label span")).to_have_text(f"{count} 篇")
        home_check(page, base, mobile)
        calendar_check(page, base)
        sections_check(page, base)
        assert not errors, errors
        print(f"{width}×{height}  {scheme}, {motion}  OK", flush=True)
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:4000")
    parser.add_argument("--channel", default="msedge")
    args = parser.parse_args()
    with sync_playwright() as p:
        if args.channel in ("firefox", "webkit"):
            browser = getattr(p, args.channel).launch(headless=True)
        else:
            browser = p.chromium.launch(channel=args.channel, headless=True)
        for viewport in ((1536, 864, "light", "no-preference"), (1366, 768, "dark", "reduce"),
                         (768, 1024, "dark", "no-preference"), (390, 844, "light", "no-preference"),
                         (320, 568, "dark", "reduce")):
            run(browser, args.base.rstrip("/"), *viewport)
        browser.close()


if __name__ == "__main__":
    main()
